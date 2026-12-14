import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {createKalethonConnector} from "./client.mjs";
const time=Date.parse("2026-12-12T21:24:00Z"),input={actor:"verified-actor",tenantId:"tenant-a",resourceId:"approved-request"};
const token="teams-a."+"a".repeat(43),id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const trade={externalId:id,department:"team-pro",category:"Team kits",product:"Cricket match whites",quantity:20,decoration:"embroidery",authorised:true,consentVersion:"partner-trade-v1"};
const binding={enabled:true,tenantId:input.tenantId,resourceId:input.resourceId,bindingId:"binding-a",revision:1,expiresAt:"2027-01-01T00:00:00Z",token,scopes:["catalogue:read","availability:read","trade:request"],divisions:["performance","teams"],persistedApproval:true,request:trade};
const status={version:"1",externalId:id,status:"received",receivedAt:"2026-12-12T21:24:00Z",reviewedAt:null,notice:"Enquiry only; no quote, order, reservation or payment."};
test("signed Teams handover uses persisted source request and fixed host, no personal information",async()=>{
 let calls=0;
 const c=createKalethonConnector({clock:()=>time,resolveAccess:async()=>binding,fetchImpl:async(url,opts)=>{
 calls++;assert.equal(url,"https://kalethon.com/api/v1/trade-requests");assert.equal(opts.method,"POST");assert.equal(opts.redirect,"error");assert.equal(opts.headers.Authorization,"Bearer "+token);
 const body=JSON.parse(opts.body);assert.deepEqual(body,trade);
 const timestamp=opts.headers["X-Kalethon-Timestamp"];const expected=createHmac("sha256",token).update("kalethon-trade-v1\nPOST\n/api/v1/trade-requests\n"+timestamp+"\n"+opts.body).digest("hex");
 assert.equal(opts.headers["X-Kalethon-Signature"],"v1="+expected);
 return Response.json(status,{status:201});
 }});
 assert.deepEqual(await c.submitTrade({...input,request:{email:"do-not-send@example.test"}}),status);assert.equal(calls,1);
});
test("foreign tenant, stale binding, no consent, wrong scope and personal payload are blocked before calls",async()=>{
 let calls=0;
 for(const bad of [{...binding,tenantId:"other"},{...binding,enabled:false},{...binding,expiresAt:"2026-01-01T00:00:00Z"},{...binding,persistedApproval:false},{...binding,scopes:["catalogue:read"]},{...binding,divisions:["performance"]},{...binding,request:{...trade,playerName:"Sensitive"}}]){
 const c=createKalethonConnector({clock:()=>time,resolveAccess:async()=>bad,fetchImpl:async()=>{calls++;return Response.json(status);}});
 await assert.rejects(c.submitTrade(input));
 }
 assert.equal(calls,0);
});
test("access revision rechecked; uncertain write never retried automatically",async()=>{
 let reads=0,calls=0;
 const c=createKalethonConnector({clock:()=>time,resolveAccess:async()=>({...binding,revision:++reads}),fetchImpl:async()=>{calls++;return Response.json(status);}});
 await assert.rejects(c.submitTrade(input),/authorisation changed/);assert.equal(calls,1);
 const offline=createKalethonConnector({clock:()=>time,resolveAccess:async()=>binding,fetchImpl:async()=>{calls++;throw Error("do not leak");}});
 await assert.rejects(offline.submitTrade(input),/outcome uncertain/);assert.equal(calls,2);
});
test("catalogue verifies exact division, product link and monotonic cursor",async()=>{
 const item={sku:"KAL-POLO-BONE",name:"Court Polo",slug:"court-polo-bone",divisions:["performance"],currency:"GBP",priceMinorUnits:8500,productUrl:"https://kalethon.com/products/court-polo-bone"};
 const page={version:"1",items:[item],nextCursor:null};
 const make=x=>createKalethonConnector({clock:()=>time,resolveAccess:async()=>binding,fetchImpl:async(url,opts)=>{assert.equal(new URL(url).searchParams.get("division"),"performance");assert.equal(opts.method,"GET");return Response.json(x);}});
 assert.deepEqual(await make(page).catalogue({...input,division:"performance"}),page);
 for(const bad of [{...page,items:[{...item,divisions:["leather"]}]},{...page,items:[{...item,productUrl:"https://other.test/"}]},{...page,items:[item,item]},{...page,nextCursor:"KAL-OTHER"},{...page,items:[{...item,internalCost:1}]}])await assert.rejects(make(bad).catalogue({...input,division:"performance"}),/Invalid/);
});
test("trade status must match the persisted opaque source ID and never expose review notes",async()=>{
 const c=createKalethonConnector({clock:()=>time,resolveAccess:async()=>binding,fetchImpl:async(url,opts)=>{assert.equal(opts.method,"GET");assert.equal(new URL(url).searchParams.get("externalId"),id);return Response.json({...status,reviewNote:"internal"});}});
 await assert.rejects(c.tradeStatus(input),/Invalid/);
});
