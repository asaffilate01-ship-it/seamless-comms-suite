import {buildSet,digest,lessonBank} from '../portability/standards.mjs'
import {register,requirements} from '../portability/review.mjs'
import {airCourse,airPlans,airReview,airBank} from '../curriculum/aviation.mjs';
import {draft as videoDraft} from "../web/evidence.js";
import {labs,workshopLesson} from "../web/ai-workshop.js";
function videoCourse(org) {
 return videoDraft(org,{title:"Synthetic lab",version:"1",board:"Test",rights:"Synthetic",level:"Introduction",authorised:true,minutes:90,reference:"Test"},
   Object.entries(labs).map(([lab,v])=>({goal:v[1],lesson:workshopLesson(lab),lab,refs:[{source:0,at:3}],decision:"PRIVATE_VIDEO_DECISION"})));
}
import {queries} from "../delivery/sync.mjs";
import {stageMapping} from "./mapping.mjs";
import {privateFA} from "../curriculum/programmes.mjs";
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { randomUUID as uuid,randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { institutions } from './connector.mjs';
import { service, deliver } from './service.mjs';
import { pack } from '../curriculum/pilots.mjs';
import { annual } from '../curriculum/year.mjs';
import { catalog } from '../catalog.js';
const db=new PGlite(),file=name=>readFileSync(new URL(name,import.meta.url),'utf8');
await db.exec(`create role anon;create role authenticated;create role service_role;
create table tenants(id uuid primary key,slug text,status text);
create table tenant_products(tenant_id uuid,product_key text,status text,primary key(tenant_id,product_key));
`+file('001_course_studio.sql')+`
create function public.omni_course_space_v1(p_institution text) returns uuid language sql security definer set search_path='' as $$
select id from course_studio.spaces where institution=p_institution and enabled
$$;`+file('002_delivery.sql')+(process.env.STUDIO_BASELINE==='8'?'':file('003_lessonahead.sql'))+file('004_ilmvero.sql')+file('007_academic_control.sql')+file('008_interoperability.sql'));
assert.equal((await db.query('select count(*)::int as n from course_studio.spaces')).rows[0].n,0);
const rpc=async(name,args)=>{
 const values=Object.values(args);
 return (await db.query('select public.'+name+'('+values.map((_,i)=>'$'+(i+1)).join(',')+') as result',values.map(x=>typeof x==='object'?JSON.stringify(x):x))).rows[0].result;
};
await db.exec("create schema auth;create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz,raw_app_meta_data jsonb);create table auth.mfa_factors(user_id uuid,status text)");
const owner=uuid(),reviewer=uuid(),tenant=uuid();
await db.exec(`insert into auth.users(id) values('${reviewer}');insert into auth.mfa_factors values('${reviewer}','verified')`);
await db.exec(`insert into tenants values('${tenant}','itech-education','active');insert into tenant_products values('${tenant}','omniqora','active');`);
await assert.rejects(db.query(
 "insert into course_studio.spaces(tenant_id,institution,product_key) values($1,'unknown','omniqora')",
 [tenant]), error => error.code==='23514' && error.constraint==='spaces_institution_check');
let classes=0;
for(const institution of institutions){
 const schema=institution==='aviation'?'oq_aviation_inbox':'oq_inbox';
 const receiveName=institution==='aviation'?'oq_aviation_stage_v1':'oq_stage_v1';
 const fa=process.env.EDU_TEST_FA_DIR && ({skillfinch:'SkillFinch',unipathway:'UniPathway'})[institution];
 const air=process.env.AIR_TEST==='1'?airPlans[institutions.indexOf(institution)%airPlans.length][0]:null;
 const draft=air?airCourse(institution,air):process.env.STUDIO_VIDEO_TEST==='1'?videoCourse(institution):fa?privateFA(institution,JSON.parse(readFileSync(process.env.EDU_TEST_FA_DIR+'/'+fa+'.json','utf8'))):process.env.HYBRID_TEST==='1' && institution==='skillfinch'?pack('accounts',institution):
 process.env.HYBRID_TEST==='1' && institution==='unipathway'?annual(institution):catalog[institution],space=uuid(),connector=uuid(),id=uuid(),token=randomBytes(32).toString('hex');
 classes+=draft.classes.length;
 await db.exec(`insert into course_studio.spaces values ('${space}','${tenant}','${institution}','omniqora',true);
 insert into course_studio.members values ('${space}','${owner}','author'),('${space}','${reviewer}','reviewer'),('${space}','${connector}','connector');
 insert into course_studio.delivery values('${space}','${connector}','${token}',true);`+
 file('receiver.sql.template').replaceAll('SCHOOL',institution).replaceAll('oq_stage_v1',receiveName).replaceAll('oq_inbox',schema)+
 `insert into ${schema}.binding values('${institution}',encode(sha256(convert_to('${token}','UTF8')),'hex'),true);`);
 const protection=file("005_inbox_identity.sql.template").replaceAll("SCHOOL",institution).replaceAll("oq_inbox",schema);
 await db.exec(protection);await db.exec(protection);
 const mappingSQL=file("006_reviewed_identity.sql.template").replaceAll("SCHOOL",institution).replaceAll("oq_inbox",schema);
 await db.exec(mappingSQL);await db.exec(mappingSQL);
 let actor=owner,drop=true,stageCount=0;
 const receive=async(event,secret)=>{
   await db.query("select set_config('request.headers',$1,false)",[JSON.stringify({'x-oq-delivery':secret})]);
   await db.exec('set role anon');
   try{return await rpc(receiveName,{p_event:event})}finally{await db.exec('reset role')}
 };
 await assert.rejects(receive({institution,probe:true},'0'.repeat(64)));
 await assert.rejects(receive({institution:'other',probe:true},token));
 assert.equal((await receive({institution,probe:true},token)).ready,true);
 const remote=async(url,opt)=>{
   if(url.endsWith('/user'))return Response.json({id:actor,factors:[{status:'verified',factor_type:'totp'}]});
   if(url.includes('/user_roles'))return Response.json([{role:'admin'}]);
   assert.equal(url,'https://'+institution+'.invalid/rest/v1/rpc/'+(institution==='aviation'?'oq_aviation_stage_v1':'oq_stage_v1'));
   const event=JSON.parse(opt.body).p_event;
   if(process.env.STUDIO_VIDEO_TEST==='1'){
     assert.equal(event.content.classes.length,3);
     assert.ok(event.content.classes[1].lab.startsWith("[AI:threshold]"));
     assert(!JSON.stringify(event).includes("PRIVATE_VIDEO_DECISION"));
   }
   if(air){
    assert.equal(event.content.classes.length,5);
    for(const q of airBank(institution,air))assert(!JSON.stringify(event.content).includes(q.prompt));
   }
   if(fa)assert.ok(event.content.classes.length===draft.classes.length&&event.content.classes.every(x=>x.slides.length===draft.count));
   assert(!JSON.stringify(event).includes('"answer":'));
   const r=await receive(event,opt.headers['x-oq-delivery']);
   if(!stageCount){
    await assert.rejects(receive({...event,id:uuid(),course:uuid()},token),/another course/);
   }
   stageCount++;
   if(drop){drop=false;throw Error('Lost acknowledgement')}
   return Response.json(r)
 };
 const call=(action,data={},aal='aal2')=>service(new Request('https://test.invalid',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer x.'+Buffer.from(JSON.stringify({sub:actor,aal,exp:Date.now()/1000+120})).toString('base64url')+'.x'},body:JSON.stringify({action,institution,data})}),{rpc,remote,targets:{[institution]:{url:'https://'+institution+'.invalid',key:'test'}},compass:{url:'https://test.invalid',key:'test'}});
 assert.equal((await call('list',{},'aal1')).status,403);
 const data={id,revision:0,draft};
 assert.equal((await call('save',data)).status,200);
 assert.equal((await call('save',data)).status,409);
 const one={id,revision:1};
 assert.equal((await (await call('read',one)).json()).draft.title,draft.title);
 assert.equal((await call('approve',one)).status,403);
 assert.equal(stageCount,0);
 const mapped=["skillfinch","unipathway","traindirekt"].includes(institution);
 if(mapped){
  const oldEvent=uuid(),oldCourse=uuid();
  const {rows:[{payload,fingerprint}]}=await db.query("select staff->'learner' payload,encode(sha256(convert_to((staff->'learner')::text,'UTF8')),'hex') fingerprint from course_studio.revisions where course=$1",[id]);
  await receive({id:oldEvent,course:oldCourse,revision:1,institution,content:payload},token);
  const central=[{tenant_id:tenant,institution,course:id,revision:1,fingerprint,acknowledged:false,event_id:null}];
  const inbox=[{event_id:oldEvent,institution,course:oldCourse,revision:1,fingerprint,state:"pending_local_review"}];
  const pending=stageMapping({central,inbox,org:institution,studioTenant:tenant});
  await db.exec(pending);await db.exec(pending);
  const attempt={id:uuid(),course:id,revision:1,institution,content:payload};
  await assert.rejects(receive(attempt,token),/another course/);
  await db.exec("set role authenticated");
  await assert.rejects(db.exec("update "+schema+".identity_review set approved_at=now()"));
  await db.exec("reset role");
  const assessor=uuid();
  const record=()=>db.query(`select ${schema}.record_mapping($1,$2,1,$3,$4,$5,$6)`,[oldEvent,id,fingerprint,tenant,assessor,uuid()]);
  await assert.rejects(record(),/reviewer required/);
  await db.query("insert into auth.users(id,raw_app_meta_data) values($1,$2)",[assessor,JSON.stringify({academic_delivery:{[institution]:{role:"reviewer",active:true,tenant}}})]);
  await db.query("insert into auth.mfa_factors values($1,'verified')",[assessor]);
  await record();
  await assert.rejects(record(),/already decided/);
  await assert.rejects(receive({...attempt,revision:2},token),/another course/);
  await assert.rejects(receive({...attempt,course:uuid()},token),/another course/);
 }
 actor=reviewer;
 assert.equal((await call('approve',one)).status,403);
 assert.equal((await (await call('review',one)).json()).status,'unmapped');
 const solver=uuid(),moderator=uuid();
 await db.exec(`insert into course_studio.members values ('${space}','${solver}','reviewer'),('${space}','${moderator}','reviewer')`);
 if(fa && process.env.EDU_PLAN_TEST==='1'){
  const read=name=>JSON.parse(readFileSync(process.env.EDU_TEST_FA_DIR+'/'+name+'.json','utf8'));
  const {install,provision}=await import('./academic-plan.mjs');
  const {faBank}=await import('../curriculum/programmes.mjs');
  const course=read(fa),checks=read('fa-checks');
  const bank=faBank(institution,{...course,checks});
  assert.equal(bank.length,80);
  assert(bank.every(q=>q.outcome && q.options[q.key]));
  const plan=provision({course,org:institution,tasks:read('FA-review-tasks'),baseline:read(fa+'-candidate'),guide:readFileSync(process.env.EDU_GUIDE),pack:readFileSync(process.env.EDU_TEST_FA_DIR+'/Materials.zip')});
  await db.exec("begin");
  await install(db,plan,{space,course:id,revision:1,solver,moderator,approver:reviewer,expires:new Date(Date.now()+86400000).toISOString()});
  actor=solver;
  const snapshot=await (await call('review',one)).json();
  assert.equal(snapshot.tasks.length,Object.keys(plan.tasks).length);
  assert(snapshot.tasks.every(t=>t.model===null));
  await db.exec("rollback");
  actor=reviewer;
 }
 const tasks=air?airReview(institution,air):Object.fromEntries([...draft.classes.map((_,i)=>'lesson'+i),'assessment','delivery','rights','access'].map((k,i)=>[k,{kind:i<draft.classes.length?'outcome':k,lesson:i+1,prompt:'Independently check '+k,model:'Private explanation '+k,reference:'Guide page '+i}]));
 const candidate=institution==='aviation'?await buildSet(draft):null
 const expectedHash=candidate?digest(candidate.bytes):'b'.repeat(64)
 const install=(subject,items)=>db.query(`insert into course_studio.academic_plan select space,course,revision,encode(sha256(convert_to(staff::text,'UTF8')),'hex'),repeat('a',64),$6,$2,$3,$4,now()+interval '1 day',$5 from course_studio.revisions where course=$1`,[id,subject,moderator,reviewer,JSON.stringify(items),expectedHash]);
 await assert.rejects(install(owner,tasks));
 const first=Object.keys(tasks)[0];
 await assert.rejects(install(solver,{...tasks,[first]:undefined}));
 await install(solver,tasks);
 actor=solver;
 assert.equal((await call('read',one)).status,403);
 const report=async()=>await (await call('review',one)).json();
 assert((await report()).tasks.every(t=>t.model===null));
 const step=(task,step,evidence='Independent check recorded')=>call('review_step',{...one,task,step,evidence,citation:'Guide page 8'});
 assert.equal((await step(first,'compare')).status,403);
 assert.equal((await step(first,'accept')).status,403);
 for(const k in tasks)assert.equal((await step(k,'blind')).status,200);
 assert.equal((await step(first,'blind','Different result')).status,409);
 assert((await report()).tasks.every(t=>t.model));
 for(const k in tasks)assert.equal((await step(k,'compare')).status,200);
 actor=moderator;
 for(const k in tasks)assert.equal((await step(k,'accept')).status,200);
 assert.equal((await call('approve',one)).status,403);
 actor=reviewer;
 assert.equal((await report()).remaining,0);
 assert.equal((await report()).interop,false);
 assert.equal((await call('approve',one)).status,403);
 if(candidate){
  const evidence={course:id,space,moderator,revision:1}
  const proof=Object.fromEntries(Object.entries(requirements).map(([profile,tests])=>[profile,{
   ...evidence,profile,tests:Object.fromEntries(tests.map(k=>[k,true])),target:'test',reference:'synthetic reference',
   artifact:profile==='lrs'?digest(JSON.stringify(candidate.report)):candidate.report.hashes[profile]
  }]))
  const plan={...evidence,proof,expires:new Date(Date.now()+86400000).toISOString(),draft,bank:lessonBank(draft),pack:candidate.bytes}
  await assert.rejects(register(db,{...plan,moderator:reviewer}))
  await register(db,plan)
 }else{
 const receipt=profile=>db.query(`insert into course_studio.interop_receipt values($1,$2,1,$3,$4,repeat('b',64),repeat('c',64),$5,now()+interval '1 day')`,[space,id,profile,randomBytes(32).toString('hex'),moderator])
 for(const p of ['scorm12','scorm2004','cmi5','xapi','qti'])await receipt(p)
 assert.equal((await call('approve',one)).status,403);
 await receipt('lrs')
 }
 assert.equal((await report()).interop,true);
 assert.equal((await (await call('approve',one)).json()).delivery,'pending');
 // A successful retry for a previous approval is not a receipt for a new one.
 assert.equal(await deliver(institution,space,rpc,{[institution]:{url:'https://'+institution+'.invalid',key:'test'}},remote,uuid()),'pending');
 await call('list');await call('list');
 assert.equal(stageCount,2);
 assert.equal((await db.query(`select * from ${schema}.drafts`)).rows.length,mapped?2:1);
 const run=uuid(),staff={reviewer:uuid()},registration=uuid();
 await db.query("insert into auth.users(id,raw_app_meta_data) values($1,$2)",[staff.reviewer,JSON.stringify({academic_delivery:{[institution]:{role:"reviewer",active:true,tenant}}})]);
 await db.query("insert into auth.mfa_factors values($1,'verified')",[staff.reviewer]);
 const [a,b]=queries({org:institution,tenant,studioTenant:tenant,runs:{[run]:{staff,registration,exchange:{course:id,revision:1}}}},run);
 const get=async sql=>Object.values((await db.query(sql)).rows[0])[0];
 const source=await get(a),dest=await get(b);
 const args={org:institution,tenant,studioTenant:tenant,runs:{[run]:{staff,registration,exchange:{course:id,revision:1}}}};
 if(mapped)assert.throws(()=>queries(args,run,true));
 else {
  const [,legacy]=queries(args,run,true);
  assert.equal((await get(legacy)).inbox,null);
  await db.exec(`drop table ${schema}.identity_review`);
  assert.deepEqual((await get(legacy)).inbox,dest.inbox);
  await db.exec(`alter table ${schema}.drafts disable trigger protect_course_identity`);
  assert.equal((await get(legacy)).inbox,null);
  await db.exec(`alter table ${schema}.drafts enable trigger protect_course_identity`);
  await db.exec(mappingSQL);
 }
 assert.equal(source.central[0].event_id,dest.inbox[0].event_id);
 assert.equal(source.central[0].fingerprint,dest.inbox[0].fingerprint);
 assert.equal(source.central[0].interop,true);
 assert.equal(source.central[0].academic,true);
 assert.equal((await call('live',one)).status,200);
 assert.equal((await step('edition','revoke')).status,200);
 assert.equal((await get(a)).central[0].academic,false);
 assert.equal((await call('approve',one)).status,403);
 assert.equal((await report()).status,'held');
 assert.equal((await call('live',one)).status,403);
 assert.equal(dest.grants[0].active,true);
 await db.query("delete from auth.mfa_factors where user_id=$1",[staff.reviewer]);
 assert.equal((await get(b)).grants,null);
 if(mapped){
  await db.exec(`update ${schema}.identity_review set withdrawn_at=now()`);
  assert.equal((await get(b)).inbox,null);
 }
 assert.equal((await db.query('select * from course_studio.receipts')).rows.length, institutions.indexOf(institution)+1);
 await db.exec(`drop function public.${receiveName}(jsonb);drop schema ${schema} cascade;`);
}
await db.close();
console.log('Passed',institutions.length,'isolated receiver cycles including lost ack and replay, classes:',classes);

