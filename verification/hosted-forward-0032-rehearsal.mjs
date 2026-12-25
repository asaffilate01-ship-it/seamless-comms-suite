import assert from 'node:assert/strict';
import { buildHostedPath, text } from './hosted-forward-fixture.mjs';

// Disposable embedded PostgreSQL only; synthetic tenants only. Rehearses, on the hosted
// path through tracked entry 0031, the Fleetora hierarchy (two catalogue rows, three
// fields) and its scoped rollback.
const db = await buildHostedPath('0032', 31);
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
const PATH = 'docs/factory/fleetora-hierarchy-candidate.sql', UNDO = 'docs/factory/rollback/hosted-forward-0032.rollback.sql';
const sql = await text(PATH), undo = await text(UNDO);
const prior = await snapshot(), untouched = await elsewhere(), pristine = await state();
const K = ['fleetora', 'fleetpulse-uae'];
const identity = () => rows("select product_key k,status s,product_role r,parent_product_key p from product_catalogue where product_key=any($1) order by 1", [K]);
const rest = () => scalar("select md5(string_agg((to_jsonb(p)-'product_role'-'parent_product_key')::text,E'\\n' order by product_key)) from product_catalogue p");
const others = () => scalar("select md5(string_agg(to_jsonb(p)::text,E'\\n' order by product_key)) from product_catalogue p where not product_key=any($1)", [K]);
const restBefore = await rest(), othersBefore = await others();
assert.deepEqual(await identity(), [{ k: 'fleetora', s: 'internal', r: 'product', p: null }, { k: 'fleetpulse-uae', s: 'internal', r: 'product', p: null }]);

// 0. The file holds two guarded updates of the product catalogue and nothing else.
const code = sql.replace(/--[^\n]*/g, '');
assert.doesNotMatch(code, /^\s*(begin|commit|rollback)\s*;/im);
assert.doesNotMatch(code, /CREATE\s|ALTER\s|\bDROP\s|\bDELETE\s|INSERT\s|GRANT\s|REVOKE\s|TRIGGER|status\s*=\s*'active'/i, 'no definition, insert, delete, privilege or activation');
assert.deepEqual([...code.matchAll(/UPDATE\s+(\S+)/gi)].map(m => m[1]), ['public.product_catalogue', 'public.product_catalogue']);

const P = 'fleetpulse-uae';
const readiness = t => () => scalar('select public.get_fleetora_migration_readiness($1,$2)', [t, P]);
const region = await scalar('select region_key from region_packs order by 1 limit 1');
const create = (product, organisation) => call("public.platform_create_landlord_instance('fixture-fleet',$1,$2,'Fixture',$3)", [product, organisation, region]);
const bind = call("public.platform_bind_fleetora_tenant($1,$2,'fleetpulse-uae','ext-1','https://example.invalid','Fixture','fixture')", [uid(98), A]);
const assigned = () => scalar('select ((select count(*) from tenant_products)+(select count(*) from tenant_services)+(select count(*) from provisioning_jobs)+(select count(*) from landlord_instances)+(select count(*) from landlord_instance_tenants))::int');
const blueprints = ['fleetpulse-ae-starter', 'fleetpulse-ae-growth', 'fleetora-white-label-landlord'];

// 1. It stops on a live assignment or binding, and on a changed baseline.
await discard(async () => {
  await db.query("insert into tenant_products(tenant_id,product_key,status) values($1,'fleetora','requested')", [A]);
  await refused(() => db.exec(sql), /live assignments or bindings/);
});
await discard(async () => {
  await db.query("update product_catalogue set status='active' where product_key='fleetora'");
  await refused(() => db.exec(sql), /Check Fleetora hierarchy hosted baseline/);
});
// Before the change, even a verified platform administrator cannot open a Fleetora landlord.
await db.query("insert into organisation_members(organisation_id,user_id,role) values($1,$2,'owner')", [org, admin]);
const baseline = await state(), baselineElsewhere = await elsewhere();
await discard(() => operator(() => refused(create('fleetora', org), /Landlord product required/)));

// 2. Rolls back without trace, applies once, refuses a second run.
await db.exec('begin;' + sql + '\nrollback;');
assert.equal(await state(), baseline, 'rollback leaves no trace');
await db.exec('begin;' + sql + '\ncommit;');
await assert.rejects(db.exec('begin;' + sql), /Check Fleetora hierarchy hosted baseline/); await db.exec('rollback');

