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
