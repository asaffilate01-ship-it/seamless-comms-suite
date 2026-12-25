import assert from 'node:assert/strict';
import { buildHostedPath, text } from './hosted-forward-fixture.mjs';

// Disposable embedded PostgreSQL only; synthetic tenants only. Rehearses, on the hosted
// path through tracked entry 0032, the two access findings (0033) and the inert
// MotoResQ workspace (0034), each with its scoped rollback.
const db = await buildHostedPath('0033', 32);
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
const [ownerA, agentA, viewerA, ownerB, stranger, admin, newcomer] = [11, 12, 13, 14, 15, 16, 17].map(uid);
for (const id of [ownerA, agentA, viewerA, ownerB, stranger, admin, newcomer]) await db.query('INSERT INTO auth.users(id,email) VALUES($1,$2)', [id, id + '@example.invalid']);
// Hosted privileges on tenants as read live: visitors hold every right, signed-in users every right except INSERT.
await db.exec('GRANT ALL ON public.tenants TO anon; GRANT ALL ON public.tenants TO authenticated; REVOKE INSERT ON public.tenants FROM authenticated;');
const org = await scalar("INSERT INTO organisations(name,slug) VALUES('Forward fixture','forward-fixture') RETURNING id");
const tenant = slug => scalar("INSERT INTO tenants(name,slug,organisation_id) VALUES($1,$1,$2) RETURNING id", [slug, org]);
const A = await tenant('forward-a'), B = await tenant('forward-b');
await db.query("INSERT INTO tenant_members(tenant_id,user_id,role) VALUES($1,$2,'owner'),($1,$3,'agent'),($1,$4,'viewer'),($5,$6,'owner')", [A, ownerA, agentA, viewerA, B, ownerB]);
await db.query('INSERT INTO platform_admins(user_id) VALUES($1)', [admin]);
// Practice scope for both tenants, so the fee rules are actually reachable.
const P = await scalar("select product_key from product_services where service_key='omniqora.practice-delivery' order by 1 limit 1");
const fee = {};
for (const t of [A, B]) {
  await db.query("insert into tenant_products(tenant_id,product_key,status) values($1,$2,'active')", [t, P]);
  await db.query("insert into tenant_services(tenant_id,service_key,status,valid_from) values($1,'omniqora.practice-delivery','active',now()-interval '1 hour')", [t]);
  const client = await scalar("insert into practice_clients(tenant_id,product_key,client_ref,display_name) values($1,$2,'c1','Synthetic client') returning id", [t, P]);
  const engagement = await scalar("insert into practice_engagements(tenant_id,product_key,client_id,engagement_type) values($1,$2,$3,'synthetic') returning id", [t, P, client]);
  fee[t] = await scalar("insert into practice_fee_items(tenant_id,product_key,engagement_id,fee_type,description,amount_minor,currency) values($1,$2,$3,'fixed','Synthetic fee',100,'GBP') returning id", [t, P, engagement]);
}
assert.equal(await scalar('select practice_private.scope_enabled($1,$2)', [A, P]), true);

const state = async () => JSON.stringify([
  await rows(`select schemaname||'.'||tablename t,policyname p,cmd,permissive,roles::text r,qual,with_check from pg_policies order by 1,2`),
  await rows(`select c.oid::regclass::text t,(select string_agg(a::text,',' order by a::text) from unnest(c.relacl) a) acl,c.relrowsecurity,
     (select count(*)::int from pg_attribute t where t.attrelid=c.oid and t.attacl is not null) cols
     from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','v') and n.nspname not like 'pg_%' and n.nspname<>'information_schema' order by 1`),
  await scalar(`select md5(string_agg(p.oid::regprocedure::text||'|'||coalesce(p.proacl::text,'')||'|'||md5(p.prosrc)||'|'||p.prosecdef||'|'||coalesce(p.proconfig::text,''),E'\\n' order by p.oid::regprocedure::text))
     from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','course_studio','practice_private','auth')`),
  await scalar("select count(*)::int from pg_trigger where not tgisinternal"),
  await scalar(`select md5(string_agg(t||':'||n,',' order by t)) from (select c.oid::regclass::text t,(xpath('/row/c/text()',query_to_xml('select count(*) c from '||c.oid::regclass::text,false,true,'')))[1]::text n
     from pg_class c join pg_namespace ns on ns.oid=c.relnamespace where c.relkind='r' and ns.nspname in ('public','course_studio','auth')) q`),
  await scalar("select md5(string_agg(to_jsonb(t)::text,E'\\n' order by id)) from tenants t"),
  await scalar("select md5(string_agg(to_jsonb(t)::text,E'\\n' order by id)) from organisations t"),
  await scalar("select md5(coalesce(string_agg(to_jsonb(t)::text,E'\\n' order by tenant_id,product_key),'')) from tenant_products t"),
  await scalar("select md5(coalesce(string_agg(to_jsonb(t)::text,E'\\n' order by id),'')) from product_connections t")]);
