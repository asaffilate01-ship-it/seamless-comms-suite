import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

// Disposable embedded PostgreSQL only. Never reads deployment credentials.
// Rebuilds the hosted path through tracked entry 0020 (20 baseline sources, then
// tracked Drizzle entries 0001-0020 under the hosted default privileges) and
// rehearses the Haccora enablement and Fleetora control candidates on top.
// Synthetic tenants only; every exercise of a function is rolled back.
const root = new URL('../', import.meta.url);
const text = path => readFile(new URL(path, root), 'utf8');
const db = new PGlite();
await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO authenticated;
 CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb);
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 CREATE PUBLICATION supabase_realtime;`);
const baseline = ["20260723193650","20260723193737","20260816120438","20260816120554","20260816120613","20260816120622","20260915180000","20261001171000","20261001194500","20261001201500","20261001210000","20261002143000","20261002160000","20261004170000","20261008100000","20261008100500","20261008183000","20261008183500","20261023073521","20261218194500"];
const sources = await readdir(new URL('supabase/migrations/', root));
for (const version of baseline) {
  const match = sources.filter(name => name.startsWith(version + '_') && name.endsWith('.sql'));
  assert.equal(match.length, 1, version);
  if (version === '20260816120554') for (const id of ['18bafcd5-3e4c-4044-bb63-10325a0b7209','e66c0525-1787-4250-be26-79f849624521','890c71b1-cf6e-4b68-a56e-dd6050372481','97319fe5-82fd-44cd-b27d-6ae314ee368b'])
    await db.query('INSERT INTO auth.users(id,email) VALUES($1,$2)', [id, 'fixture@example.invalid']);
  await db.exec(await text('supabase/migrations/' + match[0]));
}
const tracked = (await readdir(new URL('drizzle/migrations/', root))).filter(n => /^\d{4}_.+\.sql$/.test(n) && !n.startsWith('0000_') && n < '0021').sort();
assert.equal(tracked.length, 20, 'the hosted path before these candidates is tracked entries 0001-0020');
// The hosted database hands every privilege on new public tables and functions to
// visitors and signed-in users by default. Entries 0015 onwards ran under that.
for (const name of tracked) {
  if (name.startsWith('0015_')) await db.exec(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
   ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;`);
  await db.exec('begin;' + await text('drizzle/migrations/' + name) + '\ncommit;');
}

const scalar = async (sql, params = []) => Object.values((await db.query(sql, params)).rows[0])[0];
const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const call = (sql, params = []) => () => scalar('select ' + sql, params);
const refused = async (attempt, pattern) => { await db.exec('savepoint s'); await assert.rejects(attempt(), pattern); await db.exec('rollback to s'); };

// Entry 0020 as applied: the reviewed file, and its recorded rollback restores the earlier access list.
assert.equal(await text('drizzle/migrations/0020_portfolio_privileges.sql'), await text('docs/factory/portfolio-privileges-candidate.sql'));
const inventoryAcl = () => scalar("select string_agg(relname||relacl::text,';' order by relname) from pg_class where oid in ('public.portfolio_assets'::regclass,'public.portfolio_migration_events'::regclass)");
for (const table of ['portfolio_assets', 'portfolio_migration_events']) for (const privilege of ['select', 'insert', 'update', 'delete', 'truncate'])
  assert.equal(await scalar("select has_table_privilege('anon','public.'||$1,$2)", [table, privilege]), false, 'visitors hold no ' + privilege + ' on ' + table);
assert.equal(await scalar("select has_table_privilege('authenticated','public.portfolio_assets','select,insert,update') and not has_table_privilege('authenticated','public.portfolio_assets','delete') and has_table_privilege('authenticated','public.portfolio_migration_events','select,insert') and not has_table_privilege('authenticated','public.portfolio_migration_events','update')"), true);
const narrowed = await inventoryAcl();
await db.exec('begin;' + await text('docs/factory/rollback/portfolio-privileges-0020.rollback.sql'));
assert.equal(await scalar("select has_table_privilege('anon','public.portfolio_assets','delete') and has_table_privilege('authenticated','public.portfolio_migration_events','delete')"), true, 'the 0020 rollback restores the earlier defaults');
await db.exec('rollback');
assert.equal(await inventoryAcl(), narrowed);

