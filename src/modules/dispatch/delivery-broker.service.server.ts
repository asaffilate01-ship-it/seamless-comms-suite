import {claimBooking,courierConnection,courierOffer} from "./courier-contract.server";
import {covers,bookable} from "./operations";
import {z} from "zod";
import {
  authoriseServiceScope,
  parseServiceAuthorization,
  verifyServiceSecret,
  type ServiceCredentialRecord,
} from "@/modules/platform/service-identity";

const point=z.record(z.string(),z.unknown());

const base=z.object({
  tenantId:z.string().uuid(),
  productKey:z.string().min(2).max(80),
});

const schema=z.discriminatedUnion("operation",[
  base.extend({
    operation:z.literal("quote.request"),
    locationId:z.string().uuid().nullable().optional(),
    externalOrderRef:z.string().min(1).max(200),
    pickup:point,
    dropoff:point,
    readyAt:z.string().datetime().nullable().optional(),
    orderValueMinor:z.number().int().nonnegative().default(0),
    currency:z.string().regex(/^[A-Za-z]{3}$/).default("GBP"),
    metadata:z.record(z.string(),z.unknown()).default({}),
  }),
  base.extend({
    operation:z.literal("quote.execute"),
    requestId:z.string().uuid(),
  }),
  base.extend({
    operation:z.literal("route.select"),
    requestId:z.string().uuid(),
  }),
  base.extend({
    operation:z.literal("book.execute"),
    requestId:z.string().uuid(),
  }),
  base.extend({
    operation:z.literal("request.get"),
    requestId:z.string().uuid(),
  }),
  base.extend({
    operation:z.literal("job.get"),
    requestId:z.string().uuid(),
  }),
]);

function reply(body:unknown,status=200){
  return Response.json(body,{status,headers:{"cache-control":"no-store","x-content-type-options":"nosniff"}});
}

function asObject(value:unknown){
  return value&&typeof value==="object"&&!Array.isArray(value)
    ?value as Record<string,unknown>
    :{};
}

function number(value:unknown,fallback=0){
  const n=Number(value);
  return Number.isFinite(n)?n:fallback;
}

