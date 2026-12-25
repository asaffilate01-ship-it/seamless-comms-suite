import assert from 'node:assert/strict';
import { buildHostedPath, text } from './hosted-forward-fixture.mjs';

// Disposable embedded PostgreSQL only; synthetic tenants only. Rehearses, on the hosted
// path through tracked entry 0026, the platform prerequisite services, the remaining
// Haccora services and the inactive FleetPulse blueprints.
const db = await buildHostedPath('0027', 26);
const scalar = async (sql, params = []) => Object.values((await db.query(sql, params)).rows[0])[0];
const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const call = (sql, params = []) => () => scalar('select ' + sql, params);
const refused = async (attempt, pattern) => { await db.exec('savepoint s'); await assert.rejects(attempt(), pattern); await db.exec('rollback to s'); };
async function within(role, user, aal, fn) {
  await db.exec('set local role ' + role);
  await db.query("select set_config('request.jwt.claim.sub',$1,true)", [user ?? '']);
  await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ aal, role, sub: user })]);
  const result = await fn();
  await db.exec('reset role');
  return result;
}
async function discard(fn) { await db.exec('begin'); try { return await fn(); } finally { await db.exec('rollback'); } }

const uid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const [ownerA, ownerB, stranger, admin] = [11, 12, 13, 14].map(uid);
for (const id of [ownerA, ownerB, stranger, admin]) await db.query('INSERT INTO auth.users(id,email) VALUES($1,$2)', [id, id + '@example.invalid']);
const org = await scalar("INSERT INTO organisations(name,slug) VALUES('Forward fixture','forward-fixture') RETURNING id");
const tenant = slug => scalar("INSERT INTO tenants(name,slug,organisation_id) VALUES($1,$1,$2) RETURNING id", [slug, org]);
const A = await tenant('forward-a'), B = await tenant('forward-b');
await db.query("INSERT INTO tenant_members(tenant_id,user_id,role) VALUES($1,$2,'owner'),($3,$4,'owner')", [A, ownerA, B, ownerB]);
await db.query('INSERT INTO platform_admins(user_id) VALUES($1)', [admin]);
const operator = fn => within('authenticated', admin, 'aal2', fn);

const CATALOGUE = ['product_catalogue', 'service_catalogue', 'product_services', 'service_dependencies', 'tenant_blueprints', 'blueprint_products', 'blueprint_services'];
const snapshot = async () => { const out = {}; for (const t of CATALOGUE) out[t] = new Set((await rows(`select to_jsonb(t)::text j from ${t} t`)).map(r => r.j)); return out; };
// Everything outside the catalogue: policies, privileges, functions, triggers and data rows.
const elsewhere = async () => JSON.stringify([
  await scalar(`select md5(coalesce(string_agg(schemaname||'.'||tablename||'|'||policyname||'|'||cmd||'|'||roles::text||'|'||coalesce(qual,'')||'|'||coalesce(with_check,''),E'\\n' order by schemaname,tablename,policyname),'')) from pg_policies`),
  await scalar(`select md5(coalesce(string_agg(c.oid::regclass::text||'|'||coalesce((select string_agg(a::text,',' order by a::text) from unnest(c.relacl) a),'')||'|'||c.relrowsecurity
      ||'|'||(select count(*) from pg_attribute t where t.attrelid=c.oid and t.attacl is not null),E'\\n' order by c.oid::regclass::text),''))
    from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','v') and n.nspname not like 'pg_%' and n.nspname<>'information_schema'`),
  await scalar(`select md5(coalesce(string_agg(p.oid::regprocedure::text||'|'||coalesce(p.proacl::text,'')||'|'||md5(p.prosrc)||'|'||p.prosecdef||'|'||coalesce(p.proconfig::text,''),E'\\n' order by p.oid::regprocedure::text),''))
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','course_studio','practice_private','aegis_private','product_research_private','auth')`),
  await scalar("select count(*)::int from pg_trigger where not tgisinternal"),
  await scalar("select count(*)::int from pg_class where relnamespace='public'::regnamespace"),
  await scalar(`select json_build_array(
    (select count(*) from tenants),(select count(*) from organisations),(select count(*) from tenant_members),
    (select count(*) from messages),(select count(*) from conversations),(select count(*) from contacts),
    (select count(*) from tenant_products),(select count(*) from tenant_services),(select count(*) from product_connections),
    (select count(*) from provider_bindings),(select count(*) from provisioning_jobs),(select count(*) from platform_admins),
    (select count(*) from platform_events),(select count(*) from tenant_locations),(select count(*) from landlord_instances),
    (select count(*) from landlord_instance_tenants),(select count(*) from whatsapp_channels),(select count(*) from auth.users),
    (select count(*) from course_studio.spaces),(select count(*) from course_studio.members),(select count(*) from course_studio.delivery))::text`)]);