// Synthetic tenants only. A and B are unrelated tenants of one fixture organisation.
const uid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const [ownerA, ownerB, stranger, admin, landlordOwner] = [uid(11), uid(12), uid(13), uid(14), uid(15)];
for (const id of [ownerA, ownerB, stranger, admin, landlordOwner]) await db.query('INSERT INTO auth.users(id,email) VALUES($1,$2)', [id, id + '@example.invalid']);
const org = await scalar("INSERT INTO organisations(name,slug) VALUES('Forward fixture','forward-fixture') RETURNING id");
const tenant = slug => scalar("INSERT INTO tenants(name,slug,organisation_id) VALUES($1,$1,$2) RETURNING id", [slug, org]);
const A = await tenant('forward-a'), B = await tenant('forward-b');
await db.query("INSERT INTO tenant_members(tenant_id,user_id,role) VALUES($1,$2,'owner'),($3,$4,'owner')", [A, ownerA, B, ownerB]);
await db.query("INSERT INTO organisation_members(organisation_id,user_id,role) VALUES($1,$2,'owner')", [org, landlordOwner]);
await db.query('INSERT INTO platform_admins(user_id) VALUES($1)', [admin]);

// Act as a role inside the open transaction.
async function within(role, user, aal, fn) {
  await db.exec('set local role ' + role);
  await db.query("select set_config('request.jwt.claim.sub',$1,true)", [user ?? '']);
  await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ aal, role, sub: user })]);
  const result = await fn();
  await db.exec('reset role');
  return result;
}
// A whole exercise that leaves nothing behind.
async function discard(fn) { await db.exec('begin'); try { return await fn(); } finally { await db.exec('rollback'); } }
const operator = fn => within('authenticated', admin, 'aal2', fn);
const nonAdministrators = [['authenticated', ownerA, 'aal2'], ['authenticated', stranger, 'aal2'], ['authenticated', admin, 'aal1'], ['service_role', null, 'aal1']];

const existing = {};
existing.tables = (await rows(`select c.oid::regclass::text t from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where c.relkind in ('r','v') and n.nspname not like 'pg_%' and n.nspname<>'information_schema'`)).map(r => r.t);
existing.functions = (await rows(`select p.oid::regprocedure::text f from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','course_studio','practice_private','aegis_private','product_research_private','auth')`)).map(r => r.f);
const fingerprint = async () => ({
  policies: await scalar(`select md5(coalesce(string_agg(schemaname||'.'||tablename||'|'||policyname||'|'||cmd||'|'||roles::text||'|'||coalesce(qual,'')||'|'||coalesce(with_check,''),E'\\n' order by schemaname,tablename,policyname),''))
    from pg_policies where schemaname||'.'||tablename = any($1)`, [existing.tables]),
  tableGrants: await scalar(`select md5(coalesce(string_agg(c.oid::regclass::text||'|'||coalesce(c.relacl::text,'')||'|'||c.relrowsecurity,E'\\n' order by c.oid::regclass::text),''))
    from pg_class c where c.oid::regclass::text = any($1)`, [existing.tables]),
  functions: await scalar(`select md5(coalesce(string_agg(p.oid::regprocedure::text||'|'||coalesce(p.proacl::text,'')||'|'||md5(p.prosrc)||'|'||p.prosecdef,E'\\n' order by p.oid::regprocedure::text),''))
    from pg_proc p where p.oid::regprocedure::text = any($1)`, [existing.functions]),
  triggers: await scalar("select count(*)::int from pg_trigger where not tgisinternal"),
  catalogue: await scalar(`select md5((select coalesce(string_agg(to_jsonb(p)::text,E'\\n' order by product_key),'') from product_catalogue p)
    ||(select coalesce(string_agg(to_jsonb(s)::text,E'\\n' order by service_key),'') from service_catalogue s)
    ||(select coalesce(string_agg(to_jsonb(x)::text,E'\\n' order by product_key,service_key),'') from product_services x)
    ||(select coalesce(string_agg(to_jsonb(b)::text,E'\\n' order by blueprint_key),'') from tenant_blueprints b))`),
  rows: await scalar(`select json_build_array(
    (select count(*) from tenants),(select count(*) from organisations),(select count(*) from tenant_members),
    (select count(*) from messages),(select count(*) from conversations),(select count(*) from contacts),
    (select count(*) from tenant_products),(select count(*) from tenant_services),(select count(*) from product_connections),
    (select count(*) from provider_bindings),(select count(*) from provisioning_jobs),(select count(*) from platform_admins),
    (select count(*) from platform_events),(select count(*) from tenant_locations),(select count(*) from tenant_brands),
    (select count(*) from tenant_branding),(select count(*) from auth.users),
    (select count(*) from course_studio.spaces),(select count(*) from course_studio.members),(select count(*) from course_studio.delivery))::text`),
});
const before = await fingerprint();
const state = async () => JSON.stringify([await fingerprint(),
  await scalar("select count(*)::int from pg_class where relnamespace='public'::regnamespace"),
  await scalar("select count(*)::int from pg_proc where pronamespace='public'::regnamespace")]);
