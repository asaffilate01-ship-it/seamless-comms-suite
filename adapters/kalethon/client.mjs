import { createHmac } from "node:crypto";
const origin="https://kalethon.com";
const divisions=["lifestyle","performance","studio","leather","fight","teams","equipment"];
const scopes=["catalogue:read","availability:read","trade:request"];
const sku=/^[A-Z0-9-]{1,120}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const tokenPattern=/^[a-z][a-z0-9-]{2,47}\.[A-Za-z0-9_-]{43,128}$/;
const teamsProducts={
 "Team kits":["Football match kits","Football training wear","Cricket match whites","Cricket coloured kits","Rugby kits","Basketball kits","Volleyball kits"],
 "Custom manufacturing":["Sublimated jerseys","Team shorts","Custom tracksuits","Embroidered polos","Club hoodies","Staff uniforms","Team bags"]
};
const isRecord=x=>x&&typeof x==="object"&&!Array.isArray(x);
const exact=(x,keys)=>isRecord(x)&&Object.keys(x).sort().join(",")===keys.slice().sort().join(",");
const iso=x=>typeof x==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(x)&&Number.isFinite(Date.parse(x));
const string=(x,max)=>typeof x==="string"&&x.length>0&&x.length<=max&&!/[\x00-\x1f]/.test(x);
function tradePayload(x){
 if(!exact(x,["externalId","department","category","product","quantity","decoration","consentVersion","authorised"])||!uuid.test(x.externalId)||x.department!=="team-pro"||!Object.hasOwn(teamsProducts,x.category)||!teamsProducts[x.category].includes(x.product)||!Number.isSafeInteger(x.quantity)||x.quantity<1||x.quantity>10000||!["undecided","none","embroidery","sublimation","debossing","print"].includes(x.decoration)||x.authorised!==true||x.consentVersion!=="partner-trade-v1")throw Error("Approved exact Teams product request required");
 return {externalId:x.externalId,department:x.department,category:x.category,product:x.product,quantity:x.quantity,decoration:x.decoration,consentVersion:x.consentVersion,authorised:true};
}
async function readBounded(response){
 if(!response.body)throw Error("KALËTHON response unavailable");
 const declared=response.headers.get("content-length");
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>65536))throw Error("KALËTHON response exceeds limit");
 const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
 let n=0,text="";
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>65536){await reader.cancel().catch(()=>{});throw Error("KALËTHON response exceeds limit");}text+=decoder.decode(value,{stream:true});}return JSON.parse(text+decoder.decode());}
 finally{reader.releaseLock();}
}
function catalogueResult(x,division,after,limit){
 if(!exact(x,["version","items","nextCursor"])||x.version!=="1"||!Array.isArray(x.items)||x.items.length>limit)throw Error("Invalid catalogue result");
 let previous=after??"";
 for(const p of x.items){
 if(!exact(p,["sku","name","slug","divisions","currency","priceMinorUnits","productUrl"])||!sku.test(p.sku)||p.sku<=previous||!string(p.name,160)||!(/^[a-z0-9-]{1,120}$/).test(p.slug)||!Array.isArray(p.divisions)||p.divisions.length!==1||p.divisions[0]!==division||p.currency!=="GBP"||!Number.isSafeInteger(p.priceMinorUnits)||p.priceMinorUnits<0||p.productUrl!==origin+"/products/"+encodeURIComponent(p.slug))throw Error("Invalid scoped catalogue result");
 previous=p.sku;
 }
 if(x.nextCursor!==null&&(x.items.length!==limit||x.nextCursor!==previous))throw Error("Invalid catalogue cursor");
 return x;
}
function availabilityResult(x,requested){
 if(!exact(x,["version","sku","scope","state","sizes","notice"])||x.version!=="1"||x.sku!==requested||!["verified_size","product_only"].includes(x.scope)||!["untracked","unknown","available","sold_out"].includes(x.state)||!Array.isArray(x.sizes)||x.sizes.length>40||!string(x.notice,180))throw Error("Invalid availability result");
 const seen=new Set();
 for(const s of x.sizes){
 if(!exact(s,["size","state"])||!string(s.size,40)||seen.has(s.size)||!(x.scope==="verified_size"?["available","sold_out"]:["unverified"]).includes(s.state))throw Error("Invalid size result");
 seen.add(s.size);
 }
 return x;
}
function statusResult(x,id){
 if(!exact(x,["version","externalId","status","receivedAt","reviewedAt","notice"])||x.version!=="1"||x.externalId!==id||!["received","follow-up","declined"].includes(x.status)||!iso(x.receivedAt)||(x.status==="received"?x.reviewedAt!==null:!iso(x.reviewedAt))||!string(x.notice,180))throw Error("Invalid partner status");
 return x;
}
// The source resolver must authenticate actor, check tenant membership and entitlement,
// obtain the exact record and persisted approval, and retrieve its tenant-specific secret.
// There is deliberately no default/global credential or browser input mapping.
export function createKalethonConnector({resolveAccess,fetchImpl=fetch,clock=Date.now}){
 if(typeof window!=="undefined")throw Error("KALËTHON connector is server-only");
 if(typeof resolveAccess!=="function"||typeof fetchImpl!=="function"||typeof clock!=="function")throw Error("Current source access resolver required");
 async function current(input,scope,division,needsTrade){
 const a=await resolveAccess({actor:input.actor,tenantId:input.tenantId,resourceId:input.resourceId,scope,division});
 if(!isRecord(a)||a.enabled!==true||a.tenantId!==input.tenantId||a.resourceId!==input.resourceId||!string(a.tenantId,128)||!string(a.resourceId,128)||!string(a.bindingId,128)||!Number.isSafeInteger(a.revision)||a.revision<0||!iso(a.expiresAt)||Date.parse(a.expiresAt)<=clock()||typeof a.token!=="string"||!tokenPattern.test(a.token)||!Array.isArray(a.scopes)||!a.scopes.every(s=>scopes.includes(s))||!a.scopes.includes(scope)||!Array.isArray(a.divisions)||!a.divisions.every(d=>divisions.includes(d))||!a.divisions.includes(division))throw Error("Approved current tenant binding required");
 let payload=null;
 if(needsTrade){if(a.persistedApproval!==true)throw Error("Recorded source authorisation required");payload=tradePayload(a.request);}
 return {token:a.token,payload,fingerprint:JSON.stringify([a.tenantId,a.resourceId,a.bindingId,a.revision,a.expiresAt,a.token,[...a.scopes].sort(),[...a.divisions].sort(),payload])};
 }
 async function request(input,scope,division,path,validate,needsTrade=false,write=false){
 if(!divisions.includes(division))throw Error("Select an approved division");
 const a=await current(input,scope,division,needsTrade);
 const target=typeof path==="function"?path(a.payload):path;
 const headers={Authorization:"Bearer "+a.token,Accept:"application/json"};
 let body;
 if(write){
 body=JSON.stringify(a.payload);const t=String(Math.floor(clock()/1000));
 headers["Content-Type"]="application/json";headers["X-Kalethon-Timestamp"]=t;
 headers["X-Kalethon-Signature"]="v1="+createHmac("sha256",a.token).update("kalethon-trade-v1\nPOST\n/api/v1/trade-requests\n"+t+"\n"+body,"utf8").digest("hex");
 }
 let response;
 try{response=await fetchImpl(origin+target,{method:write?"POST":"GET",headers,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000),...(write?{body}:{})});}
 catch{throw Error(write?"Handover outcome uncertain; reconcile the same approved reference before retrying":"KALËTHON connection unavailable");}
 if(!response.ok){if(response.body)await response.body.cancel().catch(()=>{});throw Error("KALËTHON request refused ("+response.status+")");}
 let result;
 try{result=validate(await readBounded(response),a.payload);}
 catch{throw Error(write?"Handover response uncertain; reconcile the same approved reference":"Invalid KALËTHON response");}
 try{if((await current(input,scope,division,needsTrade)).fingerprint!==a.fingerprint)throw Error();}
 catch{throw Error(write?"Source authorisation changed; reconcile the same approved reference, do not resend automatically":"Source authorisation changed; discard result");}
 return result;
 }
 return {
 catalogue(input){const {division,after=null,limit=20}=input;if((after!==null&&!sku.test(after))||!Number.isSafeInteger(limit)||limit<1||limit>50)throw Error("Invalid catalogue page");const p=new URLSearchParams({division,limit:String(limit)});if(after)p.set("after",after);return request(input,"catalogue:read",division,"/api/v1/catalogue?"+p,x=>catalogueResult(x,division,after,limit));},
 availability(input){if(!sku.test(input.sku))throw Error("Invalid SKU");return request(input,"availability:read",input.division,"/api/v1/availability?"+new URLSearchParams({sku:input.sku}),x=>availabilityResult(x,input.sku));},
 submitTrade(input){return request(input,"trade:request","teams","/api/v1/trade-requests",(x,p)=>statusResult(x,p.externalId),true,true);},
 tradeStatus(input){return request(input,"trade:request","teams",p=>"/api/v1/trade-requests?"+new URLSearchParams({externalId:p.externalId}),(x,p)=>statusResult(x,p.externalId),true,false);}
 };
}
