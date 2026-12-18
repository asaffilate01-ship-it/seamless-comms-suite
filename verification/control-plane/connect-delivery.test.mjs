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
