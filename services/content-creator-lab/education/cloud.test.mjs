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
$$;`+file('002_delivery.sql')+(process.env.STUDIO_BASELINE==='8'?'':file('003_lessonahead.sql'))+file('004_ilmvero.sql'));
assert.equal((await db.query('select count(*)::int as n from course_studio.spaces')).rows[0].n,0);
const rpc=async(name,args)=>{
 const values=Object.values(args);
 return (await db.query('select public.'+name+'('+values.map((_,i)=>'$'+(i+1)).join(',')+') as result',values.map(x=>typeof x==='object'?JSON.stringify(x):x))).rows[0].result;
};
const owner=uuid(),reviewer=uuid(),tenant=uuid();
await db.exec(`insert into tenants values('${tenant}','itech-education','active');insert into tenant_products values('${tenant}','omniqora','active');`);
await assert.rejects(db.query(
 "insert into course_studio.spaces(tenant_id,institution,product_key) values($1,'unknown','omniqora')",
 [tenant]), error => error.code==='23514' && error.constraint==='spaces_institution_check');
let classes=0;
for(const institution of institutions){
 const schema=institution==='aviation'?'oq_aviation_inbox':'oq_inbox';
 const receiveName=institution==='aviation'?'oq_aviation_stage_v1':'oq_stage_v1';
 const fa=process.env.EDU_TEST_FA_DIR && ({skillfinch:'SkillFinch',unipathway:'UniPathway'})[institution];
 const draft=fa?privateFA(institution,JSON.parse(readFileSync(process.env.EDU_TEST_FA_DIR+'/'+fa+'.json','utf8'))):process.env.HYBRID_TEST==='1' && institution==='skillfinch'?pack('accounts',institution):
 process.env.HYBRID_TEST==='1' && institution==='unipathway'?annual(institution):catalog[institution],space=uuid(),connector=uuid(),id=uuid(),token=randomBytes(32).toString('hex');
 classes+=draft.classes.length;
 await db.exec(`insert into course_studio.spaces values ('${space}','${tenant}','${institution}','omniqora',true);
 insert into course_studio.members values ('${space}','${owner}','author'),('${space}','${reviewer}','reviewer'),('${space}','${connector}','connector');
 insert into course_studio.delivery values('${space}','${connector}','${token}',true);`+
 file('receiver.sql.template').replaceAll('SCHOOL',institution).replaceAll('oq_stage_v1',receiveName).replaceAll('oq_inbox',schema)+
 `insert into ${schema}.binding values('${institution}',encode(sha256(convert_to('${token}','UTF8')),'hex'),true);`);
 const protection=file("005_inbox_identity.sql.template").replaceAll("SCHOOL",institution).replaceAll("oq_inbox",schema);
 await db.exec(protection);await db.exec(protection);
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
   if(fa)assert.ok(event.content.classes.length===32&&event.content.classes.every(x=>x.slides.length===8));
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
 actor=reviewer;
 assert.equal((await (await call('approve',one)).json()).delivery,'pending');
 // A successful retry for a previous approval is not a receipt for a new one.
 assert.equal(await deliver(institution,space,rpc,{[institution]:{url:'https://'+institution+'.invalid',key:'test'}},remote,uuid()),'pending');
 await call('list');await call('list');
 assert.equal(stageCount,2);
 assert.equal((await db.query(`select * from ${schema}.drafts`)).rows.length,1);
 assert.equal((await db.query('select * from course_studio.receipts')).rows.length, institutions.indexOf(institution)+1);
 await db.exec(`drop function public.${receiveName}(jsonb);drop schema ${schema} cascade;`);
}
await db.close();
console.log('Passed',institutions.length,'isolated receiver cycles including lost ack and replay, classes:',classes);