const diff = (a, b) => { const [x, y] = [JSON.parse(a), JSON.parse(b)]; return x.map((v, i) => JSON.stringify(v) === JSON.stringify(y[i]) ? null : i).filter(i => i !== null); };

// ---------- 0033: access findings ----------
const F = await text('docs/factory/access-findings-candidate.sql'), FU = await text('docs/factory/rollback/hosted-forward-0033.rollback.sql');
const fcode = F.replace(/--[^\n]*/g, '');
assert.doesNotMatch(fcode, /^\s*(begin|commit|rollback)\s*;/im);
assert.doesNotMatch(fcode, /CREATE\s|\bDELETE\s|INSERT\s+INTO|UPDATE\s+public|GRANT\s|TRIGGER|DROP\s+(TABLE|FUNCTION|SCHEMA)|create_my_tenant\s*\(\s*_/i, 'only one policy removed, one right revoked, one policy condition changed');
assert.equal([...fcode.matchAll(/DROP POLICY|ALTER POLICY|REVOKE /g)].length, 3);

const insertTenant = slug => () => db.query("insert into tenants(name,slug,organisation_id) values($1,$1,$2)", [slug, org]);
const signup = (user, slug) => () => scalar('select public.create_my_tenant($1,$2)', ['Fixture ' + slug, slug]);
const upd = (id, set) => async () => (await db.query(`update practice_fee_items set ${set} where id=$1`, [id])).affectedRows;
// Outcomes that must be the same before and after: who can write, who can approve, who is refused.
async function feeOutcomes() {
  return discard(async () => {
    const o = {};
    const tryIt = async (label, user, aal, id, set) => {
      await db.exec('savepoint f');
      try { o[label] = await within('authenticated', user, aal, upd(id, set)); } catch (e) { await db.exec('rollback to f'); await db.exec('reset role'); o[label] = /row-level security/.test(e.message) ? 'refused' : e.message; }
    };
    await tryIt('agent edits draft', agentA, 'aal1', fee[A], "description='edited'");
    await tryIt('agent approves', agentA, 'aal1', fee[A], "status='approved'");
    await tryIt('viewer edits', viewerA, 'aal1', fee[A], "description='viewer'");
    await tryIt('other tenant owner edits', ownerB, 'aal2', fee[A], "description='foreign'");
    await tryIt('stranger edits', stranger, 'aal2', fee[A], "description='stranger'");
    await tryIt('owner approves', ownerA, 'aal1', fee[A], "status='approved',approved_at=now()");
    await tryIt('agent edits approved', agentA, 'aal1', fee[A], "description='after approval'");
    await tryIt('platform admin edits', admin, 'aal2', fee[A], "description='operator'");
    await tryIt('owner B edits own', ownerB, 'aal1', fee[B], "description='own'");
    o.seenByB = await within('authenticated', ownerB, 'aal1', () => scalar('select count(*)::int from practice_fee_items where tenant_id=$1', [A]));
    o.seenByViewer = await within('authenticated', viewerA, 'aal1', () => scalar('select count(*)::int from practice_fee_items where tenant_id=$1', [A]));
    return o;
  });
}
const feeBefore = await feeOutcomes();
assert.deepEqual(feeBefore, { 'agent edits draft': 1, 'agent approves': 'refused', 'viewer edits': 0, 'other tenant owner edits': 0, 'stranger edits': 0,
  'owner approves': 1, 'agent edits approved': 'refused', 'platform admin edits': 1, 'owner B edits own': 1, seenByB: 0, seenByViewer: 1 });

// Before: a visitor holds the INSERT right (row security alone refuses); signed-in users are refused for lack of the right.
await discard(async () => {
  await within('anon', null, 'aal1', () => refused(insertTenant('direct-anon'), /row-level security/));
  await within('authenticated', stranger, 'aal1', () => refused(insertTenant('direct-authed'), /permission denied/));
});
// Guards: a changed baseline stops the run.
await discard(async () => { await db.exec('ALTER POLICY "practice fee approval control update" ON practice_fee_items USING (tenant_id IS NOT NULL)'); await refused(() => db.exec(F), /fee approval update policy hosted baseline/); });
await discard(async () => { await db.exec('CREATE POLICY extra ON tenants FOR INSERT TO authenticated WITH CHECK (true)'); await refused(() => db.exec(F), /tenant insert policy hosted baseline/); });
await discard(async () => { await db.exec('GRANT EXECUTE ON FUNCTION public.create_my_tenant(text,text) TO anon'); await refused(() => db.exec(F), /guarded workspace creation hosted baseline/); });

const start = await state();
await db.exec('begin;' + F + '\nrollback;');
assert.equal(await state(), start, '0033 rolls back without trace');
await db.exec('begin;' + F + '\ncommit;');
await assert.rejects(db.exec('begin;' + F), /hosted baseline/); await db.exec('rollback');
const after33 = await state();
assert.deepEqual(diff(start, after33), [0, 1], 'only policies and table privileges changed: no function, trigger or row');
{ // exactly: one policy gone, one policy condition changed, one table privilege line changed
  const [p0, a0] = JSON.parse(start), [p1, a1] = JSON.parse(after33);
  const key = p => p.t + '|' + p.p, m1 = new Map(p1.map(p => [key(p), JSON.stringify(p)]));
  const changed = p0.filter(p => m1.get(key(p)) !== JSON.stringify(p)).map(key).sort();
  assert.deepEqual(changed, ['public.practice_fee_items|practice fee approval control update', 'public.tenants|tenants insert by authed']);
  assert.equal(p1.length, p0.length - 1);
  const m = new Map(a1.map(a => [a.t, JSON.stringify(a)]));
  assert.deepEqual(a0.filter(a => m.get(a.t) !== JSON.stringify(a)).map(a => a.t), ['tenants']);
  const upd1 = p1.find(p => p.p === 'practice fee approval control update'), upd0 = p0.find(p => p.p === 'practice fee approval control update');
  const write = p1.find(p => p.p === 'practice delivery tenant write practice_fee_items');
  assert.equal(upd1.qual, write.qual); assert.equal(upd1.with_check, upd0.with_check); assert.equal(upd1.permissive, 'RESTRICTIVE'); assert.equal(upd1.cmd, 'UPDATE');
}
assert.deepEqual(await rows(`select r, has_table_privilege(r,'public.tenants','INSERT') i, has_any_column_privilege(r,'public.tenants','INSERT') c,
  has_table_privilege(r,'public.tenants','SELECT') s from unnest(array['anon','authenticated']) r order by 1`),
  [{ r: 'anon', i: false, c: false, s: true }, { r: 'authenticated', i: false, c: false, s: true }]);
assert.deepEqual(await feeOutcomes(), feeBefore, 'fee writers, approvers and cross-tenant denial are unchanged');
await discard(async () => {
  await within('anon', null, 'aal1', () => refused(insertTenant('direct-anon'), /permission denied/));
  await within('authenticated', stranger, 'aal1', () => refused(insertTenant('direct-authed'), /permission denied/));
  await within('authenticated', admin, 'aal2', () => refused(insertTenant('direct-admin'), /permission denied/));
  await within('anon', null, 'aal1', () => refused(signup(null, 'anon-signup'), /permission denied/));
  // Authorised signup still works through the guarded function and creates one owned workspace.
  const made = await within('authenticated', newcomer, 'aal1', signup(newcomer, 'newcomer-co'));
  assert.equal(made.slug, 'newcomer-co');
  assert.deepEqual(await rows('select role::text r from tenant_members where user_id=$1', [newcomer]), [{ r: 'owner' }]);
  assert.equal(await within('authenticated', newcomer, 'aal1', () => scalar('select count(*)::int from tenants')), 1, 'the new owner sees only the new workspace');
  const again = await within('authenticated', newcomer, 'aal1', signup(newcomer, 'second-co'));
  assert.equal(again.id, made.id, 'a second call returns the same workspace');
  // An existing member is given their own workspace, never a new one.
  assert.equal((await within('authenticated', ownerA, 'aal1', signup(ownerA, 'takeover'))).id, A);
});
// Rollback restores the exact prior definitions; refuses when not applied.
await discard(async () => { await db.exec(FU); assert.equal(await state(), start, '0033 rollback restores the exact starting state'); await refused(() => db.exec(FU), /not in the applied state/); });

// ---------- 0034: MotoResQ workspace ----------
const M = await text('docs/factory/motoresq-workspace-candidate.sql'), MU = await text('docs/factory/rollback/hosted-forward-0034.rollback.sql');
const mcode = M.replace(/--[^\n]*/g, '');
assert.doesNotMatch(mcode, /^\s*(begin|commit|rollback)\s*;/im);
assert.doesNotMatch(mcode, /CREATE\s|ALTER\s|\bDROP\s|\bDELETE\s|\bUPDATE\s|GRANT\s|REVOKE\s|TRIGGER|'active'|'connected'|'live'|credential_hash\s*,|now\(\)/i, 'inserts only; nothing activated, verified or credentialed');
assert.deepEqual([...mcode.matchAll(/INSERT INTO\s+(\S+?)\(/gi)].map(m => m[1]), ['public.organisations', 'public.tenants', 'public.tenant_products', 'public.product_connections']);
assert.deepEqual(await rows("select status s,product_role r from product_catalogue where product_key='all-road-aid'"), [{ s: 'active', r: 'landlord' }]);
// Collision guards: never reuse or duplicate.
for (const clash of [
  "insert into tenants(name,slug,organisation_id) values('Moto ResQ','moto-resq',(select id from organisations limit 1))",
  "insert into organisations(name,slug) values('MotoResQ Ltd','mrq')",
  `insert into tenant_products(tenant_id,product_key) values('${A}','all-road-aid')`,
  `insert into product_connections(tenant_id,product_key,external_tenant_id,metadata) values('${A}','${P}','x','{"connectProduct":"motoresq"}')`,
  `insert into product_connections(tenant_id,product_key,external_tenant_id) values('${A}','${P}','dcrdsarvdlqfcicgwymq')`])
  await discard(async () => { await db.exec(clash); await refused(() => db.exec(M), /already exists/); });

const before34 = await state();
const tally = () => scalar(`select json_build_array((select count(*) from tenant_members),(select count(*) from organisation_members),(select count(*) from tenant_services),
  (select count(*) from provisioning_jobs),(select count(*) from provisioning_events),(select count(*) from platform_events),(select count(*) from platform_admins),(select count(*) from provider_bindings),
  (select count(*) from usage_events),(select count(*) from notification_outbox),(select count(*) from audit_log),(select count(*) from addon_entitlements),(select count(*) from landlord_instances),
  (select count(*) from whatsapp_channels),(select count(*) from messages),(select count(*) from auth.users),(select count(*) from course_studio.spaces),(select count(*) from course_studio.members))::text`);
const tallyBefore = await tally();
const four = () => scalar('select json_build_array((select count(*) from organisations),(select count(*) from tenants),(select count(*) from tenant_products),(select count(*) from product_connections))::text');
const fourBefore = JSON.parse(await four());
await db.exec('begin;' + M + '\nrollback;');
assert.equal(await state(), before34, '0034 rolls back without trace');
await db.exec('begin;' + M + '\ncommit;');
await assert.rejects(db.exec('begin;' + M), /already exists/); await db.exec('rollback');
const after34 = await state();
assert.deepEqual(diff(before34, after34), [4, 5, 6, 7, 8], 'only rows changed: no policy, privilege, function or trigger');
assert.deepEqual(JSON.parse(await four()), fourBefore.map(n => n + 1), 'exactly four rows, one per table');
assert.equal(await tally(), tallyBefore, 'no member, administrator, service, job, event, binding, entitlement, message or account');
const W = await scalar("select id from tenants where slug='motoresq'");
assert.deepEqual(await rows(`select t.name,t.slug,t.status,t.country_code cc,t.currency cur,t.timezone tz,t.metadata::text tm,o.name oname,o.slug oslug,o.country_code occ,o.billing_currency ocur,o.billing_email obe,o.metadata::text om
  from tenants t join organisations o on o.id=t.organisation_id where t.id=$1`, [W]),
  [{ name: 'MotoResQ', slug: 'motoresq', status: 'draft', cc: 'GB', cur: 'GBP', tz: 'Europe/London', tm: '{}', oname: 'MotoResQ', oslug: 'motoresq', occ: 'GB', ocur: 'GBP', obe: null, om: '{}' }]);
assert.deepEqual(await rows('select product_key k,status s,launch_status l,activated_at a,external_tenant_id e,base_url b,plan_key p,config::text c,runtime_config::text rc from tenant_products where tenant_id=$1', [W]),
  [{ k: 'all-road-aid', s: 'requested', l: 'draft', a: null, e: null, b: null, p: null, c: '{}', rc: '{}' }]);
assert.deepEqual(await rows('select product_key k,external_tenant_id e,base_url b,status s,capabilities::text c,metadata::text m,last_verified_at v,credential_hash h,credential_suffix x,credential_expires_at z from product_connections where tenant_id=$1', [W]),
  [{ k: 'all-road-aid', e: 'dcrdsarvdlqfcicgwymq', b: 'https://motoresq.co.uk', s: 'disabled', c: '{}', m: '{"connectProduct": "motoresq"}', v: null, h: null, x: null, z: null }]);
// Access and isolation: nobody but the service role and a verified platform administrator can see it; the connection authorises nothing.
await discard(async () => {
  const seen = () => scalar(`select ((select count(*) from tenants where id=$1)+(select count(*) from organisations where slug='motoresq')+(select count(*) from tenant_products where tenant_id=$1))::int`, [W]);
  await within('anon', null, 'aal1', () => refused(() => db.query('select 1 from tenant_products'), /permission denied/));
  await within('anon', null, 'aal1', () => refused(() => db.query('select 1 from product_connections'), /permission denied/));
  await within('anon', null, 'aal1', async () => assert.equal(await scalar('select count(*)::int from tenants'), 0));
  for (const [user, aal] of [[ownerA, 'aal2'], [ownerB, 'aal2'], [stranger, 'aal2'], [admin, 'aal1']]) {
    assert.equal(await within('authenticated', user, aal, seen), 0, 'hidden from ' + user);
    assert.equal(await within('authenticated', user, aal, () => scalar('select count(*)::int from product_connections where tenant_id=$1', [W]).catch(e => { if (/permission denied/.test(e.message)) return 0; throw e; })), 0);
    await db.exec('reset role');
    await within('authenticated', user, aal, async () => {
      assert.equal((await db.query("update tenants set status='active' where id=$1", [W])).affectedRows, 0);
      await refused(() => db.query("insert into tenant_members(tenant_id,user_id,role) values($1,$2,'owner')", [W, user]), /row-level security|permission denied/);
      await refused(() => db.query("update tenant_products set status='active' where tenant_id=$1", [W]), /permission denied/);
      await refused(() => db.query("update product_connections set status='connected' where tenant_id=$1", [W]), /permission denied/);
    });
  }
  // A new sign-up asking for the same name cannot take the workspace over.
  await within('authenticated', newcomer, 'aal1', () => refused(() => scalar("select public.create_my_tenant('MotoResQ','motoresq')"), /duplicate key|unique/));
  for (const product of ['motoresq', 'all-road-aid']) for (const cap of ['events', 'tools', 'recovery.accepted', ''])
    assert.equal(await scalar('select public.connect_authorised($1,$2,$3,$4)', [W, product, 'dcrdsarvdlqfcicgwymq', cap]), false, 'the connection authorises nothing');
  assert.equal(await scalar('select practice_private.scope_enabled($1,$2)', [W, 'all-road-aid']), false);
});
// Rollback refuses while in use and otherwise restores the exact prior state.
for (const use of [
  `insert into tenant_members(tenant_id,user_id,role) values('${W}','${stranger}','owner')`,
  `update product_connections set last_verified_at=now() where tenant_id='${W}'`,
  `update tenant_products set status='active' where tenant_id='${W}'`,
  `insert into tenant_services(tenant_id,service_key) values('${W}','omniqora.practice-delivery')`,
  `update tenants set status='active' where id='${W}'`])
  await discard(async () => { await db.exec(use); await refused(() => db.exec(MU), /in use|no data|query returned no rows/); });
await discard(async () => { await db.exec(MU); assert.equal(await state(), before34, '0034 rollback restores the exact prior state'); });
assert.equal(await state(), after34);

console.log('PASS forward rehearsal 0033-0034: the access findings change removes one dead insert policy and the direct insert right on tenants and tightens one restrictive fee rule to the existing write access, with guarded sign-up, fee writers, approvers and cross-tenant denial unchanged; the MotoResQ workspace adds exactly four inert rows, is collision-guarded, invisible to visitors, other tenants and unverified administrators, authorises nothing and cannot be taken over; both roll back without trace, refuse a second run, and their scoped rollbacks restore the exact prior state and refuse while in use');
