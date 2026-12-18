import test from "node:test";
import assert from "node:assert/strict";
import {freshMerqanoVerification,httpsOrigin,validMerqanoId,evaluateMerqanoFactoryReadiness} from "../../src/modules/control-plane/merqano-readiness.ts";
import {provisionMerqanoFactory} from "../../src/modules/control-plane/merqano-binding.server.ts";
const owner="10000000-0000-4000-8000-000000000001", external="20000000-0000-4000-8000-000000000002", other="30000000-0000-4000-8000-000000000003", binding="40000000-0000-4000-8000-000000000004";
test("freshness rejects missing, malformed, future and stale timestamps",()=>{
 const now=Date.parse("2026-12-12T12:00:00Z");
 for(const value of [null,"2026","not a date","2026-12-12T12:00:01Z","2026-12-11T12:00:00Z"])assert.equal(freshMerqanoVerification(value,now),false);
 assert.equal(freshMerqanoVerification("2026-12-12T11:59:59+00:00",now),true);
});
test("only genuine UUIDs and credential-free HTTPS origins pass readiness",()=>{
 for(const x of ["tenant",null,"00000000-0000-0000-0000-000000000000"])assert.equal(validMerqanoId(x),false);
 for(const x of ["https://","http://example.org","https://a:b@example.org","https://example.org/path","https://example.org/?token=private","https://example.org/#x"])assert.equal(httpsOrigin(x),null);
 assert.equal(httpsOrigin("https://example.org/"),"https://example.org");
 const base={productStatus:"active",connectionStatus:"connected",externalTenantId:external,baseUrl:"https://example.org",lastVerifiedAt:new Date().toISOString(),services:{}};
 assert.equal(evaluateMerqanoFactoryReadiness(base).ready,true);
 assert.equal(evaluateMerqanoFactoryReadiness({...base,externalTenantId:"placeholder"}).ready,false);
});
function mockDb({linked=null,current=null,failLink=false}={}){
 const writes=[];
 const state={tenants:{id:owner,slug:"marshcrunch",name:"MarshCrunch",country_code:"GB",currency:"GBP",timezone:"Europe/London"},tenant_products:{external_tenant_id:linked,config:{}},product_connections:current};
 const db={from(table){let patch=null;let action="read";const q={select(){return q},eq(){return q},order(){return q},limit(){return q},maybeSingle:async()=>({data:state[table],error:null}),update(v){action="update";patch=v;return q},insert(v){action="insert";patch=v;return q},single:async()=>{writes.push({table,action,patch});if(table==="tenant_products"&&failLink)return {data:null,error:{message:"failed"}};state[table]={id:binding,...state[table],...patch};return {data:state[table],error:null}}};return q;}};
 return {db,writes};
}
test("binding fails closed on conflicting ids, validates response and persists link before connected",async()=>{
 const env={MERQANO_APP_URL:"https://merqano.example",OMNIQORA_PUBLIC_URL:"https://omniqora.example",MERQANO_PROVISIONING_SECRET:"x".repeat(32)};
 const saved=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
 const original=globalThis.fetch;let calls=[];
 globalThis.fetch=async(_url,init)=>{const req=JSON.parse(init.body);calls.push(req.action);return Response.json(req.action==="provision_tenant"?{status:"provisioned",tenantId:external}:{status:"connected",bindingId:binding})};
 try{
  const conflict=mockDb({linked:other,current:{external_tenant_id:external,status:"connected"}});
  await assert.rejects(provisionMerqanoFactory(conflict.db,{tenant_id:owner}),/Conflicting/);assert.equal(calls.length,0);assert.equal(conflict.writes.length,0);
  const blocked=mockDb({failLink:true});await assert.rejects(provisionMerqanoFactory(blocked.db,{tenant_id:owner}),/link could not be verified/);
  assert.equal(blocked.writes.some(w=>w.patch?.status==="connected"),false);
  const success=mockDb();const result=await provisionMerqanoFactory(success.db,{tenant_id:owner});assert.equal(result.external_tenant_id,external);
  const connected=success.writes.findIndex(w=>w.patch?.status==="connected"),link=success.writes.findIndex(w=>w.table==="tenant_products");
  assert.ok(link>=0&&connected>link);
  globalThis.fetch=async()=>Response.json({status:"provisioned",tenantId:"not-a-uuid"});
  const bad=mockDb();await assert.rejects(provisionMerqanoFactory(bad.db,{tenant_id:owner}),/valid provisioned tenant/);assert.equal(bad.writes.length,0);
 }finally{globalThis.fetch=original;for(const [k,v] of Object.entries(saved)){if(v===undefined)delete process.env[k];else process.env[k]=v}}
});
