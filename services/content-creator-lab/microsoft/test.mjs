import {prepare} from './stage.mjs'
import {service,deliver} from '../education/service.mjs'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const digest=x=>createHash('sha256').update(x).digest('hex')
import assert from 'node:assert/strict'
const dir=process.argv[2],catalogue=readFileSync(dir+'/Private/catalogue.json')
const uid='a6d72856-2660-4688-8895-bccee3b08206',space='61d72856-2660-4688-8895-bccee3b08206'
const identity={url:'https://test.invalid',key:'synthetic'}
const distinct=new Set()
for(const row of JSON.parse(catalogue)){
 const org=row.org,body=prepare(dir,org,row.exam)
 assert(!distinct.has(body.data.id))
 distinct.add(body.data.id)
 assert.throws(()=>prepare(dir,org,'../wrong'))
 let saved
 const rpc=async(name,p)=>{
  if(name==='omni_course_space_v1')return space
  assert.equal(name,'omni_course_v1');assert.equal(p.p_subject,uid)
  assert.equal(p.p_action,'save');saved=p.p_data
  return {id:saved.id}
 }
 async function attempt(payload,aal){
  const claim=Buffer.from(JSON.stringify({sub:uid,aal,exp:Date.now()/1000+60})).toString('base64url')
  return (await service(new Request('https://test.invalid',{method:'POST',headers:{Authorization:'Bearer example.'+claim+'.test','content-type':'application/json'},body:JSON.stringify(payload)}),{identity,rpc,targets:{},remote:async()=>Response.json({id:uid,factors:[{factor_type:'totp',status:'verified'}]})})).status
 }
 assert.equal(await attempt(body,'aal1'),403)
 assert.equal(await attempt({...body,institution:org==='skillfinch'?'unipathway':'skillfinch'},'aal2'),400)
 assert.equal(saved,undefined)
 assert.equal(await attempt(body,'aal2'),200)
 assert.equal(digest(JSON.stringify(saved.learner)),row.projected)
 let ack=0
 const event={id:uid,institution:org,course:saved.id,revision:1,content:saved.learner}
 const receive=async(name,p)=>{
  if(name==='omni_delivery_v1')return {institution:org,subject:uid,token:'0'.repeat(64)}
  if(p.p_action==='interop_pending')return [event]
  assert.equal(p.p_action,'interop_ack');ack++;return {id:uid}
 }
 const targets={[org]:identity}
 await assert.rejects(deliver(org,space,receive,targets,async()=>Response.json({id:uid,durable:false})))
 assert.equal(ack,0)
 assert.equal(await deliver(org,space,receive,targets,async(url,init)=>{
   assert(url.endsWith('/rest/v1/rpc/oq_stage_v1'))
   assert.deepEqual(JSON.parse(init.body).p_event,event)
   return Response.json({id:uid,durable:true})
 }),'staged')
 assert.equal(ack,1)
 console.log(org,row.exam,'simulated identity, save, scope, durable staging and acknowledgement passed')
}
assert.equal(distinct.size,204)