const state = async () => JSON.stringify([await elsewhere(), Object.entries(await snapshot()).map(([t, s]) => [t, [...s].sort()])]);
const prior = await snapshot(), untouched = await elsewhere(), pristine = await state();
const added = Object.fromEntries(CATALOGUE.map(t => [t, 0]));
async function rehearse(path, guard, adds) {
  const sql = await text(path);
  const code = sql.replace(/--[^\n]*/g, '');
  assert.doesNotMatch(code, /^\s*(begin|commit|rollback)\s*;/im, path + ' must leave the transaction to the runner');
  assert.doesNotMatch(code, /CREATE\s|ALTER\s|\bDROP\s|\bDELETE\s|\bUPDATE\s|ON\s+CONFLICT|GRANT\s|REVOKE\s|INSERT\s+INTO\s+public\.(?!service_catalogue|service_dependencies|product_services|tenant_blueprints|blueprint_products|blueprint_services)/i, path + ' only inserts catalogue rows');
  const start = await state();
  await db.exec('begin;' + sql + '\nrollback;');
  assert.equal(await state(), start, path + ' rollback leaves no trace');
  await db.exec('begin;' + sql + '\ncommit;');
  await assert.rejects(db.exec('begin;' + sql), guard); await db.exec('rollback');
  assert.equal(await elsewhere(), untouched, path + ' changes no policy, privilege, function, trigger or data row');
  const now = await snapshot();
  for (const table of CATALOGUE) {
    for (const row of prior[table]) assert.ok(now[table].has(row), path + ' preserves every existing ' + table + ' row');
    added[table] += adds[table] ?? 0;
    assert.equal(now[table].size - prior[table].size, added[table], path + ' adds exactly the expected ' + table + ' rows');
  }
}
const matchesSource = async (file, keys, withStatus) => {
  const reviewed = await text('supabase/migrations/' + file);
  for (const row of await rows('select service_key,name,description,family,owner_product_key,billable,provisioning_mode,status,implementation_status from service_catalogue where service_key=any($1)', [keys]))
    assert.ok(reviewed.includes(`('${row.service_key}','${row.name}','${row.description}','${row.family}','${row.owner_product_key}',${row.billable},'${row.provisioning_mode}','${row.status}'` + (withStatus ? `,'${row.implementation_status}'` : '')), row.service_key + ' matches the reviewed source');
};

// 1. Platform prerequisite services.
const platform = ['ai-governance', 'connectors', 'graphrag', 'regulatory-monitoring'].map(k => 'omniqora.' + k);
await rehearse('docs/factory/platform-prerequisite-services-candidate.sql', /Check platform prerequisite hosted baseline/, { service_catalogue: 4, service_dependencies: 5 });
await matchesSource('20261003203000_omniqora_core_completion_v3.sql', platform.filter(k => !k.endsWith('monitoring')), false);
await matchesSource('20261003235900_omniqora_channels_regulatory_monitoring.sql', ['omniqora.regulatory-monitoring'], true);
assert.equal(await scalar('select count(*)::int from product_services where service_key=any($1)', [platform]), 0, 'no product is linked to them');

// 2. Remaining Haccora services.
const remaining = ['ai-copilot', 'graphrag', 'regulatory-intelligence', 'dishbee-sync'].map(k => 'haccora.' + k);
await rehearse('docs/factory/haccora-remaining-services-candidate.sql', /Check remaining Haccora hosted baseline/, { service_catalogue: 4, service_dependencies: 10, product_services: 5 });
await matchesSource('20261004010000_haccora_saas_factory.sql', remaining, true);
const haccoraSource = await text('supabase/migrations/20261004010000_haccora_saas_factory.sql');
const sourceDeps = [...haccoraSource.matchAll(/^ \('(haccora\.[a-z-]+)','([a-z.-]+)',true\)/gm)].map(m => m[1] + '>' + m[2]).sort();
assert.equal(sourceDeps.length, 24);
assert.deepEqual((await rows("select service_key||'>'||depends_on_service_key d from service_dependencies where service_key like 'haccora.%' and required order by 1")).map(r => r.d).sort(), sourceDeps, 'every reviewed Haccora requirement is present');
assert.equal(await scalar("select count(*)::int from service_catalogue where service_key like 'haccora.%'"), 15);
assert.equal(await scalar("select count(*)::int from service_dependencies d where not exists(select 1 from service_catalogue s where s.service_key=d.depends_on_service_key)"), 0);
assert.deepEqual(await rows("select product_key p, count(*)::int n, bool_or(default_enabled) d, bool_or(required) r from product_services where service_key like 'haccora.%' group by 1 order by 1"),
  [{ p: 'dishbee', n: 2, d: false, r: false }, { p: 'haccora', n: 15, d: false, r: false }], 'every Haccora link is optional and off by default');