// 3. Exactly three fields on two rows changed; everything else is identical.
assert.deepEqual(await identity(), [{ k: 'fleetora', s: 'internal', r: 'landlord', p: null }, { k: 'fleetpulse-uae', s: 'internal', r: 'experience', p: 'fleetora' }]);
assert.equal(await rest(), restBefore, 'no other field of any product changed');
assert.equal(await others(), othersBefore, 'no other product row changed, FleetSora included');
assert.equal(await scalar("select count(*)::int from product_catalogue where product_key='fleetsora' and status='internal' and product_role='product' and parent_product_key is null"), 1);
assert.equal(await elsewhere(), baselineElsewhere, 'no policy, privilege, function, trigger or data row changed');
const now = await snapshot();
for (const table of CATALOGUE.filter(t => t !== 'product_catalogue')) assert.deepEqual([...now[table]].sort(), [...prior[table]].sort(), table + ' is unchanged');
assert.deepEqual(await rows('select distinct status s from tenant_blueprints where blueprint_key=any($1)', [blueprints]), [{ s: 'draft' }]);
assert.deepEqual(await rows("select bool_or(default_enabled) d, bool_or(required) r, count(*)::int n from product_services where product_key=any($1)", [K]), [{ d: false, r: false, n: 16 }]);
const fleetSource = await text('supabase/migrations/20261004100000_fleetora_saas_factory_activation.sql');
assert.match(fleetSource, /\('fleetora','Fleetora',[^\n]*,'active','landlord',NULL,/);
assert.match(fleetSource, /\('fleetpulse-uae','FleetPulse UAE',[^\n]*,'active','experience','fleetora',/);

// 4. Safeguards with the hierarchy in place.
const before = await assigned();
await discard(async () => {
  await within('anon', null, 'aal1', () => refused(create('fleetora', org), /permission denied/));
  await within('anon', null, 'aal1', () => refused(bind, /permission denied/));
  await within('anon', null, 'aal1', () => refused(readiness(A), /permission denied/));
  for (const [user, aal] of [[ownerA, 'aal2'], [stranger, 'aal2'], [admin, 'aal1']]) {
    await within('authenticated', user, aal, () => refused(create('fleetora', org), /Platform administrator required/));
    await within('authenticated', user, aal, () => refused(bind, /Platform administrator required|Fleetora landlord instance required|denied/));
  }
  await operator(async () => {
    await refused(create('fleetora', uid(77)), /Landlord instance access denied/);
    await refused(create('fleetpulse-uae', org), /Landlord product required/);
    await refused(create('fleetsora', org), /Landlord product required/);
    await refused(bind, /Fleetora landlord instance required/);
    for (const key of blueprints) await refused(call('public.platform_apply_blueprint($1,$2)', [A, key]), /Blueprint not found/);
  });
  assert.equal(await assigned(), before, 'nothing is assigned, queued or bound');
  for (const user of [ownerB, stranger]) await within('authenticated', user, 'aal2', () => refused(readiness(A), /Tenant access denied/));
  await within('authenticated', ownerA, 'aal1', async () => {
    const report = await readiness(A)();
    assert.equal(report.landlordBound, false); assert.equal(report.migrationMode, 'disabled');
    assert.ok(!report.readCutoverEligible && !report.writeCutoverEligible, 'nothing becomes eligible for cutover');
  });
  // Only a verified platform administrator who also owns the organisation can open a landlord, and only as a draft.
  await operator(async () => {
    const id = await create('fleetora', org)();
    assert.equal(await scalar('select status from landlord_instances where id=$1', [id]), 'draft');
  });
  assert.equal(await scalar('select ((select count(*) from tenant_products)+(select count(*) from tenant_services)+(select count(*) from provisioning_jobs)+(select count(*) from landlord_instance_tenants))::int'), before, 'a draft landlord assigns and queues nothing');
  // 5a. The scoped rollback refuses while the hierarchy is in use.
  await refused(() => db.exec(undo), /rollback refused/);
});

// 5b. Otherwise it restores the exact starting state, and refuses when not applied.
await db.exec('begin;' + undo + '\ncommit;');
assert.equal(await state(), baseline, 'the scoped rollback restores the exact starting state');
await assert.rejects(db.exec('begin;' + undo), /not in the applied state/); await db.exec('rollback');
await db.query('delete from organisation_members where organisation_id=$1 and user_id=$2', [org, admin]);
assert.equal(await state(), pristine);

console.log('PASS forward rehearsal 0032: the Fleetora hierarchy changes three fields on two catalogue rows only, stops on a live assignment or changed baseline, rolls back without trace, refuses a second run and preserves every other product (FleetSora included), link, draft blueprint, policy, privilege, function, trigger and row; visitors, tenant owners and unverified administrators stay refused, drafts cannot be applied, readiness refuses other tenants and makes nothing eligible; the scoped rollback refuses while in use and restores the exact starting state');
