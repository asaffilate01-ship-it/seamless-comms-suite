import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

const db = new PGlite();
const sql = async (query,...args) => (await db.query(query,args)).rows[0];
const t=crypto.randomUUID(), u=crypto.randomUUID(), v=crypto.randomUUID();
let a,b,c;
const channel=(scope,number)=>sql(`insert into whatsapp_channels(tenant_id,phone_number_id,access_token,verify_token,product_key,external_tenant_id,scope_id,is_primary,status,ai_enabled)
 values($1,$2,'fixture','fixture','dishbee','operator',$3,true,'configured',true) returning id`,t,number,scope).then(x=>x.id);
const inbound=(sender,id,text="Hello",seconds=0)=>sql(`select connect_receive($1,$2,$3,'4499999999','Test','text',$4,now()-$5*interval '1 second')`,sender,t,id,text,seconds);
const thread=async sender=>(await sql("select id from conversations where channel_id=$1",sender)).id;
const reserve=(sender,conversation,attempt=crypto.randomUUID(),actor=u)=>sql(`select connect_reserve($1,$2,$3,'4499999999',$4,null,$5,'reply',null,null) id`,t,sender,conversation,actor,attempt);
const receipt=(ch,id,state,mid=null)=>sql("select connect_receipt($1,$2,$3,$4,$5) state",t,ch,id,state,mid);
before(async()=>{
 await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
 create function auth.uid() returns uuid language sql as $$select '${u}'::uuid$$;
 create publication supabase_realtime;`);
 for(const file of ["20260723193650_a7907578-856f-4bd7-8cb6-17196911ab87","20260926233000_omniqora_connect_multichannel","20261218180000_connect_delivery_integrity"]){
   await db.exec(await readFile(new URL("../../supabase/migrations/"+file+".sql",import.meta.url),"utf8"));
 }
 await sql("insert into tenants(id,name,slug) values($1,'Test','test')",t);
 await sql("insert into auth.users(id) values($1),($2)",u,v);
 await sql("insert into tenant_members(tenant_id,user_id,role) values($1,$2,'agent'),($1,$3,'viewer')",t,u,v);
 a=await channel("A","111"); b=await channel("B","222"); c=await channel("C","333");
});
after(()=>db.close());
test("replacing a primary preserves other branches and rolls back on failed insert",async()=>{
 const old=a;
 a=await channel("A","444");
 await assert.rejects(channel("A","222"));
 assert.equal((await sql("select count(*)::int n from whatsapp_channels where is_primary")).n,3);
 assert.equal((await sql("select is_primary from whatsapp_channels where id=$1",old)).is_primary,false);
 await assert.rejects(sql("update whatsapp_channels set scope_id='foreign' where id=$1",a));
});
test("replay stores one message and one work item per sender",async()=>{
 await inbound(a,"m1"); await inbound(a,"m1"); await inbound(b,"m2");
 assert.equal((await sql("select count(*)::int n from messages")).n,2);
 assert.equal((await sql("select count(*)::int n from communication_events")).n,2);
 assert.notEqual(await thread(a),await thread(b));
});
test("outbox failure rolls back message and permits a clean retry",async()=>{
 await assert.rejects(inbound(b,"m1"));
 assert.equal((await sql("select count(*)::int n from messages")).n,2);
});
test("no cross-channel, viewer, expired window or deleted number sends",async()=>{
 const id=await thread(a);
 await assert.rejects(reserve(b,id));
 await assert.rejects(reserve(a,id,crypto.randomUUID(),v));
 await inbound(c,"m3","Old",86401);
 const orphan=await thread(c);
 await assert.rejects(reserve(c,orphan));
 await sql("delete from whatsapp_channels where id=$1",c);
 await assert.rejects(reserve(a,orphan));
});
test("attempt is unique and provider acceptance is distinct from delivery",async()=>{
 const id=await thread(a), attempt=crypto.randomUUID();
 const m=await reserve(a,id,attempt);
 await assert.rejects(reserve(a,id,attempt));
 await receipt(a,"p1","accepted",m.id);
 await receipt(b,"p1","read");
 assert.equal((await sql("select status from messages where id=$1",m.id)).status,"accepted");
 await receipt(a,"p1","read");
 assert.equal((await receipt(a,"p1","sent")).state,"read");
});
test("receipt preceding provider response survives reconciliation",async()=>{
 const m=await reserve(b,await thread(b));
 await receipt(b,"p2","delivered");
 assert.equal((await receipt(b,"p2","accepted",m.id)).state,"delivered");
});
test("STOP cannot be undone by a stale START or affect a second branch",async()=>{
 await inbound(a,"stop","STOP"); await inbound(a,"start","START",300);
 await assert.rejects(reserve(a,await thread(a)));
 await reserve(b,await thread(b));
});
test("claim fences handoff and release restores inbound queue",async()=>{
 const id=await thread(b);
 await sql("select connect_claim($1,$2,false)",id,t);
 await assert.rejects(sql("select connect_claim($1,$2,false)",id,t));
 await inbound(b,"during");
 await sql("select connect_claim($1,$2,true)",id,t);
 await inbound(b,"after");
 assert.equal((await sql("select count(*)::int n from communication_events where source_event_id in ('during','after')")).n,1);
});
test("privacy mode redacts free text and emits only permitted commands",async()=>{
 const ch=(await sql(`insert into whatsapp_channels(tenant_id,phone_number_id,access_token,verify_token,product_key,external_tenant_id,ai_enabled)
 values($1,'999','fixture','fixture','nafsi','uk',true) returning id`,t)).id;
 await inbound(ch,"private","Personal journal");
 await inbound(ch,"help","HELP");
 assert.equal((await sql("select body from messages where wa_message_id='private'")).body,"[redacted-unsupported-message]");
 assert.equal((await sql("select count(*)::int n from communication_events where source_event_id='private'")).n,0);
 const row=await sql("select recipient,message from communication_events where source_event_id='help'");
 assert.deepEqual(Object.keys(row.recipient),["contactRef"]);
 assert.deepEqual(row.message,{kind:"command",command:"HELP"});
});
test("service-only procedures and message fields are unavailable to a signed-in client",async()=>{
 for(const name of ["connect_receive","connect_receipt","connect_reserve"]){
   assert.equal((await sql("select has_function_privilege('authenticated',oid,'EXECUTE') ok from pg_proc where proname=$1",name)).ok,false);
 }
 assert.equal((await sql("select has_table_privilege('authenticated','messages','insert') ok")).ok,false);
});
test("source delivery waits for receipt and requires template evidence",async()=>{
 const id=await thread(b);
 const evt=(await sql(`insert into communication_events(tenant_id,product_key,external_tenant_id,scope_id,source_event_id,event_type,direction)
 values($1,'dishbee','operator','B','test-order','order.ready','source_to_connect') returning id`,t)).id;
 const send=()=>sql("select connect_reserve($1,$2,$3,'4499999999',null,$4,$4,'ready','order_ready','en_GB') id",t,b,id,evt);
 await assert.rejects(send());
 await sql(`insert into connect_template_grants select channel_id,contact_id,'order_ready','en_GB','order.ready','test',now()+interval '1 hour' from conversations where id=$1`,id);
 const mid=(await send()).id;
 await receipt(b,"order","accepted",mid);
 const status=async()=>(await sql("select status from communication_events where id=$1",evt)).status;
 assert.equal(await status(),"processing");
 await receipt(b,"order","delivered");
 assert.equal(await status(),"delivered");
});
test("scoped consumers cannot acknowledge another consumer's lease or read opted-out contacts",async()=>{
 await db.exec(`alter table communication_events add column available_at timestamptz default now(), add column claimed_at timestamptz;
 create table tenant_services(tenant_id uuid,service_key text,status text,valid_from timestamptz,valid_until timestamptz,config jsonb);
 create table tenant_products(tenant_id uuid,product_key text,status text);
 create table product_connections(tenant_id uuid,product_key text,external_tenant_id text,capabilities text[],status text,last_verified_at timestamptz,metadata jsonb default '{}');
 insert into tenant_services values('${t}','omniqora.connect','active',now(),null,'{"dailySendLimit":1}');
 insert into tenant_products values('${t}','dishbee','active');
 insert into product_connections values('${t}','dishbee','operator',array['connect.inbox','communication_event'],'connected',now());
 create table reception_sessions(product_key text,location_id uuid,channel text,status text,started_at timestamptz,tenant_id uuid,provider text);`);
 await db.exec(await readFile(new URL("../../supabase/migrations/20261218181500_connect_source_leases.sql",import.meta.url),"utf8"));
 const consume=async(scope="B",actor="client",action="claim",item={},external="operator")=>
   (await sql("select connect_consume($1,'dishbee',$2,$3,$4,$5,$6,$7) item",t,external,scope,actor,action,item.id??null,item.lease??null)).item;
 assert.equal(await consume("A"),null);
 await assert.rejects(consume("B","client","claim",{},"other"));
 const item=await consume();
 assert.equal(item.body,"Hello");
 assert.equal(item.recipient,undefined);
 await assert.rejects(consume("B","other","ack",item));
 await assert.rejects(consume("A","client","ack",item));
 await sql("update connect_claims set expires_at=now()-interval '1 second' where event_id=$1",item.id);
 const again=await consume();
 assert.equal(again.id,item.id);
 assert.notEqual(again.lease,item.lease);
 await assert.rejects(consume("B","client","ack",item));
 assert.equal((await consume("B","client","ack",again)).status,"delivered");
 await assert.rejects(consume("B","client","ack",again));
 const next=await consume();
 assert.equal((await consume("B","client","retry",next)).status,"queued");
 assert.equal(await consume(),null);
});
test("activity is admin-only and contains no customer payload",async()=>{
 await assert.rejects(sql("select * from connect_usage($1)",t));
 await sql("update tenant_members set role='admin' where tenant_id=$1 and user_id=$2",t,u);
 const item=await sql("select * from connect_usage($1)",t);
 assert.deepEqual(Object.keys(item),["product","scope","source","activity","state","units","oldest"]);
});
test("Factory denies suspension, expired or unbounded trial, future grant and disconnected workspace",async()=>{
 const ok=async()=>(await sql("select connect_authorised($1,'dishbee','operator','communication_event') allowed",t)).allowed;
 assert.equal(await ok(),true);
 for(const clause of ["status='suspended'","status='trial'","valid_until=now()-interval '1 day'","status='active',valid_until=null,valid_from=now()+interval '1 day'"]){
   await sql("update tenant_services set "+clause);
   assert.equal(await ok(),false);
 }
 await sql("update tenant_services set valid_from=now()");
 await sql("update product_connections set status='disabled'");
 assert.equal(await ok(),false);
 await sql("update product_connections set status='connected'");
 assert.equal(await ok(),true);
});
test("product sends reserve a daily allowance atomically",async()=>{
 const id=await thread(b);
 const attempt=async key=>{
   const evt=(await sql(`insert into communication_events(tenant_id,product_key,external_tenant_id,scope_id,source_event_id,event_type,direction)
    values($1,'dishbee','operator','B',$2,'order.ready','source_to_connect') returning id`,t,key)).id;
   return sql("select connect_reserve($1,$2,$3,'4499999999',null,$4,$4,'reply',null,null)",t,b,id,evt);
 };
 await attempt("daily-1");
 await assert.rejects(attempt("daily-2"),/Daily allowance exhausted/);
 assert.equal((await sql("select attempts from connect_daily_usage")).attempts,1);
});

test("EPOS needs explicit mapping on the matching Dishbee connection",async()=>{
 const allowed=async()=>(await sql("select connect_authorised($1,'epos','operator','communication_event') ok",t)).ok;
 assert.equal(await allowed(),false);
 await sql(`update product_connections set metadata='{"connectProduct":"epos"}'`);
 assert.equal(await allowed(),true);
});
test("RLS isolates two numbers sharing one contact, including role change, send and takeover",async()=>{
 await db.exec("grant usage on schema auth to authenticated; alter table reception_sessions enable row level security;");
 await db.exec(await readFile(new URL("../../supabase/migrations/20261218183000_connect_staff_scope.sql",import.meta.url),"utf8"));
 const id=await thread(b);
 await sql("select connect_set_access($1,$2,$3,true)",t,b,u);
 await sql("update tenant_members set role='agent' where tenant_id=$1 and user_id=$2",t,u);
 await db.exec("set role authenticated");
 assert.equal((await sql("select count(*)::int n from conversations")).n,1);
 assert.equal((await sql("select count(*)::int n from messages where connect_sender=$1",a)).n,0);
 assert.equal((await sql("select count(*)::int n from communication_events")).n,0);
 await assert.rejects(sql("select connect_set_access($1,$2,$3,true)",t,a,u));
 await sql("select connect_claim($1,$2,false)",id,t);
 await db.exec("reset role");
 await reserve(b,id);
 await sql("delete from connect_staff_access");
 await assert.rejects(reserve(b,id),/Sender access required/);
 await db.exec("set role authenticated");
 assert.equal((await sql("select count(*)::int n from messages")).n,0);
 assert.equal((await sql("select count(*)::int n from contacts")).n,0);
 await db.exec("reset role");
});
