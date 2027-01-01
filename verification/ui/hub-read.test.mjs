import {test} from "node:test"
import assert from "node:assert/strict"
import {readHub} from "../../src/modules/connectors/hub-read.ts"

const scope = {tenantId:"space", productKey:"one"}
function fixture(role) {
 const calls=[]
 const supabase={
 rpc:async()=>({data:false}),
 from(table){
 if(table==="tenant_members")return {select(){return this},eq(){return this},maybeSingle:async()=>({data:role?{role}:null})}
 const log={table}
 calls.push(log)
 return {
 select(fields){log.fields=fields;return this},
 eq(k,v){log[k]=v;return this},or(v){log.or=v;return this},
 order(){return this},limit(){return this},
 then(resolve,reject){
 if(table==="connector_health_checks")return reject(Error("confidential"))
 if(table==="connector_webhook_inbox")return resolve({error:{message:"confidential"}})
 resolve({data:table==="provider_bindings"?[{id:"reference"}]:[]})
 }
 }
 }}
 return {context:{userId:"user",supabase},calls}
}

test("unavailable connector sources preserve other scoped results and redact errors",async()=>{
 const {context,calls}=fixture("admin")
 const result=await readHub(context,scope)
 assert.equal(result.health,null)
 assert.equal(result.webhookCount,null)
 assert.deepEqual(result.bindings,[{id:"reference"}])
 assert.deepEqual(result.sync,[])
 assert.equal(result.admin,true)
 assert(!JSON.stringify(result).includes("confidential"))
 assert.equal(calls.length,8)
 for(const c of calls){
 assert(!/\*|payload|secret|cursor|metrics|last_error|greeting/.test(c.fields))
 if(c.table!=="product_provider_requirements")assert.equal(c.tenant_id,scope.tenantId)
 if(c.table==="communication_identities")assert.equal(c.or,"product_key.eq.one,product_key.is.null")
 else assert.equal(c.product_key,scope.productKey)
 }
})

test("members do not load admin contact or reception data and outsiders get no queries",async()=>{
 const viewer=fixture("viewer")
 const result=await readHub(viewer.context,scope)
 assert.equal(result.admin,false)
 assert(!viewer.calls.some(c=>/communication|reception/.test(c.table)))
 const guest=fixture(null)
 await assert.rejects(readHub(guest.context,scope),/Tenant access required/)
 assert.equal(guest.calls.length,0)
})
