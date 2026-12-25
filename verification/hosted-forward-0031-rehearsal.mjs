import assert from 'node:assert/strict';
import { buildHostedPath, text } from './hosted-forward-fixture.mjs';

// Disposable embedded PostgreSQL only; synthetic tenants only. Rehearses, on the hosted
// path through tracked entry 0030, the empty dispatch foundation the Fleetora readiness
// report reads, and its scoped rollback.
const db = await buildHostedPath('0031', 30);
const scalar = async (sql, params = []) => Object.values((await db.query(sql, params)).rows[0])[0];
const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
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

const TABLES = ['dispatch_agents', 'dispatch_vehicles', 'dispatch_jobs', 'dispatch_sla_policies', 'dispatch_exceptions'];
const P = 'fleetpulse-uae';
// Everything that existed before: policies, privileges, functions, triggers, relations and row counts.
const state = async () => JSON.stringify([
  await scalar(`select md5(coalesce(string_agg(schemaname||'.'||tablename||'|'||policyname||'|'||cmd||'|'||roles::text||'|'||coalesce(qual,'')||'|'||coalesce(with_check,''),E'\\n' order by schemaname,tablename,policyname),'')) from pg_policies`),
  await scalar(`select md5(coalesce(string_agg(c.oid::regclass::text||'|'||c.relkind::text||'|'||coalesce((select string_agg(a::text,',' order by a::text) from unnest(c.relacl) a),'')||'|'||c.relrowsecurity
      ||'|'||(select count(*) from pg_attribute t where t.attrelid=c.oid and t.attacl is not null)
      ||'|'||(select count(*) from pg_constraint k where k.conrelid=c.oid),E'\\n' order by c.oid::regclass::text),''))
    from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname not like 'pg_%' and n.nspname<>'information_schema'
      and not (n.nspname='public' and (c.relname::text=any($1) or c.relname::text like 'dispatch\\_%'))`, [TABLES]),
  await scalar(`select md5(coalesce(string_agg(p.oid::regprocedure::text||'|'||coalesce(p.proacl::text,'')||'|'||md5(p.prosrc)||'|'||p.prosecdef||'|'||coalesce(p.proconfig::text,''),E'\\n' order by p.oid::regprocedure::text),''))
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','course_studio','practice_private','aegis_private','product_research_private','auth')`),
  await scalar("select count(*)::int from pg_trigger where not tgisinternal"),
  await scalar(`select md5(string_agg(to_jsonb(t)::text,E'\\n' order by product_key)) from product_catalogue t`),
  await scalar(`select json_build_array(
    (select count(*) from tenants),(select count(*) from organisations),(select count(*) from tenant_members),
    (select count(*) from messages),(select count(*) from conversations),(select count(*) from contacts),
    (select count(*) from tenant_products),(select count(*) from tenant_services),(select count(*) from product_connections),
    (select count(*) from provider_bindings),(select count(*) from provisioning_jobs),(select count(*) from platform_admins),
    (select count(*) from platform_events),(select count(*) from tenant_locations),(select count(*) from landlord_instances),
    (select count(*) from landlord_instance_tenants),(select count(*) from fleetora_cutover_approvals),(select count(*) from routing_shadow_evaluations),
    (select count(*) from service_catalogue),(select count(*) from product_services),(select count(*) from service_dependencies),
    (select count(*) from tenant_blueprints),(select count(*) from blueprint_services),(select count(*) from whatsapp_channels),(select count(*) from auth.users),
    (select count(*) from course_studio.spaces),(select count(*) from course_studio.members),(select count(*) from course_studio.delivery))::text`)]);
const relations = () => scalar("select count(*)::int from pg_class where relnamespace='public'::regnamespace and relkind='r'");
const pristineRelations = await relations();

const path = 'docs/factory/dispatch-foundation-candidate.sql';
const sql = await text(path);
const code = sql.replace(/--[^\n]*/g, '');
assert.doesNotMatch(code, /^\s*(begin|commit|rollback)\s*;/im, 'the runner supplies the transaction');
assert.doesNotMatch(code, /CREATE\s+(OR\s+REPLACE\s+)?(FUNCTION|TRIGGER|POLICY|VIEW|RULE)|\bDROP\s|(?<!ON\s)\bDELETE\s|\bUPDATE\s|\bINSERT\s|IF\s+NOT\s+EXISTS|\bauth\.|\bTO\s+(PUBLIC|anon|authenticated)\b|ALTER\s+TABLE\s+public\.(?!dispatch_)/i,
  'only tables, two indexes, row security and service-role privileges');
assert.deepEqual([...code.matchAll(/CREATE\s+TABLE\s+public\.(\w+)/g)].map(m => m[1]), TABLES);

// The four unchanged tables are the reviewed text apart from the documented differences.
const reviewed = { dispatch_agents: '20261002113000_geo_dispatch_tracking_v2.sql', dispatch_vehicles: '20261002113000_geo_dispatch_tracking_v2.sql', dispatch_jobs: '20261002113000_geo_dispatch_tracking_v2.sql',
  dispatch_sla_policies: '20261004103000_dispatch_fleet_operations_v3.sql', dispatch_exceptions: '20261004103000_dispatch_fleet_operations_v3.sql' };
