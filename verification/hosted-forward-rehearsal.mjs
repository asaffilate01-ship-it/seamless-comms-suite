import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

// Disposable embedded PostgreSQL only. Never reads deployment credentials.
// Rebuilds the hosted path as it stood before entries 0015-0019 (20 baseline
// sources, then tracked Drizzle entries 0001-0014) and rehearses the prepared forward candidates on top.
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
const tracked = (await readdir(new URL('drizzle/migrations/', root))).filter(n => /^\d{4}_.+\.sql$/.test(n) && !n.startsWith('0000_') && n < '0015').sort();
assert.equal(tracked.length, 14, 'the hosted path before this upgrade is tracked entries 0001-0014');
for (const name of tracked) await db.exec('begin;' + await text('drizzle/migrations/' + name) + '\ncommit;');

const scalar = async (sql, params = []) => Object.values((await db.query(sql, params)).rows[0])[0];
const rows = async (sql, params = []) => (await db.query(sql, params)).rows;

// Synthetic tenants only. A = Dishbee fixture, B = unrelated tenant.
const uid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const [ownerA, ownerB, stranger, admin] = [uid(11), uid(12), uid(13), uid(14)];
for (const id of [ownerA, ownerB, stranger, admin]) await db.query('INSERT INTO auth.users(id,email) VALUES($1,$2)', [id, id + '@example.invalid']);
const org = await scalar("INSERT INTO organisations(name,slug) VALUES('Forward fixture','forward-fixture') RETURNING id");
const tenant = slug => scalar("INSERT INTO tenants(name,slug,organisation_id) VALUES($1,$1,$2) RETURNING id", [slug, org]);
const A = await tenant('forward-a'), B = await tenant('forward-b');
await db.query("INSERT INTO tenant_members(tenant_id,user_id,role) VALUES($1,$2,'owner'),($3,$4,'owner')", [A, ownerA, B, ownerB]);
await db.query('INSERT INTO platform_admins(user_id) VALUES($1)', [admin]);

async function as(role, user, aal, fn) {
  await db.exec('begin;set local role ' + role);
  try {
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [user ?? '']);
    await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ aal, role, sub: user })]);
    return await fn();
  } finally { await db.exec('rollback'); }
}
const member = (user, fn) => as('authenticated', user, 'aal1', fn);
const operator = fn => as('authenticated', admin, 'aal2', fn);

// Everything that existed before the candidates must be identical afterwards.
const existing = { tables: null, functions: null };
const fingerprint = async () => ({
  policies: await scalar(`select md5(coalesce(string_agg(schemaname||'.'||tablename||'|'||policyname||'|'||cmd||'|'||roles::text||'|'||coalesce(qual,'')||'|'||coalesce(with_check,''),E'\\n' order by schemaname,tablename,policyname),''))
    from pg_policies where schemaname||'.'||tablename = any($1)`, [existing.tables]),
  tableGrants: await scalar(`select md5(coalesce(string_agg(c.oid::regclass::text||'|'||coalesce(c.relacl::text,'')||'|'||c.relrowsecurity,E'\\n' order by c.oid::regclass::text),''))
    from pg_class c where c.oid::regclass::text = any($1)`, [existing.tables]),
  functions: await scalar(`select md5(coalesce(string_agg(p.oid::regprocedure::text||'|'||coalesce(p.proacl::text,'')||'|'||md5(p.prosrc)||'|'||p.prosecdef,E'\\n' order by p.oid::regprocedure::text),''))
    from pg_proc p where p.oid::regprocedure::text = any($1)`, [existing.functions]),
  rows: await scalar(`select json_build_array(
    (select count(*) from tenants),(select count(*) from organisations),(select count(*) from tenant_members),
    (select count(*) from messages),(select count(*) from conversations),(select count(*) from contacts),
    (select count(*) from tenant_products),(select count(*) from tenant_services),(select count(*) from product_connections),
    (select count(*) from provider_bindings),(select count(*) from provisioning_jobs),(select count(*) from platform_admins),
    (select count(*) from platform_events),(select count(*) from tenant_locations),(select count(*) from auth.users),
    (select count(*) from course_studio.spaces),(select count(*) from course_studio.members),(select count(*) from course_studio.delivery))::text`),
});
existing.tables = (await rows(`select c.oid::regclass::text t from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where c.relkind in ('r','v') and n.nspname not like 'pg_%' and n.nspname<>'information_schema'`)).map(r => r.t);
existing.functions = (await rows(`select p.oid::regprocedure::text f from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','course_studio','practice_private','aegis_private','product_research_private','auth')`)).map(r => r.f);
const catalogue = () => scalar(`select md5(coalesce((select string_agg(to_jsonb(p)::text,E'\\n' order by product_key) from product_catalogue p),'')
  ||(select coalesce(string_agg(to_jsonb(s)::text,E'\\n' order by service_key),'') from service_catalogue s)
  ||(select coalesce(string_agg(to_jsonb(x)::text,E'\\n' order by product_key,service_key),'') from product_services x)
  ||(select coalesce(string_agg(to_jsonb(x)::text,E'\\n' order by service_key,depends_on_service_key),'') from service_dependencies x)
  ||(select coalesce(string_agg(to_jsonb(b)::text,E'\\n' order by blueprint_key),'') from tenant_blueprints b)
  ||(select coalesce(string_agg(to_jsonb(x)::text,E'\\n' order by blueprint_key,product_key),'') from blueprint_products x)
  ||(select coalesce(string_agg(to_jsonb(x)::text,E'\\n' order by blueprint_key,service_key),'') from blueprint_services x))`);