async function authenticate(request:Request){
  const{keyId,secret}=parseServiceAuthorization(request.headers.get("authorization"));
  const{supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const db=supabaseAdmin as any;
  const{data:row,error}=await db.from("platform_service_credentials")
    .select("id,key_id,secret_hash,status,expires_at,scopes")
    .eq("key_id",keyId).maybeSingle();
  if(error||!row||!verifyServiceSecret(secret,row.secret_hash))throw new Error("Service credential refused");
  const scopes=z.array(z.object({
    tenantId:z.string().uuid(),
    productKey:z.string().min(2),
    brandIds:z.array(z.string().uuid()).optional(),
    locationIds:z.array(z.string().uuid()).optional(),
    capabilities:z.array(z.string()),
  })).parse(row.scopes);
  const credential:ServiceCredentialRecord={
    id:row.id,keyId:row.key_id,secretHash:row.secret_hash,status:row.status,
    expiresAt:row.expires_at,scopes,
  };
  return{db,credential};
}

async function assertProduct(db:any,tenantId:string,productKey:string){
  const{data,error}=await db.from("tenant_products").select("status")
    .eq("tenant_id",tenantId).eq("product_key",productKey).maybeSingle();
  if(error||!data||data.status!=="active")throw new Error("Active tenant product required");
}

async function connectorRequest(baseUrl:string,token:string,path:string,body:unknown){
  const response=await fetch(baseUrl.replace(/\/$/,"")+path,{
    method:"POST",
    redirect:"error",
    headers:{"content-type":"application/json","authorization":"Bearer "+token},
    body:JSON.stringify(body),
    signal:AbortSignal.timeout(10_000),
  });
  const text=await response.text();
  let payload:Record<string,unknown>={};
  if(text){
    try{payload=JSON.parse(text) as Record<string,unknown>}
    catch{payload={raw:text}}
  }
  if(!response.ok)throw new Error(String(payload["error"]??payload["message"]??("connector_http_"+response.status)));
  return payload;
}

async function loadRequest(db:any,tenantId:string,productKey:string,requestId:string){
  const{data,error}=await db.from("delivery_quote_requests")
    .select("*").eq("id",requestId).eq("tenant_id",tenantId).eq("product_key",productKey).maybeSingle();
  if(error)throw new Error(error.message);
  if(!data)throw new Error("Delivery quote request not found");
  return data;
}

async function executeQuotes(db:any,input:{tenantId:string;productKey:string;requestId:string}){
  const req=await loadRequest(db,input.tenantId,input.productKey,input.requestId);
  const{data:accounts,error}=await db.from("delivery_provider_accounts")
    .select("*")
    .eq("tenant_id",input.tenantId)
    .eq("product_key",input.productKey)
    .eq("enabled",true);
  if(error)throw new Error(error.message);

  const candidates=(accounts??[]).filter((row:any)=>
    row.health_status==="connected"&&covers(req,row)
  );
  if(!candidates.length)throw new Error("No delivery provider account configured");

  const claim=await db.rpc("server_start_delivery_quotes",{_tenant:input.tenantId,_product:input.productKey,_request:req.id});
  if(claim.error||!claim.data)throw new Error("Quote request unavailable");

  const outcomes=await Promise.allSettled(candidates.map(async(account:any)=>{
    const provider=String(account.provider_key);
    const settings=asObject(account.settings);

    if(provider==="own_fleet"){
      if(account.account_model!=="own_fleet"||account.health_status!=="connected")return null;
      const pickup=asObject(req.pickup);
      const dropoff=asObject(req.dropoff);
      const pickupLat=number(pickup["lat"]??pickup["latitude"],NaN);
      const pickupLng=number(pickup["lng"]??pickup["longitude"],NaN);
      const dropLat=number(dropoff["lat"]??dropoff["latitude"],NaN);
      const dropLng=number(dropoff["lng"]??dropoff["longitude"],NaN);
      const coordsReady=[pickupLat,pickupLng,dropLat,dropLng].every(Number.isFinite);
      if(!coordsReady||Math.abs(pickupLat)>90||Math.abs(dropLat)>90||Math.abs(pickupLng)>180||Math.abs(dropLng)>180)return null;

      const{count}=await db.from("dispatch_agents")
        .select("id",{count:"exact",head:true})
        .eq("tenant_id",input.tenantId)
        .eq("product_key",input.productKey)
        .eq("agent_role","driver").not("user_id","is",null).eq("status","available");

      const available=(count??0)>0;
      if(!available)return null;

      const price=settings["effectiveCostMinor"];
      if(typeof price!=="number"||!Number.isSafeInteger(price)||price<0)return null;
      const pickupEta=Math.max(0,Math.round(number(settings["pickupEtaMinutes"],10)));
      const deliveryEta=Math.max(pickupEta,Math.round(number(settings["deliveryEtaMinutes"],30)));
      const quoteRef="own:"+req.id+":"+Date.now();

      const{data,error:quoteError}=await db.rpc("server_record_delivery_quote",{
        _request:req.id,
        _provider_account:account.id,
        _provider:provider,
        _quote_ref:quoteRef,
        _price:price,
        _pickup_eta:pickupEta,
        _delivery_eta:deliveryEta,
        _expires_at:new Date(Date.now()+5*60_000).toISOString(),
        _available:true,
        _raw:{availableDrivers:count??0},
      });
      if(quoteError)throw new Error(quoteError.message);
      return data;
    }

    const binding=courierConnection(account,settings["connectorBaseUrl"],process.env);
    if(!binding)return null;
    const {baseUrl,token}=binding;
    const payload=await connectorRequest(baseUrl,token,"/quote",{
      provider,
      request:{
        pickup:req.pickup,
        dropoff:req.dropoff,
        readyAt:req.ready_at,
        orderValueMinor:req.order_value_minor,
        currency:req.currency,
      },
    });
    const offer=courierOffer(payload,req.currency);
    if(!offer)return null;
    const {quoteRef,price,pickupEta,deliveryEta,expiresAt}=offer;

    const{data,error:quoteError}=await db.rpc("server_record_delivery_quote",{
      _request:req.id,
      _provider_account:account.id,
      _provider:provider,
      _quote_ref:quoteRef,
      _price:price,
      _pickup_eta:pickupEta,
      _delivery_eta:deliveryEta,
      _expires_at:expiresAt,
      _available:true,
      _raw:{currency:req.currency},
    });
    if(quoteError)throw new Error(quoteError.message);
    return data;
  }));

  const succeeded=outcomes.filter(row=>row.status==="fulfilled"&&row.value).length;
  if(!succeeded){
    await db.rpc("delivery_select_best_quote",{_request:req.id});
    throw new Error("No delivery provider returned a quote");
  }

  const{data:selected,error:selectError}=await db.rpc("delivery_select_best_quote",{_request:req.id});
  if(selectError||!selected)throw new Error("No eligible courier offer");
  const{data:quote,error:quoteError}=await db.from("delivery_quotes")
    .select("id,provider_key,provider_quote_ref,price_minor,pickup_eta_minutes,delivery_eta_minutes,expires_at,score")
    .eq("id",selected).single();
  if(quoteError)throw new Error(quoteError.message);
  return{requestId:req.id,quoteCount:succeeded,selectedQuote:quote};
}

async function bookOwnFleet(db:any,input:{tenantId:string;productKey:string;requestId:string},quoteId:string){
  const {data,error}=await db.rpc("server_book_own_fleet",{
    _tenant:input.tenantId,_product:input.productKey,_request:input.requestId,_quote:quoteId,
  });
  if(error||!data?.jobId||data.provider!=="own_fleet")throw new Error("Fleet booking unconfirmed");
  return data;
}

async function executeBooking(db:any,input:{tenantId:string;productKey:string;requestId:string}){
  let req=await loadRequest(db,input.tenantId,input.productKey,input.requestId);
  if(req.status==="booked" && req.selected_quote_id){
    const {data:prior,error}=await db.from("delivery_broker_jobs")
      .select("id,provider_key,external_delivery_ref,tracking_url,price_minor,currency")
      .eq("request_id",req.id).eq("quote_id",req.selected_quote_id).eq("tenant_id",input.tenantId).eq("product_key",input.productKey).single();
    if(error||!prior)throw Error("Booking requires reconciliation");
    return {jobId:prior.id,provider:prior.provider_key,deliveryRef:prior.external_delivery_ref,trackingUrl:prior.tracking_url,priceMinor:Number(prior.price_minor),currency:prior.currency};
  }
  if(!["quoted","selected"].includes(req.status))throw new Error("Fresh selection required");
  let quoteId=req.selected_quote_id as string|null;
  if(!quoteId){
    const{data,error}=await db.rpc("delivery_select_best_quote",{_request:req.id});
    if(error)throw new Error(error.message);
    quoteId=String(data);
    req=await loadRequest(db,input.tenantId,input.productKey,input.requestId);
  }
  const{data:quote,error:quoteError}=await db.from("delivery_quotes")
    .select("*").eq("id",quoteId).single();
  if(quoteError)throw new Error(quoteError.message);
  const{data:account,error:accountError}=await db.from("delivery_provider_accounts")
    .select("*").eq("id",quote.provider_account_id).maybeSingle();
  if(accountError)throw new Error(accountError.message);
  if(req.selected_quote_id!==quoteId||!account||!bookable(req,account,quote))throw new Error("Delivery quote is no longer eligible. Request a fresh quote.");

  const provider=String(quote.provider_key);
  let externalRef="";
  let trackingUrl:string|null=null;

  let courier:Record<string,unknown>={};

  if(provider==="own_fleet"){
    return bookOwnFleet(db,input,quote.id);
  }else{
    const settings=asObject(account.settings);
    const binding=courierConnection(account,settings["connectorBaseUrl"],process.env);
    if(!binding)throw new Error("Delivery connector is not configured");
    const {baseUrl,token}=binding;
    if(!quote.expires_at||!(Date.parse(quote.expires_at)>Date.now()))throw new Error("Fresh quote required");
    await claimBooking(db,req,quote.id);
    const payload=await connectorRequest(baseUrl,token,"/deliveries",{
      provider,
      quoteRef:quote.provider_quote_ref,
      orderRef:req.external_order_ref,
      requestId:req.id,
    });
    externalRef=String(payload["deliveryRef"]??"");
    if(!externalRef)throw new Error("Delivery connector reference missing");
    if(typeof payload["trackingUrl"]==="string"){
      try { const url=new URL(payload["trackingUrl"]); if(url.protocol==="https:"&&!url.username&&!url.password)trackingUrl=url.href; } catch {trackingUrl=null}
    }
    courier=asObject(payload["courier"]);
  }

  const{data:jobId,error:jobError}=await db.rpc("server_upsert_delivery_broker_job",{
    _request:req.id,
    _quote:quote.id,
    _provider_account:account.id,
    _provider:provider,
    _external_delivery_ref:externalRef,
    _dispatch_job:null,
    _status:"accepted",
    _price:quote.price_minor,
    _currency:req.currency,
    _tracking_url:trackingUrl,
    _courier:courier,
    _metadata:{bookedBy:"omniqora.delivery-broker"},
  });
  if(jobError)throw new Error(jobError.message);

  return{
    jobId,
    provider,
    deliveryRef:externalRef,
    trackingUrl,
    priceMinor:Number(quote.price_minor),
    currency:String(req.currency),
  };
}

export async function serveDeliveryBroker(request:Request){
  try{
    const raw=await request.text();
    if(raw.length>262144)return reply({error:"Payload too large"},413);
    let value:unknown;
    try{value=JSON.parse(raw)}catch{return reply({error:"Invalid JSON"},400)}
    const input=schema.parse(value);
    const{db,credential}=await authenticate(request);

    const capability=
      input.operation==="quote.request"||input.operation==="quote.execute"
        ?"delivery.quote"
        :input.operation==="route.select"
          ?"delivery.route"
          :input.operation==="book.execute"
            ?"delivery.book"
            :"delivery.read";

    const locationId=input.operation==="quote.request"?input.locationId:
      (await loadRequest(db,input.tenantId,input.productKey,input.requestId)).location_id;
    authoriseServiceScope(credential,{
      tenantId:input.tenantId,
      productKey:input.productKey,
      locationId,
      capability,
    });
    await assertProduct(db,input.tenantId,input.productKey);
    const access=await db.rpc("has_tenant_entitlement",{_tenant:input.tenantId,_service:"omniqora.delivery-broker"});
    if(access.error||access.data!==true)return reply({error:"Delivery access refused"},403);

    if(input.operation==="quote.request"){
      const{data,error}=await db.rpc("delivery_create_quote_request",{
        _tenant:input.tenantId,
        _product:input.productKey,
        _location:input.locationId??null,
        _external_order_ref:input.externalOrderRef,
        _pickup:input.pickup,
        _dropoff:input.dropoff,
        _ready_at:input.readyAt??null,
        _order_value_minor:input.orderValueMinor,
        _currency:input.currency.toUpperCase(),
        _metadata:input.metadata,
      });
      if(error)throw new Error(error.message);
      await db.from("platform_service_credentials").update({last_used_at:new Date().toISOString()}).eq("id",credential.id);
      const saved=await loadRequest(db,input.tenantId,input.productKey,data);
      return reply({requestId:data,status:saved.status},saved.status==="pending"?201:200);
    }

    if(input.operation==="quote.execute"){
      const result=await executeQuotes(db,input);
      await db.from("platform_service_credentials").update({last_used_at:new Date().toISOString()}).eq("id",credential.id);
      return reply(result);
    }

    if(input.operation==="route.select"){
      const req=await loadRequest(db,input.tenantId,input.productKey,input.requestId);
      if(!["quoted","selected"].includes(req.status))throw new Error("Fresh selection required");
      const{data,error}=await db.rpc("delivery_select_best_quote",{_request:input.requestId});
      if(error)throw new Error(error.message);
      const{data:quote,error:quoteError}=await db.from("delivery_quotes")
        .select("id,provider_key,provider_quote_ref,price_minor,pickup_eta_minutes,delivery_eta_minutes,expires_at,score")
        .eq("id",data).single();
      if(quoteError)throw new Error(quoteError.message);
      return reply({requestId:req.id,selectedQuote:quote});
    }

    if(input.operation==="book.execute"){
      const result=await executeBooking(db,input);
      await db.from("platform_service_credentials").update({last_used_at:new Date().toISOString()}).eq("id",credential.id);
      return reply(result,201);
    }

    if(input.operation==="request.get"){
      const{data,error}=await db.from("delivery_quote_requests")
        .select("id,tenant_id,product_key,location_id,external_order_ref,status,selected_quote_id,ready_at,order_value_minor,currency,created_at,updated_at")
        .eq("id",input.requestId).eq("tenant_id",input.tenantId).eq("product_key",input.productKey).maybeSingle();
      if(error)throw new Error(error.message);
      if(!data)return reply({error:"Delivery quote request not found"},404);
      const{data:quotes,error:quotesError}=await db.from("delivery_quotes")
        .select("id,provider_key,price_minor,pickup_eta_minutes,delivery_eta_minutes,expires_at,available,selected,score")
        .eq("request_id",input.requestId).order("price_minor");
      if(quotesError)throw new Error(quotesError.message);
      return reply({request:data,quotes:quotes??[]});
    }

    const{data,error}=await db.from("delivery_broker_jobs")
      .select("id,request_id,provider_key,status,price_minor,currency,tracking_url,courier,picked_up_at,delivered_at,updated_at")
      .eq("request_id",input.requestId).eq("tenant_id",input.tenantId).eq("product_key",input.productKey).maybeSingle();
    if(error)throw new Error(error.message);
    return data?reply({job:data}):reply({job:null},404);
  }catch(error){
    if(error instanceof z.ZodError)return reply({error:"Invalid delivery broker contract"},422);
    const message=error instanceof Error?error.message:"Delivery broker refused";
    if(/credential|scope|authorization|expired|active tenant product/i.test(message))return reply({error:"Delivery access refused"},403);
    if(/not found/i.test(message))return reply({error:"Delivery record not found"},404);
    return reply({error:"Delivery service unavailable. Check the request status before retrying."},503);
  }
}
