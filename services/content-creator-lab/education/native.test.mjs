import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {service} from './service.mjs'
const user=randomUUID(),space=randomUUID()
const identity={url:'https://native.invalid',key:'sb_publishable_test'}
function probe({aal='aal2',sub=user,exp=Date.now()/1000+300,verified=true,active=true,allowed=true,accepted=true}={}){
 const token='Bearer x.'+Buffer.from(JSON.stringify({sub,exp,aal})).toString('base64url')+'.x'
 const request=new Request('https://omniqora.invalid/api/education/v1',{method:'POST',headers:{authorization:token,'content-type':'application/json'},body:JSON.stringify({action:'access',subject:randomUUID()})})
 return service(request,{identity,targets:{},remote:async(url,opts)=>{
   assert.equal(url,identity.url+'/auth/v1/user')
   assert.equal(opts.redirect,'error')
   assert.equal(opts.headers.authorization,token)
   return accepted?Response.json({id:user,factors:verified?[{factor_type:'totp',status:'verified'}]:[]}):new Response(null,{status:401})
 },rpc:async(name,args)=>{
   if(name==='omni_course_space_v1')return active&&args.p_institution==='unipathway'?space:null
   assert.equal(name,'omni_course_v1')
   assert.deepEqual(args,{p_space:space,p_subject:user,p_action:'list',p_data:{institution:'unipathway'}})
   if(!allowed)throw Object.assign(Error(),{code:'42501'})
   return [{title:'Private course title'}]
 }})
}
test('native membership is subject bound, no titles or delivery effects',async()=>{
 assert.deepEqual(await (await probe()).json(),{subject:user,institutions:['unipathway']})
 for(const denial of [{allowed:false},{active:false}])assert.deepEqual(await (await probe(denial)).json(),{subject:user,institutions:[]})
})
test('reject foreign token, unverified factor, wrong subject, password only and expired session',async()=>{
 for(const invalid of [{accepted:false},{verified:false},{sub:randomUUID()},{aal:'aal1'},{exp:0}])assert.equal((await probe(invalid)).status,403)
})

test('school inventory and exact revision status never dispatch or expose staff material',async()=>{
 const id=randomUUID(),institution='unipathway',revision=2
 const calls=[]
 async function check(action,result,rev=revision,org=institution){
   calls.length=0
   const token='Bearer x.'+Buffer.from(JSON.stringify({sub:user,exp:Date.now()/1000+300,aal:'aal2'})).toString('base64url')+'.x'
   const request=new Request('https://omniqora.invalid/api/education/v1',{method:'POST',headers:{authorization:token,'content-type':'application/json'},body:JSON.stringify({action,institution:org,subject:randomUUID(),data:{id,revision:rev,step:'approve'}})})
   return service(request,{identity,targets:{},remote:async url=>{
     assert.equal(url,identity.url+'/auth/v1/user')
     return Response.json({id:user,factors:[{factor_type:'totp',status:'verified'}]})
   },rpc:async(name,args)=>{
     calls.push([name,args])
     if(name==='omni_course_space_v1')return space
     if(result instanceof Error)throw result
     return result
   }})
 }
 const row={id,title:'Example',revision}
 const list=await check('inventory',[{...row,staff:'private'}])
 assert.equal(list.headers.get('cache-control'),'private, no-store')
 assert.deepEqual(await list.json(),{subject:user,institution,rows:[row]})
 assert.deepEqual(calls,[['omni_course_space_v1',{p_institution:institution}],['omni_course_v1',{p_space:space,p_subject:user,p_action:'list',p_data:{institution}}]])
 for(const status of ['unmapped','review','approved','awaiting approval','held','expired']){
   const response=await check('review_status',{status,interop:false,remaining:0,tasks:['private'],source:'private'})
   assert.deepEqual(await response.json(),{subject:user,institution,id,revision,status,interop:false,remaining:status==='unmapped'?null:0})
   assert.equal(calls.length,2)
   assert.deepEqual(calls[1],['omni_course_v1',{p_space:space,p_subject:user,p_action:'review',p_data:{institution,id,revision}}])
 }
 assert.equal((await check('review_status',{status:'approved'})).status,502)
 assert.equal((await check('review_status',{},0)).status,400)
 assert.equal((await check('review_status',Object.assign(Error(),{code:'40001'}))).status,409)
 assert.equal((await check('inventory',Object.assign(Error(),{code:'42501'}))).status,403)
 assert.equal((await check('inventory',[],2,'unknown')).status,403)
 assert.equal(calls.length,0)
})
