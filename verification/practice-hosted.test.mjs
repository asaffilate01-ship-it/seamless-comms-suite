import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Called only by the disposable hosted-baseline rehearsal after 0008.
export async function verifyHostedPractice(db) {
 const scalar=async (sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
 const migration=await readFile(new URL('../drizzle/migrations/0009_practice_delivery.sql',import.meta.url),'utf8');
 const counts=()=>scalar("select json_build_array((select count(*) from tenant_products),(select count(*) from tenant_services),(select count(*) from product_connections),(select count(*) from provider_bindings),(select count(*) from platform_events),(select count(*) from messages))");
 const before=await counts();
 await db.exec('begin;'+migration+'\nrollback;');
 assert.equal(await scalar("select to_regclass('public.practice_clients')"),null);
 assert.deepEqual(await counts(),before);
 await db.exec('begin;'+migration+'\ncommit;');
 assert.deepEqual(await counts(),before);
 await assert.rejects(db.exec(migration),/Check Practice hosted baseline/);
 assert.equal(await scalar("select count(*)::int from pg_tables where schemaname='public' and (tablename like 'practice_%' or tablename='customer_portal_users') and not rowsecurity"),0);
 assert.equal(await scalar("select count(*)::int from product_services where service_key in ('omniqora.practice','omniqora.practice-delivery') and (default_enabled or required)"),0);
 assert.equal(await scalar("select to_regprocedure('public.practice_generate_recurring_work(integer)')"),null);
 assert.equal(await scalar("select to_regprocedure('public.practice_enqueue_due_reminders(integer)')"),null);
 const rpc='public.run_scoped_practice_batch(uuid,text,uuid,integer)';
 for(const role of ['anon','authenticated']) {
  assert.equal(await scalar("select has_function_privilege($1,$2,'execute')",[role,rpc]),false);
  assert.equal(await scalar("select has_table_privilege($1,'public.practice_worker_receipts','select')",[role]),false);
 }
 assert.equal(await scalar("select has_function_privilege('service_role',$1,'execute')",[rpc]),true);
 const tenant=async()=>scalar("insert into tenants(name,slug,organisation_id) values ('Practice fixture',$1,(select id from organisations limit 1)) returning id",[crypto.randomUUID()]);
 const a=await tenant(),b=await tenant(),product='omniqora-accounts',other='taxcenda';
 const user=crypto.randomUUID(),outsider=crypto.randomUUID();
 for(const id of [user,outsider])await db.query("insert into auth.users(id,email) values($1,$2)",[id,id+'@example.invalid']);
 await db.query("insert into tenant_members(tenant_id,user_id,role) values($1,$2,'owner'),($3,$4,'owner')",[a,user,b,outsider]);
 const assign=async(t,p)=>db.query("insert into tenant_products(tenant_id,product_key,status) values($1,$2,'active')",[t,p]);
 await assign(a,product);await assign(a,other);await assign(a,'dishbee');await assign(b,product);
 const run=async(t,p,k,limit=10)=>scalar('select public.run_scoped_practice_batch($1,$2,$3,$4)',[t,p,k,limit]);
 async function asRole(role,id,fn) {
  await db.exec('begin;set local role '+role);
  try {
   await db.query("select set_config('request.jwt.claim.sub',$1,true)",[id??'']);
   await db.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({aal:'aal2',role})]);
   const value=await fn();await db.exec('commit');return value;
  } catch(e){await db.exec('rollback');throw e;}
 }
 const service=fn=>asRole('service_role',null,fn);
 const member=fn=>asRole('authenticated',user,fn);
 const foreign=fn=>asRole('authenticated',outsider,fn);
 const key=crypto.randomUUID();
 await assert.rejects(()=>member(()=>run(a,product,key)),/permission denied/);
 await assert.rejects(()=>service(()=>run(a,product,key)),/Active practice assignment required/);
 for(const t of [a,b])await db.query("insert into tenant_services(tenant_id,service_key,status,valid_from) values($1,'omniqora.practice-delivery','active',now())",[t]);
 const change=async(sql)=>db.query("update tenant_services set "+sql+" where tenant_id=$1 and service_key='omniqora.practice-delivery'",[a]);
 for(const setting of ["valid_from=now()+interval '1 day'","valid_from=now(),valid_until=now()-interval '1 second'","status='trial',valid_until=null"]) {
  await change(setting);
  await assert.rejects(()=>service(()=>run(a,product,key)),/Active practice assignment required/);
 }
 await change("status='trial',valid_from=now(),valid_until=now()+interval '1 day'");
 await assert.rejects(()=>service(()=>run(a,'dishbee',key)),/Active practice assignment required/);
 await db.query("update tenant_products set status='suspended' where tenant_id=$1 and product_key=$2",[a,product]);
 await assert.rejects(()=>service(()=>run(a,product,key)),/Active practice assignment required/);
 await db.query("update tenant_products set status='active' where tenant_id=$1 and product_key=$2",[a,product]);
 await db.query("update tenants set status='suspended' where id=$1",[a]);
 await assert.rejects(()=>service(()=>run(a,product,key)),/Active practice assignment required/);
 await db.query("update tenants set status='active' where id=$1",[a]);
 assert.equal(await scalar('select count(*)::int from practice_worker_receipts'),0);
 await assert.rejects(()=>service(()=>run(a,product,key,101)),/Invalid practice batch/);
 async function schedule(t,p,recurrence,start,label) {
  const client=await scalar("insert into practice_clients(tenant_id,product_key,client_ref,display_name) values($1,$2,$3,'Synthetic client') returning id",[t,p,label]);
  const template=await scalar("insert into practice_service_templates(tenant_id,product_key,template_key,name,currency,recurrence,phases) values($1,$2,$3,'Fixture','GBP',$4,'[{\"title\":\"Review\"}]') returning id",[t,p,label,recurrence]);
  const recurring=await scalar("insert into practice_recurring_work(tenant_id,product_key,client_id,template_id,recurrence,next_period_start,internal_due_offset_days,external_due_offset_days) values($1,$2,$3,$4,$5,$6,2,5) returning id",[t,p,client,template,recurrence,start]);
  return {client,template,recurring};
 }
 const monthly=await schedule(a,product,'monthly','2024-01-31','month');
 const quarter=await schedule(a,product,'quarterly','2024-04-01','quarter');
 const annual=await schedule(a,product,'annual','2024-02-29','annual');
 const crossTenant=await schedule(b,product,'monthly','2023-01-01','foreign');
 const crossProduct=await schedule(a,other,'monthly','2023-01-01','other');
 assert.equal(await foreign(()=>scalar('select count(*)::int from practice_clients where tenant_id=$1',[a])),0);
 assert.equal(await member(()=>scalar('select count(*)::int from practice_clients where tenant_id=$1',[b])),0);
 assert.equal(await member(()=>scalar('select count(*)::int from practice_clients where tenant_id=$1',[a])),4);
 await assert.rejects(()=>member(()=>db.query("insert into practice_recurring_work(tenant_id,product_key,client_id,template_id,recurrence,next_period_start) values($1,$2,$3,$4,'monthly','2024-01-01')",[a,product,crossTenant.client,monthly.template])),/foreign key/i);
 await assert.rejects(()=>member(()=>db.query("insert into practice_recurring_work(tenant_id,product_key,client_id,template_id,recurrence,next_period_start) values($1,$2,$3,$4,'monthly','2024-01-01')",[a,product,crossProduct.client,monthly.template])),/foreign key/i);
 await assert.rejects(()=>member(()=>scalar("select practice_create_managed_engagement($1,$2,$3,$4,'x','2024-01-01','2024-01-31')",[b,product,crossTenant.client,crossTenant.template])),/Practice write access denied/);
 await assert.rejects(()=>asRole('authenticated',null,()=>scalar("select practice_create_managed_engagement($1,$2,$3,$4,'x','2024-01-01','2024-01-31')",[a,product,monthly.client,monthly.template])),/Practice identity required/);
 const e=await member(()=>scalar("select practice_create_managed_engagement($1,$2,$3,$4,'manual','2024-01-01','2024-01-31')",[a,product,monthly.client,monthly.template]));
 const request=await scalar("insert into practice_document_requests(tenant_id,product_key,client_id,engagement_id,request_key,title,due_at) values($1,$2,$3,$4,'fixture','Private document title',now()-interval '1 day') returning id",[a,product,monthly.client,e]);
 const result=await service(()=>run(a,product,key,3));
 assert.deepEqual(result,{generated:3,reminders:1});
 assert.deepEqual(await service(()=>run(a,product,key,3)),result);
 await assert.rejects(()=>service(()=>run(a,product,key,2)),/Practice retry conflict/);
 const dates=async(id)=>scalar("select json_build_array(next_period_start::text,last_generated_period_key) from practice_recurring_work where id=$1",[id]);
 assert.deepEqual(await dates(monthly.recurring),['2024-02-29','2024-01-31:monthly']);
 assert.deepEqual(await dates(quarter.recurring),['2024-07-01','2024-04-01:quarterly']);
 assert.deepEqual(await dates(annual.recurring),['2025-02-28','2024-02-29:annual']);
 assert.deepEqual(await dates(crossTenant.recurring),['2023-01-01',null]);
 assert.deepEqual(await dates(crossProduct.recurring),['2023-01-01',null]);
 assert.equal(await scalar("select period_end::text from practice_engagements where template_id=$1 and period_key='2024-01-31:monthly'",[monthly.template]),'2024-02-28');
 assert.equal(await scalar("select (internal_due_at at time zone 'UTC')::date::text from practice_engagements where template_id=$1 and period_key='2024-01-31:monthly'",[monthly.template]),'2024-03-01');
 assert.equal(await scalar("select reminder_count from practice_document_requests where id=$1",[request]),1);
 assert.equal(await scalar("select count(*)::int from platform_events where subject_id=$1 and event_type='practice.request.reminder_due'",[request]),1);
 assert.equal(await scalar("select payload ? 'title' from platform_events where subject_id=$1",[request]),false);
 const broken=await schedule(a,product,'monthly','2020-02-01','broken');
 const rollback=await schedule(a,product,'monthly','2020-01-01','rollback');
 await db.query("update practice_service_templates set status='retired' where id=$1",[broken.template]);
 const failedKey=crypto.randomUUID();
 await assert.rejects(()=>service(()=>run(a,product,failedKey,2)),/Practice client\/template scope mismatch/);
 assert.deepEqual(await dates(rollback.recurring),['2020-01-01',null]);
 assert.equal(await scalar("select count(*)::int from practice_engagements where template_id=$1",[rollback.template]),0);
 assert.equal(await scalar("select count(*)::int from practice_worker_receipts where request_id=$1",[failedKey]),0);
 await db.query("update practice_recurring_work set status='paused' where id=$1",[broken.recurring]);
 assert.equal((await service(()=>run(a,product,failedKey,1))).generated,1);
 assert.equal(await scalar("select count(*)::int from practice_worker_receipts where request_id=$1",[failedKey]),1);
 await change("status='trial',valid_until=null");
 await assert.rejects(()=>service(()=>run(a,product,key,3)),/Active practice assignment required/);
 assert.equal(await member(()=>scalar('select count(*)::int from practice_clients where tenant_id=$1',[a])),0);
 console.log('Practice hosted migration: rollback, catalogue preservation, tenant/product scope, entitlement windows, period boundaries and atomic retry receipts verified.');
}