const body = (source, name, prefix) => { const i = source.indexOf(prefix + name); assert.ok(i >= 0, name); return source.slice(i + prefix.length, source.indexOf(');\n', i) + 2); };
for (const name of TABLES) {
  const expected = body(await text('supabase/migrations/' + reviewed[name]), name, 'CREATE TABLE IF NOT EXISTS public.').replaceAll(' REFERENCES auth.users(id) ON DELETE SET NULL', '');
  const actual = body(sql, name, 'CREATE TABLE public.');
  if (name !== 'dispatch_exceptions') assert.equal(actual, expected, name + ' matches the reviewed source');
  else assert.ok(actual.startsWith(expected.slice(0, -3)), 'dispatch_exceptions starts with the reviewed source');
}

const start = await state();
await db.exec('begin;' + sql + '\nrollback;');
assert.equal(await state(), start, 'rollback leaves no trace');
assert.equal(await relations(), pristineRelations);
await db.exec('begin;' + sql + '\ncommit;');
await assert.rejects(db.exec('begin;' + sql), /Check dispatch foundation hosted baseline/); await db.exec('rollback');
assert.equal(await state(), start, 'no existing policy, privilege, function, trigger, catalogue identity or data row changes');
assert.equal(await relations(), pristineRelations + 5, 'exactly five tables are added');

