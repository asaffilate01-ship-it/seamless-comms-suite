import {z} from "zod";
import {summariseDishbeeEvents} from "./dishbee-event-summary";
import {buildDishbeeDemandBaseline} from "./dishbee-demand-baseline";
import {
  authoriseUnbrandedServiceScope,
  parseServiceAuthorization,
  verifyServiceSecret,
  type ServiceCredentialRecord,
} from "@/modules/platform/service-identity";

const schema=z.object({
  operation:z.literal("summary"),
  tenantId:z.string().uuid(),
  productKey:z.string().min(2).max(80),
  locationId:z.string().uuid().nullable().optional(),
  days:z.number().int().min(1).max(90).default(7),
}).strict();

function reply(body:unknown,status=200){
  return Response.json(body,{status,headers:{"cache-control":"no-store","x-content-type-options":"nosniff"}});
}

async function authenticate(request:Request){
  const{keyId,secret}=parseServiceAuthorization(request.headers.get("authorization"));
  const{supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const db=supabaseAdmin as any;
  const{data:row,error}=await db.from("platform_service_credentials")
    .select("id,key_id,secret_hash,status,expires_at,scopes").eq("key_id",keyId).maybeSingle();
  if(error||!row||!verifyServiceSecret(secret,row.secret_hash))throw new Error("Service credential refused");
  const scopes=z.array(z.object({
    tenantId:z.string().uuid(),productKey:z.string().min(2),
    brandIds:z.array(z.string().uuid()).optional(),
    locationIds:z.array(z.string().uuid()).optional(),
    capabilities:z.array(z.string()),
  })).parse(row.scopes);
  return{
    db,
    credential:{
      id:row.id,keyId:row.key_id,secretHash:row.secret_hash,status:row.status,
      expiresAt:row.expires_at,scopes,
    } as ServiceCredentialRecord,
  };
}

export async function serveBusinessIntelligenceSummary(request:Request){
  try{
    const input=schema.parse(await request.json());
    const{db,credential}=await authenticate(request);
    authoriseUnbrandedServiceScope(credential,{
      tenantId:input.tenantId,productKey:input.productKey,locationId:input.locationId??undefined,
      capability:"intelligence.read",
    });

    const now=new Date();
    const cutoff=new Date(now.getTime()-input.days*86400000).toISOString();
    let query=db.from("platform_events")
      .select("event_type,payload,occurred_at,location_id",{count:"exact"})
      .eq("tenant_id",input.tenantId)
      .eq("product_key",input.productKey)
      .gte("occurred_at",cutoff)
      .lte("occurred_at",now.toISOString())
      .order("occurred_at",{ascending:false})
      .limit(5000);
    if(input.locationId)query=query.eq("location_id",input.locationId);
    const{data:events,error,count}=await query;
    if(error)throw new Error(error.message);

    const summary=summariseDishbeeEvents(events,count);

    await db.from("platform_service_credentials").update({last_used_at:new Date().toISOString()}).eq("id",credential.id);
    return reply({
      brandSurface:"Dishbee Buzz",
      periodDays:input.days,
      generatedAt:new Date().toISOString(),
      ...summary,
      ...(input.productKey==="dishbee"?{demandBaseline:buildDishbeeDemandBaseline(events,count,input.days,now)}:{}),
    });
  }catch(error){
    if(error instanceof z.ZodError)return reply({error:"Invalid business-intelligence request"},422);
    const message=error instanceof Error?error.message:"Business-intelligence request refused";
    if(/credential|scope|authorization|expired/i.test(message))return reply({error:message},403);
    return reply({error:message},503);
  }
}
