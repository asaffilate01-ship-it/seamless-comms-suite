import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

// Disposable embedded PostgreSQL only. Never reads deployment credentials.
const db = new PGlite();
const migrations = new URL('../supabase/migrations/', import.meta.url);
await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO authenticated;
 CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb);
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 CREATE PUBLICATION supabase_realtime;`);
// Hosted baseline as of 18 December. First two ledger entries use execution
// timestamps, so resolve by the source version recorded in the migration name.
const baseline = ["20260723193650","20260723193737","20260816120438","20260816120554","20260816120613","20260816120622","20260915180000","20261001171000","20261001194500","20261001201500","20261001210000","20261002143000","20261002160000","20261004170000","20261008100000","20261008100500","20261008183000","20261008183500","20261023073521","20261218194500"];
const repairs = ["20260926233000","20261002100000","20261011181000","20261011190000","20261218180000","20261218181500","20261218183000","20261218184000","20261218184100","20261218184200","20261218184300","20261218184400","20261218184500","20261218200500"];
const files = await readdir(migrations);
async function source(version) {
  const matches = files.filter(name => name.startsWith(version + '_') && name.endsWith('.sql'));
  assert.equal(matches.length, 1, version);
  return readFile(new URL(matches[0], migrations), 'utf8');
}
for (const version of baseline) {
  if (version === '20260816120554') {
    // Existing historical demo rows reference these auth IDs. Fixtures only.
    for (const id of ['18bafcd5-3e4c-4044-bb63-10325a0b7209','e66c0525-1787-4250-be26-79f849624521','890c71b1-cf6e-4b68-a56e-dd6050372481','97319fe5-82fd-44cd-b27d-6ae314ee368b']) {
      await db.query('INSERT INTO auth.users(id,email) VALUES($1,$2)',[id,'fixture@example.invalid']);
    }
  }
  await db.exec(await source(version));
}
const scalar = async (sql, params=[]) => Object.values((await db.query(sql,params)).rows[0])[0];
const counts = () => scalar('select json_build_array((select count(*) from conversations),(select count(*) from messages),(select count(*) from tenant_members))');
const before = await counts();
const activation = () => scalar(`select json_build_array(
 (select count(*) from tenant_products),(select count(*) from tenant_services),
 (select count(*) from product_connections),(select count(*) from provider_bindings),
 (select count(*) from product_catalogue where status <> 'internal'))`);
const initial = await activation();
const parts = [];
for (const version of repairs) {
  const original = await source(version);
  const body = original.replace(/^begin;\s*$/im, '').replace(/^commit;\s*$/im, '');
  assert.doesNotMatch(body, /^\s*(begin|commit|rollback);\s*$/im);
  parts.push('-- '+version+'\n'+body.trim());
}
const batch = await readFile(new URL('../drizzle/migrations/0001_connect_reception_crm_bi_upgrade.sql',import.meta.url),'utf8');
assert.ok(batch.trimEnd().endsWith(parts.join('\n\n')), 'Tracked upgrade differs from the verified source migrations');
await db.exec('begin;\n'+batch+'\nrollback;');
assert.equal(await scalar("select to_regclass('public.communication_events')"), null);
assert.deepEqual(await counts(), before);
await db.exec('begin;\n'+batch+'\ncommit;');
assert.deepEqual(await counts(), before);
assert.deepEqual(await activation(),initial);
await assert.rejects(db.exec(batch), /Unexpected Omniqora baseline/);
const upgrade = await readFile(new URL("../drizzle/migrations/0003_factory_operations.sql",import.meta.url),"utf8");
await db.exec("begin;"+upgrade+"\nrollback;");
assert.equal(await scalar("select to_regclass('public.ai_agent_runs')"),null);
await db.exec("begin;"+upgrade+"\ncommit;");
assert.deepEqual(await counts(),before);
assert.deepEqual(await activation(),initial);
const { CONNECT_PRODUCT_MANIFESTS } = await import('../src/modules/connect/product-manifests.ts');
const aliases = {mealdeck:'dishbee',unipathways:'unipathway',motoresq:'all-road-aid',epos:'dishbee'};
for (const routine of ['connect_receive','connect_reserve','connect_receipt','server_append_twilio_reception_message']) {
  assert.equal(await scalar(`select bool_and(has_function_privilege('service_role',oid,'execute')
    and not has_function_privilege('authenticated',oid,'execute')
    and not has_function_privilege('anon',oid,'execute')) from pg_proc
    where pronamespace='public'::regnamespace and proname=$1`,[routine]),true,routine);
}
const agent = crypto.randomUUID();
await db.query("insert into auth.users(id,email) values ($1,'staff@example.invalid')",[agent]);
const bindings = [];
for (const [i,product] of ['dishbee','eventplanr','unipathway'].entries()) {
  const tenant = i === 1 ? bindings[0].tenant : await scalar("insert into tenants(name,slug,organisation_id) values ($1,$1,(select id from organisations limit 1)) returning id",[product]);
  const channel = await scalar(`insert into whatsapp_channels(tenant_id,phone_number_id,access_token,verify_token,product_key,status)
    values($1,$2,'fixture','fixture',$3,'configured') returning id`,[tenant,String(80000+i),product]);
  for(let attempt=0; attempt<2; attempt++) {
    await db.query("select connect_receive($1,$2,$3,'4499999999','Test','text','Hello',now())",[channel,tenant,'wamid.fixture'+i]);
  }
  bindings.push({tenant,channel});
}
assert.equal((await counts())[1], before[1]+3);
const {tenant,channel} = bindings[0];
const thread = await scalar("select id from conversations where channel_id=$1",[channel]);
const reserve = (sender=channel) => scalar(
  "select connect_reserve($1,$2,$3,'4499999999',$4,null,$5,'reply',null,null)",
  [tenant,sender,thread,agent,crypto.randomUUID()]
);
await db.query("insert into tenant_members(tenant_id,user_id,role) values ($1,$2,'agent')",[tenant,agent]);
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[agent]);
async function visible(n) {
  await db.exec('set role authenticated');
  assert.equal(await scalar("select count(*)::int from messages"),n);
  assert.equal(await scalar("select count(*)::int from conversations"),n);
  if(n) assert.equal(await scalar("select channel_id from conversations"),channel);
  await db.exec('reset role');
}
await visible(0);
await db.query("insert into connect_staff_access(tenant_id,channel_id,user_id) values($1,$2,$3)",[tenant,channel,agent]);
await visible(1);
await db.exec('set role service_role');
await assert.rejects(reserve(bindings[1].channel), /no rows/);
const message = await reserve();
assert.equal(await scalar("select connect_receipt($1,$2,'wamid.out','delivered',$3)",[tenant,channel,message]),'delivered');
await db.exec('reset role');
await db.query("delete from connect_staff_access where user_id=$1",[agent]);
await visible(0);
await db.exec('set role service_role');
await assert.rejects(reserve(), /Sender access required/);
await db.exec('reset role');
const owner = crypto.randomUUID();
await db.query("insert into auth.users(id,email) values ($1,'admin@example.invalid')",[owner]);
await db.query("insert into tenant_members(tenant_id,user_id,role) values ($1,$2,'owner')",[tenant,owner]);
await db.query("insert into platform_admins(user_id) values ($1)",[owner]);
const summary = id => scalar('select factory_workspace_summary($1)',[id]);
const request = id => scalar("select factory_request_review($1,'dishbee')",[id]);
await db.exec('set role authenticated');
await assert.rejects(summary(tenant), /administrator required/);
await assert.rejects(request(tenant), /administrator required/);
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
assert.equal(await scalar('select is_platform_admin(auth.uid())'),false);
await db.exec(`select set_config('request.jwt.claims','{"aal":"aal2"}',false)`);
assert.equal(await scalar('select is_platform_admin(auth.uid())'),true);
assert.equal(await scalar('select is_platform_admin($1)',[agent]),false);
await assert.rejects(scalar('select platform_bootstrap_dishbee_pilot()'),/permission denied/);
assert.equal((await scalar('select platform_preview_dishbee_pilot()')).safeToActivate,false);
await assert.rejects(summary(bindings[2].tenant), /administrator required/);
await assert.rejects(request(bindings[2].tenant), /administrator required/);
const workspace=await summary(tenant);
assert.ok(workspace.products.some(p=>p.key==='dishbee' && p.assignment==='unassigned' && !p.verified));
assert.ok(!JSON.stringify(workspace).includes('fixture'));
const ticket=await request(tenant);
assert.equal(await request(tenant),ticket);
assert.equal((await summary(tenant)).products.find(p=>p.key==='dishbee').review,'new');
await db.exec('reset role');
assert.equal(await scalar('select count(*)::int from audit_log where entity_id=$1',[ticket]),1);
assert.deepEqual(await activation(),initial);
assert.equal(await scalar("select count(*)::int from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity"),0);
assert.equal(await scalar("select has_table_privilege('anon','communication_events','select')"),false);
assert.equal(await scalar("select has_table_privilege('authenticated','ai_agent_runs','insert')"),false);
const pilot = await readFile(new URL("../drizzle/migrations/0004_pilot_catalogue.sql",import.meta.url),'utf8');
await db.exec('begin;'+pilot+'\nrollback;');
assert.equal(await scalar("select to_regclass('public.product_workspace_types')"),null);
await db.exec('begin;'+pilot+'\ncommit;');
assert.deepEqual((await activation()).slice(0,4),initial.slice(0,4));
assert.equal(await scalar("select count(*)::int from product_workspace_types where product_key='kindelo'"),5);
assert.equal(await scalar("select status from tenant_blueprints where blueprint_key='kindelo-white-label-gb'"),'draft');
assert.equal(await scalar("select default_enabled from product_services where product_key='fastremit' and service_key='omniqora.regulatory-audit'"),false);
assert.equal(await scalar("select count(*)::int from tenant_blueprints where blueprint_key in ('formationgenie-practice-gb','formationgenie-business-gb','moneybridge-uk','lawquo-firm-uk','business360-advisory')"),5);
await db.query("insert into tenant_services(tenant_id,service_key,status,valid_from) values ($1,'omniqora.connect','active',now()+interval '1 day')",[tenant]);
const entitled=()=>scalar("select has_tenant_entitlement($1,'omniqora.connect')",[tenant]);
assert.equal(await entitled(),false);
await db.query("update tenant_services set status='trial',valid_from=now() where tenant_id=$1",[tenant]);
assert.equal(await entitled(),false);
await db.query("update tenant_services set valid_until=now()+interval '1 day' where tenant_id=$1",[tenant]);
assert.equal(await entitled(),true);
const qmCandidate=await readFile(new URL("../docs/factory/quantminster-connect-candidate.sql",import.meta.url),"utf8");
const beforeQm=await activation();
await db.exec("begin;"+qmCandidate+"\nrollback;");
assert.deepEqual(await activation(),beforeQm);
await db.exec("begin;"+qmCandidate+"\ncommit;");
assert.deepEqual((await activation()).slice(0,4),beforeQm.slice(0,4));
assert.equal(await scalar("select default_enabled or required from product_services where product_key='quantminster' and service_key='omniqora.connect'"),false);
const portfolio = await readFile(new URL("../docs/factory/portfolio-connect-candidate.sql",import.meta.url),"utf8");
const prePortfolio = await activation();
await db.exec("begin;"+portfolio+"\nrollback;");
assert.deepEqual(await activation(),prePortfolio);
await db.exec("begin;"+portfolio+"\n"+portfolio+"\ncommit;");
assert.deepEqual(await activation(),prePortfolio);
assert.equal(await scalar("select count(*)::int from product_services where product_key='bidlumo' and service_key='omniqora.connect' and not default_enabled and not required"),1);
for (const {product} of CONNECT_PRODUCT_MANIFESTS) {
  const key = aliases[product] ?? product;
  assert.equal(await scalar("select exists(select 1 from product_services where product_key=$1 and service_key='omniqora.connect')",[key]),true,key);
}
const enterprise = await readFile(new URL("../drizzle/migrations/0005_enterprise_review.sql",import.meta.url),"utf8");
const enterpriseSources = files.filter(name=>/^[0-9]{14}_(aegis|web_intelligence|finvessa)_.*\.sql$/.test(name)).sort();
assert.equal(enterpriseSources.length,12);
const sourceBodies = await Promise.all(enterpriseSources.map(async name => {
 const body = (await readFile(new URL(name,migrations),'utf8')).replace(/^(BEGIN|COMMIT);$/gm,'').trim();
 return '-- '+name+'\n'+body;
}));
assert.ok(enterprise.trimEnd().endsWith(sourceBodies.join('\n\n')), 'Enterprise upgrade differs from reviewed sources');
const beforeEnterprise=await activation();
await db.exec("begin;"+enterprise+"\nrollback;");
for (const name of ["treasury_review_cases","web_intel_sources","aegis_operations"]) {
 assert.equal(await scalar("select to_regclass($1)",["public."+name]),null);
}
await db.exec("begin;"+enterprise+"\ncommit;");
assert.deepEqual(await activation(),beforeEnterprise);
assert.equal(await scalar("select count(*)::int from pg_tables where schemaname='public' and tablename ~ '^(treasury_|web_intel_|aegis_)' and not rowsecurity"),0);
assert.equal(await scalar("select status from product_catalogue where product_key='aegis-command'"),"internal");
assert.equal(await scalar("select has_function_privilege('authenticated','public.claim_web_intel_job()','execute')"),false);
assert.equal(await scalar("select has_function_privilege('service_role','public.claim_web_intel_job()','execute')"),true);
assert.equal(await scalar("select count(*)::int from pg_tables where schemaname='public' and tablename ~ '^(treasury_|web_intel_|aegis_)'"),28);
await db.exec('set role authenticated');
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[agent]);
assert.equal(await scalar("select aegis_member_access($1,false)",[tenant]),false);
await assert.rejects(scalar("select claim_web_intel_job()"),/permission denied/);
const submit = id => scalar("select submit_treasury_review($1,current_date,'synthetic_demo','blocked','blocked',repeat('a',64),repeat('b',64),0,0,0,0,0)",[id]);
await assert.rejects(submit(tenant),/Active Finvessa tenant product required/);
await assert.rejects(submit(crypto.randomUUID()),/Tenant treasury submit permission required/);
await db.exec("reset role");
assert.equal(await scalar("select count(*)::int from treasury_review_cases"),0);
assert.equal(await scalar("select count(*)::int from web_intel_jobs"),0);
await assert.rejects(db.exec(enterprise),/Check enterprise baseline/);
const authority = await readFile(new URL("../drizzle/migrations/0006_connection_authority.sql",import.meta.url),"utf8");
await db.exec("begin;"+authority+"\nrollback;");
assert.equal(await scalar("select to_regclass('public.tenant_domain_verification_attempts')"),null);
await db.exec("begin;"+authority+"\ncommit;");
assert.deepEqual(await activation(),beforeEnterprise);
assert.equal(await scalar("select has_column_privilege('authenticated','product_connections','credential_hash','select')"),false);
assert.equal(await scalar("select has_column_privilege('authenticated','product_connections','credential_suffix','select')"),true);
const cid=await scalar("insert into product_connections(tenant_id,product_key,external_tenant_id) values ($1,'dishbee','test') returning id",[tenant]);
const rotate=()=>scalar("select platform_set_product_credential($1,repeat('a',64),'abcdef12',7)",[cid]);
await db.exec("set role authenticated");
await assert.rejects(rotate(),/administrator required/);
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
await db.exec(`select set_config('request.jwt.claims','{"aal":"aal1"}',false)`);
await assert.rejects(rotate(),/administrator required/);
await db.exec(`select set_config('request.jwt.claims','{"aal":"aal2"}',false)`);
await assert.rejects(rotate(),/assignment unavailable/);
await db.exec("reset role");
await db.query("insert into tenant_products(tenant_id,product_key,status,external_tenant_id) values ($1,'dishbee','active','test')",[tenant]);
await db.exec("set role authenticated");
assert.equal((await rotate()).connectionId,cid);
assert.equal(await scalar("select get_tenant_control_plane($1)->'connections'->0 ? 'credential_hash'",[tenant]),false);
const claim=(id,domain)=>scalar("select platform_upsert_domain($1,'dishbee',$2,true)",[id,domain]);
const first=await claim(tenant,'First.example.com');
assert.ok(first);
assert.ok(await claim(tenant,'second.example.com'));
assert.equal(await claim(tenant,'first.example.com'),first);
await assert.rejects(claim(bindings[2].tenant,'first.example.com'),/already claimed/);
const proof=await scalar("select verification_record_value from tenant_domains where id=$1",[first]);
const report=(dns,ssl,txt)=>scalar("select service_report_domain_verification($1,'first.example.com',$2,$3,jsonb_build_array($4::text),200,null)",[tenant,dns,ssl,txt]);
await assert.rejects(report(true,true,proof),/permission denied/);
await db.exec("reset role;set role service_role;select set_config('request.jwt.claims',json_build_object('role','service_role')::text,false)");
await assert.rejects(report(false,true,proof),/stale or incomplete/);
await assert.rejects(report(true,true,'old'),/stale or incomplete/);
assert.equal((await report(true,true,proof)).sslStatus,'active');
assert.equal((await report(false,false,'')).sslStatus,'pending');
await db.exec('reset role');
assert.equal(await scalar("select verified_at is null and ssl_activated_at is null from tenant_domains where id=$1",[first]),true);
const makeJob=(key)=>scalar("insert into provisioning_jobs(tenant_id,target_kind,target_key,status,idempotency_key,attempts) values ($1,'product',$2,'running',$3,1) returning id",[tenant,key,crypto.randomUUID()]);
const approvedJob=await makeJob('dishbee');
const blockedJob=await makeJob('kindelo');
const finish=id=>scalar('select server_complete_provisioning_job($1,true)',[id]);
await db.exec('set role authenticated');
await assert.rejects(finish(approvedJob),/permission denied/);
await db.exec('reset role;set role service_role');
assert.ok(await scalar('select count(*)::int from server_claim_provisioning_jobs(1)'));
assert.equal(await finish(approvedJob),true);
await assert.rejects(scalar("select server_block_provisioning_job($1,'late')",[approvedJob]),/Running job required/);
await assert.rejects(finish(approvedJob),/Running job required/);
assert.equal(await finish(blockedJob),false);
await db.exec('reset role');
assert.equal(await scalar("select status from provisioning_jobs where id=$1",[blockedJob]),'blocked');
assert.equal(await scalar("select attempts from provisioning_jobs where id=$1",[approvedJob]),1);
assert.equal(await scalar("select count(*)::int from tenant_products where product_key='kindelo'"),0);
await assert.rejects(db.exec(authority),/Check connection baseline/);
const sales=await readFile(new URL('../drizzle/migrations/0007_sales_review.sql',import.meta.url),'utf8');
const beforeSales=await activation();
await db.exec('begin;'+sales+'\nrollback;');
assert.equal(await scalar("select to_regclass('public.sales_sequence_actions')"),null);
await db.exec('begin;'+sales+'\ncommit;');
assert.deepEqual(await activation(),beforeSales);
assert.equal(await scalar("select count(*)::int from pg_tables where schemaname='public' and not rowsecurity"),0);
const personFor=id=>scalar("insert into crm_people(tenant_id,display_name) values ($1,'Sales rehearsal') returning id",[id]);
const buyer=await personFor(tenant);
const foreignBuyer=await personFor(bindings[2].tenant);
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
const draft=()=>scalar("select sales_v1_create_sequence($1,'Follow up',null,$2::jsonb)",[tenant,JSON.stringify([{kind:'task',title:'Prepare notes',delayMinutes:0}])]);
await db.exec('set role authenticated');
await assert.rejects(draft(),/entitlement/);
await db.exec('reset role');
const serviceGrant=key=>db.query("insert into tenant_services(tenant_id,service_key,status) values ($1,$2,'active')",[tenant,key]);
await serviceGrant('omniqora.sales-engagement');
await db.exec('set role authenticated');
await assert.rejects(draft(),/entitlement/);
await db.exec('reset role');
await serviceGrant('omniqora.crm');
await serviceGrant('omniqora.journeys');
await db.exec('set role authenticated');
const seq=await draft();
await scalar("select sales_v1_sequence_status($1,$2,'active')",[tenant,seq]);
const enrolBuyer=id=>scalar('select sales_v1_enrol($1,$2,$3,null)',[tenant,seq,id]);
await assert.rejects(enrolBuyer(foreignBuyer),/tenant/i);
await enrolBuyer(buyer);
const due=()=>scalar('select sales_v1_prepare_due($1,20)',[tenant]);
assert.equal((await due()).prepared,1);
assert.equal((await due()).prepared,0);
await scalar("select sales_v1_record_outcome($1,$2,'opt_out','test-optout','Rehearsal')",[tenant,buyer]);
assert.equal(await scalar('select status from sales_sequence_actions limit 1'),'cancelled');
await assert.rejects(enrolBuyer(buyer),/suppressed|opted|opt.out/i);
await db.exec('reset role');
await assert.rejects(db.exec(sales),/Check hosted sales baseline/);
const connectScope=await readFile(new URL('../drizzle/migrations/0008_connect_binding_scope.sql',import.meta.url),'utf8');
// Remove only the credential fixture before checking the no-existing-binding guard.
await assert.rejects(db.exec(connectScope),/Reconcile Connect bindings/);
await db.query('delete from product_connections where id=$1',[cid]);
const beforeScope=await activation();
await db.exec('begin;'+connectScope+'\nrollback;');
await db.exec('begin;'+connectScope+'\ncommit;');
assert.deepEqual(await activation(),beforeScope);
const authorised=(product,external,cap='communication_event',workspace=tenant)=>
 scalar('select connect_authorised($1,$2,$3,$4)',[workspace,product,external,cap]);
for(const product of ['mealdeck','unipathways','eventplanr','kindelo','motoresq','haccora','formationgenie','lawquo']){
 const key=aliases[product]??product;
 const external=crypto.randomUUID();
 await db.exec('begin');
 await db.query("insert into tenant_products(tenant_id,product_key,external_tenant_id,status) values($1,$2,$3,'active') on conflict(tenant_id,product_key) do update set external_tenant_id=excluded.external_tenant_id",[tenant,key,external]);
 const connection=await scalar(`insert into product_connections(tenant_id,product_key,external_tenant_id,status,last_verified_at,capabilities,metadata)
 values($1,$2,$3,'connected',now(),array['communication_event','connect.inbox'],jsonb_build_object('connectProduct',$4::text)) returning id`,[tenant,key,external,product]);
 assert.equal(await authorised(product,external),true,product);
 assert.equal(await authorised(product,external,'communication_event',bindings[2].tenant),false);
 assert.equal(await authorised(product,'wrong'),false);
 if(product!==key)assert.equal(await authorised(key,external),false);
 if(['lawquo','formationgenie','mealdeck'].includes(product))assert.equal(await authorised(product,external,'connect.inbox'),false);
 await db.query("update product_connections set credential_expires_at=now() where id=$1",[connection]);
 assert.equal(await authorised(product,external),false);
 await db.query("update product_connections set credential_expires_at=null where id=$1",[connection]);
 await db.query("update tenant_products set status='suspended' where tenant_id=$1 and product_key=$2",[tenant,key]);
 assert.equal(await authorised(product,external),false);
 await db.exec('rollback');
}
assert.deepEqual(await activation(),beforeScope);
const { verifyHostedPractice } = await import('./practice-hosted.test.mjs');
await verifyHostedPractice(db);
await db.close();
console.log('Hosted baseline rehearsal passed, including rollback, preservation, RPC permissions, duplicate inbound and sender isolation.');