// Shape: every table is empty, row-secured, without policy or trigger, and closed to visitors and signed-in users.
for (const table of TABLES) {
  assert.equal(await scalar(`select count(*)::int from ${table}`), 0, table + ' is empty');
  assert.equal(await scalar('select relrowsecurity from pg_class where oid=$1::regclass', ['public.' + table]), true);
  assert.equal(await scalar("select count(*)::int from pg_policies where schemaname='public' and tablename=$1", [table]), 0);
  assert.equal(await scalar('select count(*)::int from pg_trigger where tgrelid=$1::regclass and not tgisinternal', ['public.' + table]), 0);
  for (const role of ['anon', 'authenticated']) for (const right of ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'])
    assert.equal(await scalar('select has_table_privilege($1,$2,$3)', [role, 'public.' + table, right]), false, `${role} ${right} ${table}`);
  assert.equal(await scalar("select has_table_privilege('service_role',$1,'SELECT,INSERT,UPDATE,DELETE')", ['public.' + table]), true);
  assert.equal(await scalar("select count(*)::int from pg_constraint where conrelid=$1::regclass and confrelid in (select oid from pg_class where relnamespace='auth'::regnamespace)", ['public.' + table]), 0, table + ' has no reference into the sign-in schema');
}
assert.deepEqual((await rows("select column_name c from information_schema.columns where table_schema='public' and table_name='dispatch_exceptions' order by ordinal_position")).map(r => r.c),
  ['id', 'tenant_id', 'job_id', 'exception_type', 'severity', 'status', 'detail', 'assigned_to', 'opened_at', 'resolved_at', 'created_at', 'updated_at', 'product_key', 'external_job_id', 'sla_policy_id', 'breach_key', 'reviewed_by', 'review_note']);
assert.deepEqual((await rows("select indexname i from pg_indexes where schemaname='public' and tablename=any($1) and indexname not like '%_pkey' order by 1", [TABLES])).map(r => r.i),
  ['dispatch_exceptions_external_breach_idx', 'dispatch_jobs_external_uq']);
assert.equal(await scalar("select count(*)::int from pg_proc where pronamespace='public'::regnamespace and (proname like 'dispatch\\_%' or proname like 'fleet\\_%' or proname like '%external_dispatch%' or proname='geo_haversine_km')"), 0, 'no operational routine is installed');

const readiness = t => () => scalar('select public.get_fleetora_migration_readiness($1,$2)', [t, P]);
const exception = (t, product, severity, status, key) => db.query('insert into dispatch_exceptions(tenant_id,product_key,exception_type,severity,status,breach_key) values($1,$2,$3,$4,$5,$6)', [t, product, 'sla_breach', severity, status, key]);

// 1. Against the empty schema the full readiness report runs and finds evidence available with nothing blocking.
await discard(async () => {
  await within('anon', null, 'aal1', () => refused(readiness(A), /permission denied/));
  for (const user of [ownerB, stranger]) await within('authenticated', user, 'aal2', () => refused(readiness(A), /Tenant access denied/));
  for (const [role, user, aal] of [['authenticated', admin, 'aal2'], ['authenticated', ownerA, 'aal1']]) await within(role, user, aal, async () => {
    const report = await readiness(A)();
    assert.equal(report.dispatchEvidenceAvailable, true); assert.equal(report.blockingCriticalExceptions, 0);
    assert.equal(report.landlordBound, false); assert.equal(report.migrationMode, 'disabled');
    assert.equal(report.readCutoverEligible, false); assert.equal(report.writeCutoverEligible, false); assert.equal(report.ready, false);
  });
  await within('authenticated', ownerA, 'aal1', async () => {
    const view = await scalar('select public.get_fleetora_operator_state($1,$2)', [A, P]);
    assert.equal(view.readiness.dispatchEvidenceAvailable, true); assert.equal(view.readiness.readCutoverEligible, false);
  });
});

// 2. Synthetic rows: the browser roles reach nothing, constraints hold, and the report counts one tenant and product only.
await discard(async () => {
  const agent = await scalar("insert into dispatch_agents(tenant_id,product_key,name) values($1,$2,'Fixture agent') returning id", [A, P]);
  const vehicle = await scalar("insert into dispatch_vehicles(tenant_id,product_key,vehicle_type) values($1,$2,'van') returning id", [A, P]);
  const job = await scalar("insert into dispatch_jobs(tenant_id,product_key,job_type,assigned_agent_id,assigned_vehicle_id,external_ref) values($1,$2,'delivery',$3,$4,'ext-1') returning id", [A, P, agent, vehicle]);
  await db.query("insert into dispatch_sla_policies(tenant_id,product_key,name) values($1,$2,'Fixture policy')", [A, P]);
  await db.query("insert into dispatch_exceptions(tenant_id,job_id,product_key,exception_type,severity) values($1,$2,$3,'late','critical')", [A, job, P]);
  await exception(A, P, 'critical', 'acknowledged', 'k1'); await exception(A, P, 'critical', 'resolved', 'k2'); await exception(A, P, 'warning', 'open', 'k3');
  await exception(B, P, 'critical', 'open', 'k1'); await exception(A, 'fleetora', 'critical', 'open', 'k1');
  await refused(() => exception(A, P, 'critical', 'open', 'k1'), /duplicate key/);
  await refused(() => exception(A, P, 'fatal', 'open', 'k9'), /violates check constraint/);
  await refused(() => exception(A, P, 'critical', 'pending', 'k9'), /violates check constraint/);
  await refused(() => exception(A, 'no-such-product', 'critical', 'open', 'k9'), /foreign key/);
  await refused(() => db.query("insert into dispatch_jobs(tenant_id,product_key,job_type,external_ref) values($1,$2,'delivery','ext-1')", [A, P]), /duplicate key/);
  for (const [role, user] of [['anon', null], ['authenticated', ownerA], ['authenticated', ownerB], ['authenticated', admin]]) await within(role, user, 'aal2', async () => {
    for (const table of TABLES) {
      await refused(() => db.query('select count(*) from ' + table), /permission denied/);
      await refused(() => db.query('delete from ' + table), /permission denied/);
      await refused(() => db.query(`update ${table} set tenant_id=tenant_id`), /permission denied/);
    }
    await refused(() => db.query("insert into dispatch_exceptions(tenant_id,exception_type) values($1,'direct')", [A]), /permission denied/);
  });
  await db.exec('set local role service_role');
  assert.equal(await scalar('select count(*)::int from dispatch_exceptions'), 6, 'the service role reads the tables');
  await db.exec('reset role');
  await operator(async () => {
    assert.equal((await readiness(A)()).blockingCriticalExceptions, 2, 'open and acknowledged critical exceptions of this tenant and product only');
    assert.equal((await readiness(B)()).blockingCriticalExceptions, 1);
  });
  await within('authenticated', ownerB, 'aal1', async () => {
    assert.equal((await readiness(B)()).blockingCriticalExceptions, 1, 'a tenant sees its own count');
    await refused(readiness(A), /Tenant access denied/);
  });
  // Removing a synthetic tenant removes its dispatch rows and nobody else's.
  await db.query('delete from dispatch_exceptions where tenant_id=$1 and job_id is null', [A]);
  await db.query('delete from tenant_members where tenant_id=$1', [B]);
  await db.query('delete from tenants where id=$1', [B]);
  assert.equal(await scalar('select count(*)::int from dispatch_exceptions'), 1);
});
for (const table of TABLES) assert.equal(await scalar(`select count(*)::int from ${table}`), 0, table + ' is empty after the exercise');
assert.equal(await state(), start, 'the exercise leaves nothing behind');

// 3. The scoped rollback refuses while a table holds a row, and otherwise restores the starting state exactly.
const undo = await text('docs/factory/rollback/hosted-forward-0031.rollback.sql');
await db.query("insert into dispatch_sla_policies(tenant_id,product_key,name) values($1,$2,'Fixture policy')", [A, P]);
await assert.rejects(db.exec('begin;' + undo), /rollback refused/); await db.exec('rollback');
await db.exec('delete from dispatch_sla_policies');
await db.exec('begin;' + undo + '\ncommit;');
assert.equal(await state(), start, 'the scoped rollback restores the exact starting state');
assert.equal(await relations(), pristineRelations);
await discard(() => operator(async () => assert.equal((await readiness(A)()).dispatchEvidenceAvailable, false)));

console.log('PASS forward rehearsal 0031: the dispatch foundation adds five empty row-secured tables and two indexes only, rolls back without trace, refuses a second run and preserves every existing policy, privilege, function, trigger and row; no visitor or signed-in user can read or write them; the Fleetora readiness report runs against the empty schema, counts one tenant and product only and refuses other tenants; the scoped rollback refuses while in use and restores the exact starting state');
await db.close();
