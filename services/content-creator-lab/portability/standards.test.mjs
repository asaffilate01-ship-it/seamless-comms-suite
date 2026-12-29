import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,randomUUID} from 'node:crypto'
import JSZip from 'jszip'
import {central,relay} from './central.mjs'
import {recordEvent} from './event.mjs'
import {institutions} from '../education/connector.mjs'
import {airBank,airCourse} from '../curriculum/aviation.mjs'
import {buildSet,digest,formats} from './standards.mjs'
import {requirements,register} from './review.mjs'
import {plans,pack} from '../curriculum/pilots.mjs'
import {bankFor} from './practice.mjs'
const token=()=>randomBytes(32).toString('base64url')
test('ten tenants share an LRS without sharing credentials, records or read access',async t=>{
 const db=new DatabaseSync(':memory:'),local=new DatabaseSync(':memory:')
 const bindings=institutions.map(org=>({org,tenant:randomUUID(),read:token(),write:token()}))
 assert.throws(()=>central(db,[bindings[0],bindings[0]]))
 const server=central(db,bindings)
 server.listen(0,'127.0.0.1');await once(server,'listening')
 t.after(()=>{server.close();db.close();local.close()})
 const base='http://127.0.0.1:'+server.address().port,url='https://lrs.invalid'
 for(const {org,tenant,write,read} of bindings){
  const id=randomUUID(),reg=randomUUID()
  recordEvent(local,{org,tenant,id,mfa:true},reg,'assignment.submit')
  let drop=true
  const drain=relay(local,{org,tenant,key:write,url},async(path,opts)=>{
   const res=await fetch(path.replace(url,base),opts)
   assert.equal(res.status,204)
   if(drop){drop=false;throw Error('Lost response')}
   return res
  })
  await assert.rejects(drain(),/Lost response/)
  assert.equal(await drain(),1);assert.equal(await drain(),0)
  const path=base+'/v1/'+org+'/'+tenant+'/'+id+'/statements'
  const get=key=>fetch(path+'?registration='+reg,{headers:{Authorization:'Bearer '+key,'X-Experience-API-Version':'2.0.0'}})
  assert.equal((await get(write)).status,403)
  assert.equal((await get(token())).status,401)
  assert.equal((await get(bindings.find(b=>b.org!==org).read)).status,403)
  const {statements}=await (await get(read)).json()
  assert.equal(statements.length,1)
  const {stored,...x}=statements[0];x.timestamp=new Date(0).toISOString()
  const put=()=>fetch(path+'?statementId='+x.id,{method:'PUT',headers:{Authorization:'Bearer '+write,'X-Experience-API-Version':'1.0.3'},body:JSON.stringify(x)})
  assert.equal((await put()).status,409)
  x.context.registration=randomUUID();assert.equal((await put()).status,403)
 }
 assert.equal(db.prepare('select count(*) n from activity_statements').get().n,10)
})
for(const org of institutions)test(org+' produces scoped, reproducible packages without staff keys',async()=>{
 const draft=airCourse(org,'airenglish'),bank=airBank(org,'airenglish')
 draft.classes[0].content.slides[0].notes='PRIVATE_TEACHER'
 bank.push({prompt:'Test number?',numeric:12,outcome:draft.outcomes[0]})
 const {report,bytes}=await buildSet(draft,bank)
 const z=await JSZip.loadAsync(bytes,{checkCRC32:true})
 for(const name of formats){
  const file=await z.file(report.files[name]).async('nodebuffer')
  assert.equal(digest(file),report.hashes[name])
  const pkg=await JSZip.loadAsync(file,{checkCRC32:true})
  if(name==='qti'){assert.equal(Object.keys(pkg.files).length,bank.length+1);continue}
  const html=await pkg.file('index.html').async('string')
  assert(!html.includes('PRIVATE_TEACHER')&&!html.includes(bank[0].prompt))
 }
 await assert.rejects(buildSet(draft,bank.slice(0,3)))
 const config={draft,bank,pack:bytes,proof:{},course:randomUUID(),space:randomUUID(),revision:2,moderator:randomUUID(),expires:'2099-01-01'}
 for(const [profile,cases] of Object.entries(requirements)){
  config.proof[profile]={profile,course:config.course,space:config.space,revision:2,moderator:config.moderator,
   artifact:profile==='lrs'?digest(JSON.stringify(report)):report.hashes[profile],target:'test',reference:'synthetic evidence',tests:Object.fromEntries(cases.map(c=>[c,true]))}
 }
 const db={query:async(_,args)=>({rows:JSON.parse(args[7])})}
 assert.equal((await register(db,config)).length,6)
 config.proof.cmi5.tests.terminated=false
 await assert.rejects(register(db,config))
})
test('existing institutional plan assignments have aligned question banks',()=>{
 for(const [plan,,orgs] of plans)for(const org of orgs.split(' ')){
  const course=pack(plan,org),bank=bankFor(org,plan)
  assert(course.outcomes.every(o=>bank.some(q=>q.outcome===o)),plan)
 }
})
