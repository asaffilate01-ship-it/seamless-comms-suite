import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import {institutions} from '../education/connector.mjs'
import {checkPortfolio,records} from '../education/lms-records.mjs'
import {central} from './central.mjs'
import {recordEvent} from './event.mjs'
import {providers,forwarder} from './federation.mjs'
const key=()=>randomBytes(32).toString('base64url')
const bindings=institutions.map(org=>({org,tenant:randomUUID(),read:key(),write:key(),
 provider:{origin:'https://'+org+'.invalid',user:org,password:key(),lms:key()}}))
const origin='https://gateway.invalid'
const client=b=>({origin,org:b.org,key:b.provider.lms})
async function setup(t,send){
 const db=new DatabaseSync(':memory:')
 const server=central(db,bindings,{portfolio:true,send})
 server.listen(0,'127.0.0.1');await once(server,'listening')
 t.after(()=>{server.close();db.close()})
 return (url,opts)=>fetch(url.replace(origin,'http://127.0.0.1:'+server.address().port),opts)
}
test('portfolio requires every LMS and independent provider credentials and origins',()=>{
 assert.throws(()=>providers(bindings.slice(1),true))
 for(const field of ['origin','password','lms']){
  const copy=structuredClone(bindings);copy[0].provider[field]=copy[1].provider[field]
  assert.throws(()=>providers(copy,true))
 }
 for(const value of ['http://plain.invalid','https://user@test.invalid','https://test.invalid/admin']){
  const copy=structuredClone(bindings);copy[0].provider.origin=value
  assert.throws(()=>providers(copy,true))
 }
})
test('synthetic LMS round trips through ten bindings for both protocol versions',async t=>{
 const data=new Map(),visited=new Set()
 const send=await setup(t,async(url,opts)=>{
  const u=new URL(url),b=bindings.find(x=>x.provider.origin===u.origin)
  const version=opts.headers['x-experience-api-version']
  const headers={'x-experience-api-version':version,etag:'"a"','x-experience-api-consistent-through':new Date().toISOString()}
  assert.equal(opts.headers.authorization,'Basic '+Buffer.from(b.org+':'+b.provider.password).toString('base64'))
  assert.equal(opts.redirect,'error')
  visited.add(u.origin+version)
  if(u.pathname==='/xapi/about')return Response.json({version:[version]},{headers})
  if(opts.method==='PUT'){
   if(data.has(url))assert.deepEqual(data.get(url),opts.body)
   if(u.pathname.endsWith('/statements'))assert.equal(JSON.parse(opts.body).actor.account.homePage,'https://probe.invalid/'+b.org)
   else assert.equal(opts.headers['if-none-match'],'*')
   data.set(url,opts.body)
   return new Response(null,{status:204,headers})
  }
  if(opts.method==='DELETE'){
   assert.equal(opts.headers['if-match'],'"a"');assert.ok(data.delete(url))
   return new Response(null,{status:204,headers})
  }
  return new Response(data.get(url),{status:data.has(url)?200:404,headers})
 })
 await checkPortfolio(origin,Object.fromEntries(bindings.map(b=>[b.org,b.provider.lms])),send)
 assert.equal(visited.size,20);assert.equal(data.size,20)
})
test('binary bodies, header isolation, denied credentials and network failures',async t=>{
 let calls=0
 const send=await setup(t,async(url,{headers,body})=>{
  calls++
  assert.equal(headers.cookie,undefined);assert.equal(headers['x-forwarded-for'],undefined)
  if(url.endsWith('/agents'))return Response.redirect('https://bad.invalid')
  if(url.endsWith('/about'))throw Error('private')
  return new Response(body,{headers:{'content-type':headers['content-type'],'set-cookie':'private=1'}})
 })
 const b=client(bindings[0]),request=records(b,send)
 for(const k of [bindings[1].provider.lms,bindings[0].read,bindings[0].write])
  assert.equal((await records({...b,key:k},send)('about')).status,401)
 assert.throws(()=>request('../admin'));assert.equal(calls,0)
 for(const path of ['activities/profile','agents/profile','statements','activities']){
  const body=Buffer.from([255,0,22,91])
  const r=await request(path,{method:'POST',body,headers:{cookie:'test','x-forwarded-for':'test','content-type':'multipart/mixed; boundary=x'}})
  assert.equal(r.headers.get('set-cookie'),null)
  assert.deepEqual(Buffer.from(await r.arrayBuffer()),body)
 }
 for(const path of ['agents','about'])assert.equal((await request(path)).status,502)
})
test('historical forwarding retries without losing or duplicating healthy rows',async()=>{
 const db=new DatabaseSync(':memory:'),{org,tenant}=bindings[0]
 const ids=[]
 for(let i=0;i<3;i++)recordEvent(db,{org,tenant,mfa:true,id:randomUUID()},randomUUID(),'course.start')
 const clients=providers(bindings,true)
 const send=async(url,opts)=>{
  assert.equal(new URL(url).origin,bindings[0].provider.origin)
  const id=JSON.parse(opts.body).id
  assert.equal(new URL(url).searchParams.get('statementId'),id)
  ids.push(id)
  if(ids.length===1)throw Error('lost response')
  return new Response(null,{status:204,headers:{'x-experience-api-version':ids.length===2?'2.0.0':'1.0.3'}})
 }
 const flush=forwarder(db,clients,send)
 await Promise.all([flush(),flush()]);await flush()
 assert.equal(ids.length,3)
 db.exec('update upstream_delivery set retry=0')
 await forwarder(db,clients,send)()
 assert.deepEqual(ids.slice(3),ids.slice(0,2))
 assert.equal(db.prepare('select count(*) n from upstream_delivery where received is not null').get().n,3)
 db.close()
})
