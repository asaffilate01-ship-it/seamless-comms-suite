import {prepare} from './stage.mjs'
import {service} from '../education/service.mjs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
const [folder,org,tenant]=process.argv.slice(2)
const {requests,held}=prepare(folder,org,tenant)
assert(requests.length)
assert.throws(()=>prepare(folder,org,randomUUID()))
const id=randomUUID(),space=randomUUID()
let writes=0
async function run(body,aal){
 const claims=Buffer.from(JSON.stringify({aal,sub:id,exp:Date.now()/1000+300})).toString('base64url')
 return service(new Request('https://example.invalid',{method:'POST',headers:{authorization:'Bearer fixture.'+claims+'.test','content-type':'application/json'},body:JSON.stringify(body)}),{
  identity:{url:'https://example.invalid',key:'test'},targets:{},
  remote:async()=>Response.json({id,factors:[{status:'verified',factor_type:'totp'}]}),
  rpc:async(name,args)=>{
   if(name==='omni_course_space_v1')return space
   assert.equal(name,'omni_course_v1')
   assert.equal(args.p_subject,id);assert.equal(args.p_action,'save')
   assert.equal(args.p_data.revision,0)
   assert.equal(args.p_data.institution,org)
   writes++
   return {id:args.p_data.id,revision:1}
  }
 })
}
assert.equal((await run(requests[0],'aal1')).status,403)
assert.equal((await run({...requests[0],institution:org==='skillfinch'?'unipathway':'skillfinch'},'aal2')).status,400)
for(const body of requests){
 const r=await run(body,'aal2')
 assert.equal(r.status,200);assert.equal((await r.json()).id,body.data.id)
}
assert.equal(writes,requests.length)
console.log({org,simulated:writes,localOnly:held.length})