const before = await fingerprint();
const state = async () => JSON.stringify([await fingerprint(), await catalogue(),
  await scalar("select count(*)::int from pg_class where relnamespace='public'::regnamespace"),
  await scalar("select count(*)::int from pg_proc where pronamespace='public'::regnamespace")]);

// The hosted database hands every privilege on new public tables and functions to
// visitors and signed-in users by default. Reproduce that so the checks below are honest.
await db.exec(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
 ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;`);
const pristine = await state();
// Every candidate first runs and rolls back without leaving a trace.
async function rehearse(path) {
  const sql = await text(path);
  assert.doesNotMatch(sql.replace(/--[^\n]*/g, ''), /^\s*(begin|commit|rollback)\s*;/im, path + ' must leave the transaction to the runner');
  const start = await state();
  await db.exec('begin;' + sql + '\nrollback;');
  assert.equal(await state(), start, path + ' rollback leaves no trace');
  await db.exec('begin;' + sql + '\ncommit;');
  return sql;
}
const priorProducts = await rows('select to_jsonb(p) row from product_catalogue p order by product_key');
const priorLinks = await rows('select to_jsonb(x) row from product_services x order by product_key,service_key');
const unchanged = async label => {
  for (const { row } of priorProducts) assert.deepEqual((await rows('select to_jsonb(p) row from product_catalogue p where product_key=$1', [row.product_key]))[0].row, row, label + ' preserves product ' + row.product_key);
  for (const { row } of priorLinks) assert.deepEqual((await rows('select to_jsonb(x) row from product_services x where product_key=$1 and service_key=$2', [row.product_key, row.service_key]))[0].row, row, label + ' preserves a product service link');
  assert.deepEqual(await fingerprint(), before, label + ' preserves existing policies, grants, functions and row counts');
};

// 1. Portfolio inventory.
const inventory = await rehearse('docs/factory/portfolio-inventory-candidate.sql');
await assert.rejects(db.exec('begin;' + inventory), /already exists/); await db.exec('rollback');
assert.equal(await scalar("select has_table_privilege('anon','public.portfolio_assets','delete')"), true, 'hosted defaults leave the inventory tables too open');
await rehearse('docs/factory/portfolio-privileges-candidate.sql');
assert.equal(await scalar("select has_table_privilege('authenticated','public.portfolio_assets','select,insert,update') and has_table_privilege('authenticated','public.portfolio_migration_events','select,insert') and not has_table_privilege('authenticated','public.portfolio_migration_events','update')"), true);
for (const table of ['portfolio_assets', 'portfolio_migration_events']) {
  assert.equal(await scalar("select relrowsecurity from pg_class where oid=('public.'||$1)::regclass", [table]), true);
  for (const privilege of ['select', 'insert', 'update', 'delete'])
    assert.equal(await scalar("select has_table_privilege('anon','public.'||$1,$2)", [table, privilege]), false, 'visitors hold no ' + privilege + ' on ' + table);
  assert.equal(await scalar("select has_table_privilege('authenticated','public.'||$1,'delete')", [table]), false);
}
const asset = (t, row) => db.query("insert into portfolio_assets(tenant_id,source_row,name,proposed_role,architecture_role) values($1,$2,'Fixture','tenant','tenant') returning id", [t, row]);
const foreignAsset = (await asset(B, 1)).rows[0].id;
await member(ownerA, async () => {
  const own = (await asset(A, 1)).rows[0].id;
  assert.equal(await scalar('select count(*)::int from portfolio_assets'), 1, 'an owner reads only their own tenant');
  const event = (t, a, actor) => db.query("insert into portfolio_migration_events(tenant_id,asset_id,actor_user_id,event_type) values($1,$2,$3,'fixture')", [t, a, actor]);
  await event(A, own, ownerA);
  for (const [attempt, pattern] of [[() => asset(B, 2), /row-level security/], [() => event(A, foreignAsset, ownerA), /foreign key/],
    [() => event(A, own, ownerB), /row-level security/], [() => db.exec('delete from portfolio_assets'), /permission denied/]]) {
    await db.exec('savepoint s'); await assert.rejects(attempt(), pattern); await db.exec('rollback to s');
  }
});
await member(stranger, async () => {
  assert.equal(await scalar('select count(*)::int from portfolio_assets'), 0, 'a signed-in user with no tenant reads nothing');
  await assert.rejects(asset(A, 9), /row-level security/);
});
assert.equal(await scalar('select count(*)::int from portfolio_assets'), 1, 'only the committed fixture remains');
await db.exec('delete from portfolio_assets');
await unchanged('Portfolio inventory');

// 2. Inactive Connect coverage.
const connect = await rehearse('docs/factory/portfolio-connect-candidate.sql');
const keys = [...connect.matchAll(/^\s*\('([a-z0-9-]+)','/gm)].map(m => m[1]);
assert.equal(keys.length, 62);
const priorKeys = new Set(priorProducts.map(r => r.row.product_key));
const added = keys.filter(k => !priorKeys.has(k));
assert.equal(await scalar("select count(*)::int from product_catalogue where product_key=any($1) and (status<>'internal' or deployment_mode<>'external' or metadata->>'receipt_only'<>'true')", [added]), 0, 'added products stay internal and receipt-only');
assert.equal(await scalar("select count(*)::int from product_services where service_key='omniqora.connect' and product_key=any($1) and not default_enabled and not required", [keys]), 62);
await rehearse('docs/factory/portfolio-connect-candidate.sql'); // safe to repeat: nothing changes
assert.equal(await scalar("select count(*)::int from product_catalogue where product_key=any($1)", [keys]), 62);
const quantminster = await rehearse('docs/factory/quantminster-connect-candidate.sql');
await assert.rejects(db.exec('begin;' + quantminster), /duplicate key/); await db.exec('rollback');
assert.equal(await scalar("select status||'/'||(select default_enabled::text||required::text from product_services where product_key='quantminster' and service_key='omniqora.connect') from product_catalogue where product_key='quantminster'"), 'internal/falsefalse');
await unchanged('Connect coverage');

// 3. Dishbee family catalogue.
const audit = await text('verification/control-plane/dishbee-hosted-catalogue-audit.sql');
const gapsBefore = (await rows(audit))[0];
assert.ok(gapsBefore.product_gaps.length && gapsBefore.service_gaps.length && gapsBefore.blueprint_gaps.length);
const family = await rehearse('docs/factory/dishbee-family-candidate.sql');
await assert.rejects(db.exec('begin;' + family), /Dishbee family identity already present/); await db.exec('rollback');
const gaps = (await rows(audit))[0];
assert.deepEqual(gaps.service_gaps, []); assert.deepEqual(gaps.blueprint_gaps, []); assert.deepEqual(gaps.entitlement_gaps, []);
// The pre-existing dishbee-plus identity is preserved, so the audit still reports it.
assert.deepEqual(gaps.product_gaps, gapsBefore.product_gaps.filter(g => g.reason !== 'missing'));
assert.equal(gaps.assigned_tenant_products, gapsBefore.assigned_tenant_products); assert.equal(Number(gaps.dishbee_connections), 0);
assert.equal(gaps.production_accepted, false);
assert.equal(await scalar("select to_regclass('public.product_offer_catalogue')"), null, 'no offers or prices are created');
await unchanged('Dishbee family');

// 4. Location mapping and read-only readiness reports.
const readiness = await rehearse('docs/factory/location-readiness-candidate.sql');
await assert.rejects(db.exec('begin;' + readiness), /Check location and readiness hosted baseline/); await db.exec('rollback');
const restored = ['platform_upsert_product_location_link(uuid,uuid,text,jsonb)', 'get_product_location_links(uuid)',
  'platform_haccora_readiness(uuid)', 'platform_haccora_pilot_readiness()', 'platform_dishbee_family_readiness(uuid)'];
for (const fn of restored) {
  assert.equal(await scalar("select has_function_privilege('anon','public.'||$1,'execute')", [fn]), false, 'visitors cannot run ' + fn);
  assert.equal(await scalar("select prosecdef and proconfig::text like '%search_path=%' from pg_proc where oid=('public.'||$1)::regprocedure", [fn]), true);
}
for (const role of ['anon', 'authenticated', 'service_role'])
  assert.equal(await scalar("select has_function_privilege($1,'public.haccora_counts_evidence_valid(jsonb)','execute')", [role]), false);
for (const table of ['product_location_links', 'dishbee_factory_binding_attempts', 'integration_provider_catalogue']) {
  assert.equal(await scalar("select relrowsecurity from pg_class where oid=('public.'||$1)::regclass", [table]), true);
  assert.equal(await scalar("select count(*)::int from "+table), 0, table + ' starts empty');
  for (const privilege of ['select', 'insert', 'update', 'delete'])
    assert.equal(await scalar("select has_table_privilege('anon','public.'||$1,$2)", [table, privilege]), false);
  for (const privilege of ['insert', 'update', 'delete'])
    assert.equal(await scalar("select has_table_privilege('authenticated','public.'||$1,$2)", [table, privilege]), false);
}
for (const table of ['dishbee_factory_binding_attempts', 'integration_provider_catalogue'])
  assert.equal(await scalar("select has_table_privilege('authenticated','public.'||$1,'select')", [table]), false);

// Synthetic connection and locations, written as the database owner.
const locationA = await scalar("insert into tenant_locations(tenant_id,name,code) values($1,'Fixture A','fixture-a') returning id", [A]);
const locationB = await scalar("insert into tenant_locations(tenant_id,name,code) values($1,'Fixture B','fixture-b') returning id", [B]);
const connectionA = await scalar("insert into product_connections(tenant_id,product_key,external_tenant_id,base_url,status) values($1,'dishbee','11111111-1111-4111-8111-111111111111','https://example.invalid','configured') returning id", [A]);
const link = (location, external = 'ext-1') => scalar('select public.platform_upsert_product_location_link($1,$2,$3)', [connectionA, location, external]);

await as('anon', null, 'aal1', async () => {
  for (const call of [() => link(locationA), () => scalar('select public.get_product_location_links($1)', [A]),
    () => scalar('select public.platform_dishbee_family_readiness($1)', [A]), () => scalar('select public.platform_haccora_readiness($1)', [A]),
    () => scalar('select public.platform_haccora_pilot_readiness()')]) {
    await db.exec('savepoint s'); await assert.rejects(call(), /permission denied/); await db.exec('rollback to s');
  }
});
// Owners, strangers and an administrator without a verified second factor cannot write a mapping.
for (const [user, aal] of [[ownerA, 'aal2'], [stranger, 'aal2'], [admin, 'aal1']])
  await as('authenticated', user, aal, () => assert.rejects(link(locationA), /Platform administrator required/));
await operator(async () => {
  await db.exec('savepoint s'); await assert.rejects(link(locationB), /Tenant location not found/); await db.exec('rollback to s');
  await db.exec('savepoint s'); await assert.rejects(link(locationA, '  '), /External product location id required/); await db.exec('rollback to s');
});
// Commit one mapping as the operator to exercise isolation, then remove every fixture.
await db.exec('begin;set local role authenticated');
await db.query("select set_config('request.jwt.claim.sub',$1,true)", [admin]);
await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ aal: 'aal2', role: 'authenticated', sub: admin })]);
const linkId = await link(locationA);
await db.exec('commit');
assert.equal(await scalar("select status from product_location_links where id=$1", [linkId]), 'configured', 'an operator mapping is never marked verified');
assert.equal(await scalar("select count(*)::int from provisioning_jobs where tenant_id=$1 and action='verify' and status='queued'", [A]), 1, 'the mapping only queues a verification request');

await member(ownerA, async () => {
  assert.equal(await scalar('select count(*)::int from product_location_links'), 1);
  assert.equal((await scalar('select public.get_product_location_links($1)', [A])).length, 1);
  assert.deepEqual(await scalar('select public.get_product_location_links($1)', [B]), [], 'another tenant returns nothing');
  const report = await scalar('select public.platform_dishbee_family_readiness($1)', [A]);
  assert.equal(report.factoryReady, false); assert.equal(report.productionAccepted, false);
  assert.ok(report.blockers.includes('dishbee_family_not_requested'));
  assert.deepEqual(report.externalProviders, []);
  const haccora = await scalar('select public.platform_haccora_readiness($1)', [A]);
  assert.equal(haccora.ready, false); assert.equal(haccora.controlPlaneReady, false); assert.equal(haccora.productStatus, 'not_requested');
  for (const call of [() => scalar('select public.platform_dishbee_family_readiness($1)', [B]), () => scalar('select public.platform_haccora_readiness($1)', [B])]) {
    await db.exec('savepoint s'); await assert.rejects(call(), /Tenant access denied/); await db.exec('rollback to s');
  }
  await db.exec('savepoint s'); await assert.rejects(scalar('select public.platform_haccora_pilot_readiness()'), /Platform administrator required/); await db.exec('rollback to s');
  await db.exec('savepoint s'); await assert.rejects(db.exec("update product_location_links set status='verified'"), /permission denied/); await db.exec('rollback to s');
});
for (const user of [ownerB, stranger]) await member(user, async () => {
  assert.equal(await scalar('select count(*)::int from product_location_links'), 0, 'mappings are invisible outside the tenant');
  assert.deepEqual(await scalar('select public.get_product_location_links($1)', [A]), []);
  await assert.rejects(scalar('select public.platform_dishbee_family_readiness($1)', [A]), /Tenant access denied/);
});
await operator(async () => {
  const pilot = await scalar('select public.platform_haccora_pilot_readiness()');
  assert.equal(pilot.allReady, false);
  assert.deepEqual(pilot.tenants.map(t => [t.tenantSlug, t.missing, t.ready]), ['cafe1-luton', 'cafe1-st-albans', 'mealdeck'].map(s => [s, true, false]), 'the report creates no pilot tenant');
  // A requested family with an unverified mapping and no binding receipt stays blocked.
  await db.exec('reset role');
  await db.query("insert into tenant_products(tenant_id,product_key,status) values($1,'dishbee','requested')", [A]);
  await db.exec('set local role authenticated');
  const report = await scalar('select public.platform_dishbee_family_readiness($1)', [A]);
  assert.equal(report.factoryReady, false);
  for (const blocker of ['dishbee_workspace_not_connected', 'dishbee_location_mapping_incomplete', 'dishbee_binding_receipt_required', 'provisioning_jobs_pending'])
    assert.ok(report.blockers.includes(blocker), blocker);
});
assert.equal(await scalar("select count(*)::int from tenants where slug in ('cafe1-luton','cafe1-st-albans','mealdeck')"), 0);
await db.query('delete from provisioning_jobs where tenant_id=$1', [A]);
await db.query('delete from product_connections where id=$1', [connectionA]);
await db.query('delete from tenant_locations where id in ($1,$2)', [locationA, locationB]);
assert.equal(await scalar('select count(*)::int from product_location_links'), 0, 'mappings follow their connection');
await unchanged('Location and readiness');

// 5. The scoped rollback refuses while anything is in use, and otherwise restores the starting state exactly.
const undo = await text('docs/factory/rollback/hosted-forward-0015-0019.rollback.sql');
await db.query("insert into tenant_products(tenant_id,product_key,status) values($1,'dishbee-one','requested')", [A]);
await assert.rejects(db.exec('begin;' + undo), /rollback refused/); await db.exec('rollback');
await db.query("delete from tenant_products where tenant_id=$1 and product_key='dishbee-one'", [A]);
await db.exec('begin;' + undo + '\ncommit;');
assert.equal(await state(), pristine, 'the scoped rollback restores the exact starting state');

console.log('PASS hosted forward rehearsal: rollback leaves no trace; portfolio inventory, Connect coverage, Dishbee family and location/readiness candidates preserve existing rows, policies, grants and functions; the scoped rollback restores the starting state; tenant isolation, second-factor and visitor denial hold');
await db.close();
