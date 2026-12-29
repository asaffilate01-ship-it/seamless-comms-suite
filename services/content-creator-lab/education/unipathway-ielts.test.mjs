import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {deliverIelts} from './unipathway-ielts.mjs'
function setup(kind='practice'){
 const tenant=randomUUID(),learner=randomUUID(),id=randomUUID(),registration=randomUUID()
 const binding={tenant,source:'https://school.invalid',sourceKey:'p'.repeat(45),readToken:'t'.repeat(45),origin:'https://central.invalid',key:'k'.repeat(45),privacyKey:'s'.repeat(45)}
 const job={tenant,learner,id,registration,kind}
 const stamp='2026-12-01T00:00:00Z',row={id,tenant_id:tenant,student_id:learner,user_id:learner,submitted_at:stamp,created_at:stamp,reviewed_by:randomUUID(),feedback_by:randomUUID(),reviewed_at:stamp,feedback_at:stamp,
  track:'academic',unit_week:3,skill:'listening',lab_kind:'language',activity_id:'dictation:en-ielts-class-7',answer_text:'sensitive',storage_path:'private',teacher_feedback:'individual'}
 const ledger=new Map()
 const send=async(url,opts)=>{
  assert.equal(opts.redirect,'error')
  const u=new URL(url)
  if(u.origin===binding.source){
   assert.equal(u.searchParams.get('tenant_id'),'eq.'+tenant)
   assert.doesNotMatch(u.searchParams.get('select'),/answer_text|content|teacher_feedback|storage_path|audio_path/)
   return Response.json([row])
  }
  assert.equal(u.origin,binding.origin)
  assert.equal(u.pathname,'/xapi/statements')
  const uuid=u.searchParams.get('statementId')
  if(opts.method==='PUT'){
   assert(![learner,id,tenant,'sensitive','private','individual'].some(x=>opts.body.includes(x)))
   if(ledger.has(uuid))assert.equal(ledger.get(uuid),opts.body)
   ledger.set(uuid,opts.body)
   return new Response(null,{status:204})
  }
  return Response.json(JSON.parse(ledger.get(uuid)))
 }
 return {binding,job,row,send,ledger}
}
for(const kind of ['practice','recording','lab'])test(kind+' isolates centres and retries safely',async()=>{
 const {binding,job,row,send,ledger}=setup(kind)
 for(const track of ['academic','general']){
  row.track=track
  const a=await deliverIelts(binding,job,send)
  assert.deepEqual(await deliverIelts(binding,job,send),a)
  assert.equal(ledger.size,2)
  ledger.clear()
 }
 row.tenant_id=randomUUID()
 await assert.rejects(deliverIelts(binding,job,send))
 assert.equal(ledger.size,0)
})
test('reject unrecognised activity, learner mismatch, forged receipt and reversed review time',async()=>{
 const {binding,job,row,send}=setup('lab')
 await assert.rejects(deliverIelts(binding,{...job,learner:randomUUID()},send))
 await assert.rejects(deliverIelts(binding,job,(url,o)=>o.method==='GET'?Response.json({}):send(url,o)))
 row.feedback_at='2021-01-01T00:00:00Z'
 await assert.rejects(deliverIelts(binding,job,send))
 row.feedback_at=null;row.activity_id='speaking:en-ielts-class-7'
 await assert.rejects(deliverIelts(binding,job,send))
})

import {sync} from './ielts-sync.mjs'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
for(const kind of ['practice','recording','lab'])test(kind+' requires a distinct reviewer',async()=>{
 const {binding,job,row,send,ledger}=setup(kind)
 for(const bad of [null,job.learner]){
  row.feedback_by=row.reviewed_by=bad
  await assert.rejects(deliverIelts(binding,job,send))
  assert.equal(ledger.size,0)
 }
})
for(const track of ['academic','general'])test(track+' durable reconciliation and interrupted receipt',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'ielts-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const file=join(dir,'ledger.sqlite')
 const {binding,job,row,send,ledger}=setup()
 const {tenant,learner,registration}=job
 row.track=track;row.reviewed_at=null
 const e={tenant,learner,registration,track,from:'2026-11-01T00:00:00.000Z'}
 const now=Date.parse('2026-12-02T00:00:00Z')
 let lost=true
 const transport=async(url,options)=>{
  const u=new URL(url)
  if(u.origin===binding.source){
   assert.equal(u.searchParams.get('tenant_id'),'eq.'+tenant)
   assert.doesNotMatch(u.searchParams.get('select'),/answer_text|storage_path|audio_path|teacher_feedback/)
   if(!u.pathname.endsWith('ielts_practice_submissions')||u.searchParams.get('id')?.startsWith('gt.'))return Response.json([])
   if(!u.searchParams.has('id'))assert.equal(u.searchParams.get('track'),'eq.'+track)
  }
  const r=await send(url,options)
  if(lost&&options.method==='PUT'){lost=false;throw Error('lost response')}
  return r
 }
 const run=(delta=0,list=[e])=>sync(binding,list,file,transport,now+delta)
 await assert.rejects(run(0,[e,e]))
 await assert.rejects(run(0,[{...e,tenant:randomUUID()}]))
 assert.equal((await run()).waiting,1)
 assert.equal((await run(500)).waiting,1)
 assert.equal((await run(61000)).verified,1)
 assert.equal(ledger.size,1)
 assert.equal((await run(62000)).unchanged,1)
 row.reviewed_at='2026-12-01T14:00:00Z'
 assert.equal((await run(63000)).verified,1)
 assert.equal(ledger.size,2)
 assert.equal((await run(64000,[{...e,registration:randomUUID()}])).quarantined,1)
 await assert.rejects(sync({...binding,privacyKey:'x'.repeat(45)},[e],file,transport,now))
 row.tenant_id=randomUUID()
 await assert.rejects(run())
})
