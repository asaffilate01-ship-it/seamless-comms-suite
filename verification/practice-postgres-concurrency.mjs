// Disposable PostgreSQL only. No production URL or credentials accepted.
import assert from 'node:assert/strict';
import { readFile,readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import postgres from 'postgres';
if(process.env.PRACTICE_ISOLATED_POSTGRES!=='1')throw Error('Explicit disposable PostgreSQL opt-in required');
const cfg={host:'127.0.0.1',port:55432,database:'omniqora_practice_test',username:'postgres',password:'fixture-only',ssl:false,max:4,connect_timeout:5};
const pool=postgres(cfg);
const psql=sql=>execFileSync('psql',['-X','-h',cfg.host,'-p',String(cfg.port),'-U',cfg.username,'-d',cfg.database,'-v','ON_ERROR_STOP=1','-q'],{input:sql,env:{PATH:process.env.PATH,PGPASSWORD:cfg.password,PGCONNECT_TIMEOUT:'5'},stdio:['pipe','pipe','pipe']});
const scalar=async(sql,params=[])=>Object.values((await pool.unsafe(sql,params))[0])[0];
const read=path=>readFile(new URL(path,import.meta.url),'utf8');
let first,second;
try {
 assert.equal(await scalar("select current_database()"),cfg.database);
 assert.equal(await scalar("select to_regclass('public.tenants')"),null,'Requires empty disposable database');
 const baselineScript=await read('./connect-cloud-rehearsal.mjs');
 const match=baselineScript.match(/const baseline = (\[[^\n]+\]);/);
 assert(match,'Baseline version list must match hosted rehearsal');
 const baseline=JSON.parse(match[1]);
 const migrations=new URL('../supabase/migrations/',import.meta.url);
 const names=await readdir(migrations);
 psql("CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;CREATE SCHEMA auth;GRANT USAGE ON SCHEMA auth TO authenticated;CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb);CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid $$;CREATE PUBLICATION supabase_realtime;");
 for(const version of baseline) {
  if(version==='20260816120554')psql("INSERT INTO auth.users(id,email) VALUES ('18bafcd5-3e4c-4044-bb63-10325a0b7209','fixture@example.invalid'),('e66c0525-1787-4250-be26-79f849624521','fixture@example.invalid'),('890c71b1-cf6e-4b68-a56e-dd6050372481','fixture@example.invalid'),('97319fe5-82fd-44cd-b27d-6ae314ee368b','fixture@example.invalid');");
  const files=names.filter(n=>n.startsWith(version+'_')&&n.endsWith('.sql'));assert.equal(files.length,1,version);
  psql(await readFile(new URL(files[0],migrations),'utf8'));
 }
 const journal=JSON.parse(await read('../drizzle/migrations/meta/_journal.json'));
 // 0000 is included in the reconstructed hosted baseline. 0002 is a carrier.
 for(const item of journal.entries.filter(x=>x.idx>=1&&x.idx<=9)){
  const body=await read('../drizzle/migrations/'+item.tag+'.sql');
  psql('BEGIN;\n'+body+'\nCOMMIT;');
 }
 const t=await scalar("insert into tenants(name,slug,organisation_id) values('Concurrency fixture',$1,(select id from organisations limit 1)) returning id",[crypto.randomUUID()]);
 const product='omniqora-accounts';
 await pool.unsafe("insert into tenant_products(tenant_id,product_key,status) values($1,$2,'active')",[t,product]);
 await pool.unsafe("insert into tenant_services(tenant_id,service_key,status) values($1,'omniqora.practice-delivery','active')",[t]);
 async function schedule(label,start){
  const c=await scalar("insert into practice_clients(tenant_id,product_key,client_ref,display_name) values($1,$2,$3,'Fixture') returning id",[t,product,label]);
  const tpl=await scalar("insert into practice_service_templates(tenant_id,product_key,template_key,name,currency,recurrence) values($1,$2,$3,'Fixture','GBP','monthly') returning id",[t,product,label]);
  const row=await scalar("insert into practice_recurring_work(tenant_id,product_key,client_id,template_id,recurrence,next_period_start) values($1,$2,$3,$4,'monthly',$5) returning id",[t,product,c,tpl,start]);
  return {c,tpl,row};
 }
 const a=await schedule('first','2024-01-01');
 const e=await scalar("insert into practice_engagements(tenant_id,product_key,client_id,engagement_type,status) values($1,$2,$3,'manual','active') returning id",[t,product,a.c]);
 const req=await scalar("insert into practice_document_requests(tenant_id,product_key,client_id,engagement_id,request_key,title,due_at) values($1,$2,$3,$4,'r','Confidential title',now()-interval '1 day') returning id",[t,product,a.c,e]);
 first=await pool.reserve();second=await pool.reserve();
 const c1pid=(await first.unsafe('select pg_backend_pid() as pid'))[0].pid;
 const c2pid=(await second.unsafe('select pg_backend_pid() as pid'))[0].pid;
 const begin=async(c)=>{await c.unsafe('begin');await c.unsafe('set local role service_role');await c.unsafe("set local statement_timeout='15s'");};
 const run=async(c,k,limit=1)=>(await c.unsafe('select public.run_scoped_practice_batch($1,$2,$3,$4) as result',[t,product,k,limit]))[0].result;
 async function waitBlocked(){
  for(let i=0;i<100;i++){
   if(await scalar('select $1::int=any(pg_blocking_pids($2::int))',[c1pid,c2pid]))return;
   await delay(50);
  }
  throw Error('Second transaction never proved it was blocked by first receipt');
 }
 const key=crypto.randomUUID();
 await begin(first);await begin(second);
 const expected=await run(first,key);
 assert.deepEqual(expected,{generated:1,reminders:1});
 const retry=run(second,key);retry.catch(()=>{});
 await waitBlocked();
 await first.unsafe('commit');
 assert.deepEqual(await retry,expected);await second.unsafe('commit');
 assert.equal(await scalar('select count(*)::int from practice_worker_receipts where request_id=$1',[key]),1);
 assert.equal(await scalar('select count(*)::int from practice_engagements where template_id=$1',[a.tpl]),1);
 assert.equal(await scalar('select reminder_count from practice_document_requests where id=$1',[req]),1);
 assert.equal(await scalar("select count(*)::int from platform_events where subject_id=$1 and event_type='practice.request.reminder_due'",[req]),1);

 // Two distinct request IDs claim different due rows while the first holds locks.
 const b=await schedule('second','2024-03-01');
 const x=crypto.randomUUID(),y=crypto.randomUUID();
 await begin(first);await begin(second);
 assert.deepEqual(await run(first,x),{generated:1,reminders:0});
 assert.deepEqual(await run(second,y),{generated:1,reminders:0});
 await second.unsafe('commit');await first.unsafe('commit');
 assert.equal(await scalar('select next_period_start::text from practice_recurring_work where id=$1',[a.row]),'2024-03-01');
 assert.equal(await scalar('select next_period_start::text from practice_recurring_work where id=$1',[b.row]),'2024-04-01');

 // A competing retry must take over if the initial transaction rolls back.
 const z=crypto.randomUUID();
 await begin(first);await begin(second);
 const lost=await run(first,z);assert.equal(lost.generated,1);
 const takeover=run(second,z);takeover.catch(()=>{});
 await waitBlocked();await first.unsafe('rollback');
 assert.deepEqual(await takeover,lost);await second.unsafe('commit');
 assert.equal(await scalar('select count(*)::int from practice_worker_receipts where request_id=$1',[z]),1);
 assert.equal(await scalar("select count(*)::int from practice_engagements where tenant_id=$1 and period_key is not null",[t]),4);
 console.log('Real PostgreSQL concurrency: blocking same-key retry, distinct-key SKIP LOCKED, rolled-back owner takeover and exact receipt/engagement counts passed.');

 // Verify real PostgreSQL request-row locking serialises simultaneous complete
 // batch commits. The competing attempt recovers the same manifest receipt.
 for(const item of journal.entries.filter(x=>x.idx===11||x.idx===12))psql('BEGIN;\n'+await read('../drizzle/migrations/'+item.tag+'.sql')+'\nCOMMIT;');
 const portalUser=crypto.randomUUID();
 await pool.unsafe("insert into auth.users(id,email) values($1,'batch@example.invalid')",[portalUser]);
 await pool.unsafe("insert into customer_portal_users(tenant_id,product_key,user_id,status) values($1,$2,$3,'active')",[t,product,portalUser]);
 await pool.unsafe("insert into practice_client_portal_access(tenant_id,product_key,client_id,user_id,portal_role) values($1,$2,$3,$4,'client_contributor')",[t,product,a.c,portalUser]);
 const batchId=crypto.randomUUID(),manifest=[{document_id:crypto.randomUUID(),name:'Fixture.pdf',mime_type:'application/pdf',size_bytes:50,checksum:'a'.repeat(64)},{document_id:crypto.randomUUID(),name:'Fixture.csv',mime_type:'text/csv',size_bytes:25,checksum:'b'.repeat(64)}];
 const batch=async(c)=>(await c.unsafe('select public.practice_commit_portal_batch($1,$2,$3,$4::text::jsonb,$5) as result',[req,portalUser,batchId,JSON.stringify(manifest),'Fixture only']))[0].result;
 await begin(first);await begin(second);
 const committed=await batch(first);assert.equal(committed.status,'committed');
 const competing=batch(second);competing.catch(()=>{});
 await waitBlocked();await first.unsafe('commit');
 const recovered=await competing;assert.equal(recovered.status,'existing');assert.deepEqual(recovered.documentIds,committed.documentIds);await second.unsafe('commit');
 assert.equal(await scalar("select count(*)::int from practice_request_documents where request_id=$1",[req]),2);
 assert.equal(await scalar("select count(*)::int from practice_document_upload_receipts where batch_id=$1",[batchId]),1);
 assert.equal(await scalar("select count(*)::int from practice_work_audit where entity_id=$1 and operation='request.submit'",[req]),1);
 console.log('Real PostgreSQL concurrent multi-document commit: one receipt, one audit, exact two attachments and no replay side effects passed.');
}finally{
 for(const c of [first,second])if(c){try{await c.unsafe('rollback')}catch{}c.release()}
 await pool.end({timeout:5});
}