const enable = t => call('public.platform_enable_haccora_for_dishbee($1,true)', [t]);
await discard(async () => {
  await within('anon', null, 'aal1', () => refused(enable(A), /permission denied/));
  for (const [role, user, aal] of [['authenticated', ownerA, 'aal2'], ['authenticated', stranger, 'aal2'], ['authenticated', admin, 'aal1'], ['service_role', null, 'aal1']])
    await within(role, user, aal, () => refused(enable(A), /Platform administrator required/));
  await operator(() => refused(enable(A), /Dishbee product required/));
  await db.query("insert into tenant_products(tenant_id,product_key,status) values($1,'dishbee','requested')", [A]);
  // With the catalogue complete a verified platform administrator can enable it; it records requests only.
  const result = await operator(enable(A));
  assert.equal(result.requestedServices.length, 14);
  assert.equal(await scalar("select status from tenant_products where tenant_id=$1 and product_key='haccora'", [A]), 'requested');
  assert.deepEqual(await rows("select distinct status s from tenant_services where tenant_id=$1", [A]), [{ s: 'requested' }]);
  for (const key of platform) assert.equal(await scalar("select count(*)::int from tenant_services where tenant_id=$1 and service_key=$2", [A, key]), 1, key + ' is requested with the service that needs it');
  assert.deepEqual(await rows("select distinct status s from provisioning_jobs where tenant_id=$1", [A]), [{ s: 'queued' }]);
  assert.equal(await scalar("select ((select count(*) from tenant_services where tenant_id=$1)+(select count(*) from provisioning_jobs where tenant_id=$1)+(select count(*) from tenant_products where tenant_id=$1))::int", [B]), 0, 'the other tenant is untouched');
  await operator(async () => { const report = await scalar('select public.platform_haccora_readiness($1)', [A]); assert.equal(report.ready, false); });
});

// 3. FleetPulse blueprints, inactive.
const blueprints = ['fleetpulse-ae-starter', 'fleetpulse-ae-growth', 'fleetora-white-label-landlord'];
await rehearse('docs/factory/fleetpulse-blueprints-candidate.sql', /Check FleetPulse blueprint hosted baseline/, { tenant_blueprints: 3, blueprint_products: 3, blueprint_services: 16, product_services: 14 });
assert.deepEqual(await rows('select distinct status s from tenant_blueprints where blueprint_key=any($1)', [blueprints]), [{ s: 'draft' }]);
assert.deepEqual(await rows("select bool_or(default_enabled) d, bool_or(required) r, count(*)::int n from product_services where product_key in ('fleetora','fleetpulse-uae')"), [{ d: false, r: false, n: 16 }]);
const fleetSource = await text('supabase/migrations/20261004100000_fleetora_saas_factory_activation.sql');
for (const row of await rows('select blueprint_key,name,description from tenant_blueprints where blueprint_key=any($1)', [blueprints])) assert.ok(fleetSource.includes(`('${row.blueprint_key}','${row.name}','${row.description}',`));
for (const row of await rows('select blueprint_key b,service_key s,required r from blueprint_services where blueprint_key=any($1)', [blueprints])) assert.ok(fleetSource.includes(`('${row.b}','${row.s}',${row.r},`));
assert.deepEqual(await rows("select product_key k,status s,product_role r,parent_product_key p from product_catalogue where product_key in ('fleetora','fleetpulse-uae') order by 1"),
  [{ k: 'fleetora', s: 'internal', r: 'product', p: null }, { k: 'fleetpulse-uae', s: 'internal', r: 'product', p: null }], 'both product identities are preserved');
const assigned = () => scalar('select ((select count(*) from tenant_products)+(select count(*) from tenant_services)+(select count(*) from provisioning_jobs))::int');
const assignedBefore = await assigned();
await discard(async () => {
  await operator(async () => {
    for (const key of blueprints) await refused(call('public.platform_apply_blueprint($1,$2)', [A, key]), /Blueprint not found/);
    await refused(call("public.platform_bind_fleetora_tenant($1,$2,'fleetpulse-uae','ext-1','https://example.invalid','Fixture','fixture')", [uid(98), A]), /Fleetora landlord instance required/);
  });
  assert.equal(await assigned(), assignedBefore, 'a draft blueprint assigns nothing');
});

// 4. The scoped rollback refuses while anything is in use, and otherwise restores the starting state exactly.
const undo = await text('docs/factory/rollback/hosted-forward-0027-0029.rollback.sql');
await db.query("insert into tenant_services(tenant_id,service_key,status,source) values($1,'omniqora.connectors','requested','manual')", [A]);
await assert.rejects(db.exec('begin;' + undo), /rollback refused/); await db.exec('rollback');
await db.exec("delete from tenant_services where service_key='omniqora.connectors'");
await db.exec('begin;' + undo + '\ncommit;');
assert.equal(await state(), pristine, 'the scoped rollback restores the exact starting state');

console.log('PASS forward rehearsal 0027-0029: each candidate only inserts catalogue rows, rolls back without trace, refuses a second run and preserves every existing row, policy, privilege and function; service rows match the reviewed sources; all 24 Haccora requirements resolve; every new link is optional and off; Haccora enabling needs a verified platform administrator and records requests only; FleetPulse blueprints are drafts that cannot be applied; product identities are preserved; the scoped rollback restores the starting state');
await db.close();