const pristine = await state();
async function rehearse(path, guard) {
  const sql = await text(path);
  assert.doesNotMatch(sql.replace(/--[^\n]*/g, ''), /^\s*(begin|commit|rollback)\s*;/im, path + ' must leave the transaction to the runner');
  assert.doesNotMatch(sql.replace(/--[^\n]*/g, ''), /CREATE\s+(OR\s+REPLACE\s+)?TRIGGER|cron\.schedule|net\.http_|CREATE\s+OR\s+REPLACE|\bDROP\s/i, path + ' creates no trigger or job and replaces or drops nothing');
  const start = await state();
  await db.exec('begin;' + sql + '\nrollback;');
  assert.equal(await state(), start, path + ' rollback leaves no trace');
  await db.exec('begin;' + sql + '\ncommit;');
  await assert.rejects(db.exec('begin;' + sql), guard); await db.exec('rollback');
  assert.deepEqual(await fingerprint(), before, path + ' preserves existing policies, grants, functions, triggers, catalogue and row counts');
}
async function closed(signature, serviceRole) {
  const [definer, path, acl] = Object.values((await rows("select prosecdef, proconfig::text, proacl::text from pg_proc where oid=('public.'||$1)::regprocedure", [signature]))[0]);
  assert.equal(definer, true); assert.equal(path, '{"search_path=\\"\\""}');
  assert.doesNotMatch(acl, /[{,]=X/, signature + ' is not open to everyone');
  assert.equal(await scalar("select has_function_privilege('anon','public.'||$1,'execute')", [signature]), false, 'visitors cannot run ' + signature);
  assert.equal(await scalar("select has_function_privilege('authenticated','public.'||$1,'execute')", [signature]), true);
  assert.equal(await scalar("select has_function_privilege('service_role','public.'||$1,'execute')", [signature]), serviceRole, signature);
}

// 1. Haccora enablement.
await rehearse('docs/factory/haccora-enablement-candidate.sql', /Check Haccora enablement hosted baseline/);
const haccora = { enable: 'public.platform_enable_haccora_for_dishbee($1,true)', retry: 'public.platform_retry_haccora_provisioning($1)', pilot: 'public.platform_enable_haccora_dishbee_pilot(true)' };
for (const signature of ['platform_enable_haccora_for_dishbee(uuid,boolean)', 'platform_retry_haccora_provisioning(uuid)', 'platform_enable_haccora_dishbee_pilot(boolean)']) await closed(signature, true);
const haccoraCalls = [call(haccora.enable, [A]), call(haccora.retry, [A]), call(haccora.pilot)];
await discard(async () => {
  await within('anon', null, 'aal1', async () => { for (const attempt of haccoraCalls) await refused(attempt, /permission denied/); });
  // Owners, strangers, an administrator without a verified second factor and the service role are all refused.
  for (const [role, user, aal] of nonAdministrators) await within(role, user, aal, async () => { for (const attempt of haccoraCalls) await refused(attempt, /Platform administrator required/); });
  await operator(async () => {
    await refused(call(haccora.enable, [uid(99)]), /Tenant not found/);
    await refused(call(haccora.retry, [uid(99)]), /Tenant not found/);
    await refused(call(haccora.enable, [A]), /Dishbee product required/);
    await refused(call(haccora.pilot), /Pilot tenant cafe1-luton is missing/);
    assert.equal(await scalar(`select ${haccora.retry}`, [A]), 0, 'nothing to retry re-queues nothing');
  });
  // As hosted today: no Haccora services in the catalogue, so enabling stops before anything is kept.
  assert.equal(await scalar("select count(*)::int from service_catalogue where service_key like 'haccora.%'"), 0);
  await db.query("insert into tenant_products(tenant_id,product_key,status) values($1,'dishbee','requested')", [A]);
  await operator(() => refused(call(haccora.enable, [A]), /Unknown service/));
  assert.equal(await scalar("select count(*)::int from tenant_products where product_key='haccora'"), 0);
  assert.equal(await scalar('select count(*)::int from provisioning_jobs'), 0);
  // With a synthetic catalogue the function only records requests; it never marks anything active.
  const keys = ['core','haccp','allergens','evidence','traceability','training','inspections','analytics','dishbee-sync','ai-copilot','document-ai','rag','graphrag','regulatory-intelligence'].map(k => 'haccora.' + k);
  await db.query(`insert into service_catalogue(service_key,name,description,family,owner_product_key,billable,provisioning_mode,status,implementation_status)
    select key,key,'fixture',s.family,s.owner_product_key,s.billable,s.provisioning_mode,'internal',s.implementation_status
    from (select * from service_catalogue order by service_key limit 1) s, unnest($1::text[]) key`, [keys]);
  await operator(async () => {
    const result = await scalar(`select ${haccora.enable}`, [A]);
    assert.equal(result.requestedServices.length, 14); assert.equal(result.mode, 'dishbee-addon');
  });
  assert.equal(await scalar("select status from tenant_products where tenant_id=$1 and product_key='haccora'", [A]), 'requested');
  assert.equal(await scalar("select count(*)::int from tenant_services where tenant_id=$1 and status<>'requested'", [A]), 0);
  assert.deepEqual(await rows("select status, count(*)::int n from provisioning_jobs where tenant_id=$1 group by 1", [A]), [{ status: 'queued', n: 15 }]);
  assert.equal(await scalar("select count(*)::int from tenant_products where tenant_id=$1", [B]) + await scalar("select count(*)::int from provisioning_jobs where tenant_id=$1", [B]), 0, 'the other tenant is untouched');
  await db.query("update provisioning_jobs set status='failed', idempotency_key=idempotency_key||':earlier' where tenant_id=$1", [A]);
  await operator(async () => assert.equal(await scalar(`select ${haccora.retry}`, [A]), 15));
  assert.deepEqual(await rows("select status, count(*)::int n from provisioning_jobs where tenant_id=$1 group by 1 order by 1", [A]), [{ status: 'cancelled', n: 15 }, { status: 'queued', n: 15 }]);
});
assert.deepEqual(await fingerprint(), before, 'the Haccora exercise leaves nothing behind');

// 2. Fleetora control.
await rehearse('docs/factory/fleetora-control-candidate.sql', /Check Fleetora control hosted baseline/);
const fleetoraTables = ['landlord_instances', 'landlord_instance_tenants', 'routing_shadow_evaluations', 'fleetora_cutover_approvals'];
for (const table of fleetoraTables) {
  assert.equal(await scalar("select relrowsecurity from pg_class where oid=('public.'||$1)::regclass", [table]), true);
  assert.equal(await scalar('select count(*)::int from ' + table), 0, table + ' starts empty');
  assert.equal(await scalar("select count(*)::int from pg_trigger where tgrelid=('public.'||$1)::regclass and not tgisinternal", [table]), 0, table + ' carries no trigger');
  assert.equal(await scalar("select count(*)::int from pg_policies where schemaname='public' and tablename=$1 and cmd<>'SELECT'", [table]), 0);
  assert.equal(await scalar("select has_table_privilege('authenticated','public.'||$1,'select')", [table]), true);
  for (const privilege of ['select', 'insert', 'update', 'delete', 'truncate']) assert.equal(await scalar("select has_table_privilege('anon','public.'||$1,$2)", [table, privilege]), false);
  for (const privilege of ['insert', 'update', 'delete', 'truncate']) assert.equal(await scalar("select has_table_privilege('authenticated','public.'||$1,$2)", [table, privilege]), false, 'no browser ' + privilege + ' on ' + table);
}
assert.equal(await scalar("select to_regprocedure('public.activate_fleetora_landlord_from_binding()')"), null, 'the activation trigger function is not restored');
assert.equal(await scalar("select count(*)::int from pg_constraint where confrelid='auth.users'::regclass and conrelid='public.fleetora_cutover_approvals'::regclass"), 0);
for (const [signature, serviceRole] of [['get_fleetora_migration_readiness(uuid,text)', true], ['get_fleetora_operator_state(uuid,text)', false],
  ['platform_create_landlord_instance(text,text,uuid,text,text,jsonb,jsonb)', true], ['platform_bind_fleetora_tenant(uuid,uuid,text,text,text,text,text,text)', true],
  ['platform_request_fleetora_cutover(uuid,text,text,text)', false], ['platform_review_fleetora_cutover(uuid,text,text)', false],
  ['platform_set_fleetora_migration_mode(uuid,text,text)', false], ['platform_set_fleetora_feature_authority(uuid,text,text[],boolean)', false]]) await closed(signature, serviceRole);

const P = 'fleetpulse-uae';
const fleetora = {
  readiness: t => call('public.get_fleetora_migration_readiness($1,$2)', [t, P]),
  state: t => call('public.get_fleetora_operator_state($1,$2)', [t, P]),
  create: call("public.platform_create_landlord_instance('fixture-landlord','fleetora',$1,'Fixture landlord','gb')", [org]),
  bind: instance => call("public.platform_bind_fleetora_tenant($1,$2,$3,'ext-1','https://example.invalid','Fixture','fixture')", [instance, A, P]),
  request: (t, mode, reason = 'Synthetic rehearsal request') => call('public.platform_request_fleetora_cutover($1,$2,$3,$4)', [t, P, mode, reason]),
  review: id => call("public.platform_review_fleetora_cutover($1,'approved','fixture')", [id]),
  mode: mode => call('public.platform_set_fleetora_migration_mode($1,$2,$3)', [A, P, mode]),
  authority: (product, list) => call('public.platform_set_fleetora_feature_authority($1,$2,$3,true)', [A, product, list]),
};
await discard(async () => {
  await within('anon', null, 'aal1', async () => {
    for (const attempt of [fleetora.readiness(A), fleetora.state(A), fleetora.create, fleetora.bind(uid(98)), fleetora.request(A, 'read'), fleetora.review(uid(98)), fleetora.mode('shadow'), fleetora.authority(P, [])])
      await refused(attempt, /permission denied/);
    for (const table of fleetoraTables) await refused(() => db.query('select count(*) from ' + table), /permission denied/);
  });
  for (const [role, user, aal] of nonAdministrators) await within(role, user, aal, async () => {
    // The service role holds no right at all on the review, mode and feature functions.
    const denial = role === 'service_role' ? /Platform administrator required|permission denied/ : /Platform administrator required/;
    for (const attempt of [fleetora.bind(uid(98)), fleetora.review(uid(98)), fleetora.mode('shadow'), fleetora.authority(P, [])]) await refused(attempt, denial);
    await refused(fleetora.create, /Landlord instance access denied/);
  });
  for (const user of [ownerB, stranger]) await within('authenticated', user, 'aal2', async () => {
    await refused(fleetora.readiness(A), /Tenant access denied/); await refused(fleetora.state(A), /Tenant access denied/);
    await refused(fleetora.request(A, 'read'), /Tenant administrator required/);
  });
  // As hosted today the Fleetora catalogue identity is not a landlord with an experience variant, so creation and binding stop.
  await operator(async () => { await refused(fleetora.create, /Landlord product required/); await refused(fleetora.bind(uid(98)), /Fleetora landlord instance required/); });
  await within('authenticated', landlordOwner, 'aal1', () => refused(fleetora.create, /Landlord product required/));
  assert.equal(await scalar('select count(*)::int from landlord_instances'), 0);

  // Synthetic landlord and binding, written as the database owner, to exercise isolation and the gates.
  const instance = await scalar("insert into landlord_instances(instance_key,product_key,owner_organisation_id,name,region_key) values('fixture-landlord','fleetora',$1,'Fixture landlord','gb') returning id", [org]);
  await db.query("insert into landlord_instance_tenants(landlord_instance_id,tenant_id,variant_product_key,status,migration_mode) values($1,$2,$3,'migrating','shadow')", [instance, A, P]);
  assert.equal(await scalar('select status from landlord_instances where id=$1', [instance]), 'draft', 'binding a tenant does not activate the landlord');
  await operator(() => refused(fleetora.bind(instance), /Fleetora experience variant required/));
  const approval = await within('authenticated', ownerA, 'aal1', async () => {
    assert.equal(await scalar('select count(*)::int from landlord_instance_tenants'), 1);
    assert.equal(await scalar('select count(*)::int from landlord_instances'), 0, 'a tenant owner outside the landlord organisation does not see it');
    const view = await fleetora.state(A)();
    assert.equal(view.binding.migration_mode, 'shadow'); assert.deepEqual(view.landlords, []); assert.deepEqual(view.approvals, []);
    assert.equal(view.readiness.landlordBound, true); assert.equal(view.readiness.ready, false);
    assert.equal(view.readiness.dispatchEvidenceAvailable, false); assert.equal(view.readiness.readCutoverEligible, false); assert.equal(view.readiness.writeCutoverEligible, false);
    await refused(() => db.query("insert into fleetora_cutover_approvals(tenant_id,product_key,target_mode,reason) values($1,$2,'read','Direct browser write attempt')", [A, P]), /permission denied/);
    await refused(() => db.exec("update landlord_instance_tenants set migration_mode='write'"), /permission denied/);
    await refused(fleetora.request(A, 'write'), /must follow shadow to read to write/);
    await refused(fleetora.request(A, 'read', 'short'), /Cutover reason is required/);
    await refused(fleetora.request(B, 'read'), /Tenant administrator required/);
    const id = await fleetora.request(A, 'read')();
    assert.equal(await scalar('select count(*)::int from fleetora_cutover_approvals'), 1);
    for (const attempt of [fleetora.review(id), fleetora.mode('read'), fleetora.authority(P, [])]) await refused(attempt, /Platform administrator required/);
    await refused(() => db.exec("update fleetora_cutover_approvals set status='approved'"), /permission denied/);
    return id;
  });
  assert.equal(await scalar("select status||'/'||requested_by::text from fleetora_cutover_approvals where id=$1", [approval]), 'requested/' + ownerA);
  await within('authenticated', ownerB, 'aal1', async () => {
    for (const table of ['landlord_instance_tenants', 'landlord_instances', 'fleetora_cutover_approvals', 'routing_shadow_evaluations'])
      assert.equal(await scalar('select count(*)::int from ' + table), 0, table + ' is invisible to another tenant');
  });
  await within('authenticated', landlordOwner, 'aal1', async () => assert.equal(await scalar('select count(*)::int from landlord_instances'), 1, 'the owning organisation reads its landlord'));
  await operator(async () => {
    await refused(call("public.platform_review_fleetora_cutover($1,'maybe')", [approval]), /Decision must be approved or rejected/);
    await fleetora.review(approval)();
    await refused(fleetora.review(approval), /Pending cutover request not found/);
    // An approval alone never moves a tenant: readiness evidence is missing, so the gate holds.
    await refused(fleetora.mode('read'), /Fleetora cutover readiness gate failed/);
    await refused(fleetora.mode('write'), /must advance from shadow to read to write/);
    await refused(fleetora.mode('live'), /Invalid migration mode/);
    await refused(fleetora.authority(P, ['everything']), /Unknown FleetPulse feature entitlement/);
    await refused(fleetora.authority('fleetora', []), /FleetPulse UAE product required/);
    await refused(fleetora.authority(P, ['audit']), /FleetPulse tenant product not found/);
  });
  assert.equal(await scalar("select status||'/'||reviewed_by::text from fleetora_cutover_approvals where id=$1", [approval]), 'approved/' + admin);
  // Once dispatch exceptions exist the report reads them; an open critical one is counted for this tenant and product only.
  await db.exec('create table public.dispatch_exceptions(tenant_id uuid,product_key text,severity text,status text)');
  await db.query("insert into dispatch_exceptions values($1,$2,'critical','open'),($3,$2,'critical','open'),($1,'other','critical','open')", [A, P, B]);
  await operator(async () => {
    const report = await fleetora.readiness(A)();
    assert.equal(report.dispatchEvidenceAvailable, true); assert.equal(report.blockingCriticalExceptions, 1);
    assert.equal(report.readApprovalGranted, true); assert.equal(report.readCutoverEligible, false);
    const off = await fleetora.mode('disabled')();
    assert.equal(off.migrationMode, 'disabled');
  });
  assert.equal(await scalar('select status from landlord_instance_tenants where tenant_id=$1', [A]), 'suspended');
  assert.equal(await scalar('select status from landlord_instances where id=$1', [instance]), 'draft');
  // The service role gets no shortcut: the underlying readiness check is unchanged and refuses it.
  await db.exec("set local role service_role; select set_config('request.jwt.claim.role','service_role',true); select set_config('request.jwt.claim.sub','',true)");
  await refused(fleetora.readiness(A), /Tenant access denied/);
  await db.exec('reset role');
});
assert.deepEqual(await fingerprint(), before, 'the Fleetora exercise leaves nothing behind');
for (const table of fleetoraTables) assert.equal(await scalar('select count(*)::int from ' + table), 0);
assert.equal(await scalar("select to_regclass('public.dispatch_exceptions')"), null);

// 3. The scoped rollback refuses while anything is in use, and otherwise restores the starting state exactly.
const undo = await text('docs/factory/rollback/hosted-forward-0021-0022.rollback.sql');
await db.query("insert into landlord_instances(instance_key,product_key,owner_organisation_id,name,region_key) values('fixture-landlord','fleetora',$1,'Fixture landlord','gb')", [org]);
await assert.rejects(db.exec('begin;' + undo), /rollback refused/); await db.exec('rollback');
await db.exec('delete from landlord_instances');
await db.exec('begin;' + undo + '\ncommit;');
assert.equal(await state(), pristine, 'the scoped rollback restores the exact starting state');

console.log('PASS Fleetora and Haccora forward rehearsal: entry 0020 holds and its rollback is exact; both candidates roll back without trace, refuse a second run and preserve existing rows, policies, grants, functions, triggers and catalogue; visitors are denied; administrator-only functions need a verified second factor; tenants are isolated; no browser table writes; nothing activates on its own; the scoped rollback restores the starting state');
await db.close();
