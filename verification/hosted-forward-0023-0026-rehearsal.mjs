import assert from 'node:assert/strict';
import { buildHostedPath, text } from './hosted-forward-fixture.mjs';

// Disposable embedded PostgreSQL only; synthetic tenants only. Rehearses, on the hosted
// path through tracked entry 0022, the Dishbee Plus alignment, the WhatsApp channel
// privilege narrowing, the landlord-instance restriction and the Haccora service catalogue.
const db = await buildHostedPath('0023', 22);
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

// The channel table predates the hosted default privileges in this rebuild; give it the access list read from the hosted database.
await db.exec('GRANT ALL ON public.whatsapp_channels TO anon, authenticated; GRANT ALL ON public.whatsapp_channel_status TO authenticated;');
const acl = name => scalar("select (select string_agg(a::text,',' order by a::text) from unnest(c.relacl) a) from pg_class c where c.oid=$1::regclass", [name]);
assert.equal(await acl('public.whatsapp_channels'), 'anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,postgres=arwdDxtm/postgres,service_role=arwdDxtm/postgres');
assert.equal(await acl('public.whatsapp_channel_status'), 'authenticated=arwdDxtm/postgres,postgres=arwdDxtm/postgres,service_role=arwdDxtm/postgres');

const uid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const [ownerA, agentA, ownerB, stranger, admin, landlordOwner, adminOwner] = [11, 12, 13, 14, 15, 16, 17].map(uid);
for (const id of [ownerA, agentA, ownerB, stranger, admin, landlordOwner, adminOwner]) await db.query('INSERT INTO auth.users(id,email) VALUES($1,$2)', [id, id + '@example.invalid']);
const org = await scalar("INSERT INTO organisations(name,slug) VALUES('Forward fixture','forward-fixture') RETURNING id");
const tenant = slug => scalar("INSERT INTO tenants(name,slug,organisation_id) VALUES($1,$1,$2) RETURNING id", [slug, org]);
const A = await tenant('forward-a'), B = await tenant('forward-b');
await db.query("INSERT INTO tenant_members(tenant_id,user_id,role) VALUES($1,$2,'owner'),($1,$3,'agent'),($4,$5,'owner')", [A, ownerA, agentA, B, ownerB]);
await db.query("INSERT INTO organisation_members(organisation_id,user_id,role) VALUES($1,$2,'owner'),($1,$3,'admin')", [org, landlordOwner, adminOwner]);
await db.query('INSERT INTO platform_admins(user_id) VALUES($1),($2)', [admin, adminOwner]);
const secret = t => 'fixture-' + t + '-credential-not-real';
for (const [t, phone] of [[A, '100000000001'], [B, '100000000002']])
  await db.query("insert into whatsapp_channels(tenant_id,label,phone_number_id,waba_id,display_phone,access_token,verify_token,app_secret) values($1,'Fixture',$2,'200000000001','+440000000000',$3,$4,$5)",
    [t, phone, secret('access'), secret('verify') + phone, secret('app')]);

const WA = ['public.whatsapp_channels', 'public.whatsapp_channel_status'];
const LANDLORD = 'platform_create_landlord_instance(text,text,uuid,text,text,jsonb,jsonb)';
const pieces = async all => ({
  policies: await scalar(`select md5(coalesce(string_agg(schemaname||'.'||tablename||'|'||policyname||'|'||cmd||'|'||roles::text||'|'||coalesce(qual,'')||'|'||coalesce(with_check,''),E'\\n' order by schemaname,tablename,policyname),'')) from pg_policies`),
  grants: await scalar(`select md5(coalesce(string_agg(c.oid::regclass::text||'|'||coalesce((select string_agg(a::text,',' order by a::text) from unnest(c.relacl) a),'')||'|'||c.relrowsecurity
      ||'|'||(select count(*) from pg_attribute t where t.attrelid=c.oid and t.attacl is not null),E'\\n' order by c.oid::regclass::text),''))
    from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','v') and n.nspname not like 'pg_%' and n.nspname<>'information_schema'
      and ($1 or not ('public.'||c.relname = any($2)))`, [all, WA]),
  functions: await scalar(`select md5(coalesce(string_agg(p.oid::regprocedure::text||'|'||coalesce((select string_agg(a::text,',' order by a::text) from unnest(p.proacl) a),'')||'|'||md5(p.prosrc)||'|'||p.prosecdef||'|'||coalesce(p.proconfig::text,''),E'\\n' order by p.oid::regprocedure::text),''))
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','course_studio','practice_private','aegis_private','product_research_private','auth')
      and ($1 or p.oid::regprocedure::text<>$2)`, [all, LANDLORD]),
  triggers: await scalar("select count(*)::int from pg_trigger where not tgisinternal"),
  catalogue: await scalar(`select md5((select coalesce(string_agg(to_jsonb(p)::text,E'\\n' order by product_key),'') from product_catalogue p where $1 or product_key<>'dishbee-plus')
    ||(select coalesce(string_agg(to_jsonb(s)::text,E'\\n' order by service_key),'') from service_catalogue s where $1 or service_key not like 'haccora.%')
    ||(select coalesce(string_agg(to_jsonb(x)::text,E'\\n' order by product_key,service_key),'') from product_services x where $1 or service_key not like 'haccora.%')
    ||(select coalesce(string_agg(to_jsonb(x)::text,E'\\n' order by service_key,depends_on_service_key),'') from service_dependencies x where $1 or service_key not like 'haccora.%')
    ||(select coalesce(string_agg(to_jsonb(b)::text,E'\\n' order by blueprint_key),'') from tenant_blueprints b)
    ||(select coalesce(string_agg(to_jsonb(x)::text,E'\\n' order by blueprint_key,product_key),'') from blueprint_products x)
    ||(select coalesce(string_agg(to_jsonb(x)::text,E'\\n' order by blueprint_key,service_key),'') from blueprint_services x))`, [all]),
  rows: await scalar(`select json_build_array(
    (select count(*) from tenants),(select count(*) from organisations),(select count(*) from tenant_members),(select count(*) from organisation_members),
    (select count(*) from messages),(select count(*) from conversations),(select count(*) from contacts),
    (select count(*) from tenant_products),(select count(*) from tenant_services),(select count(*) from product_connections),
    (select count(*) from provider_bindings),(select count(*) from provisioning_jobs),(select count(*) from platform_admins),
    (select count(*) from platform_events),(select count(*) from tenant_locations),(select count(*) from landlord_instances),
    (select md5(coalesce(string_agg(to_jsonb(w)::text,E'\\n' order by id),'')) from whatsapp_channels w),(select count(*) from auth.users),
    (select count(*) from course_studio.spaces),(select count(*) from course_studio.members),(select count(*) from course_studio.delivery))::text`),
});
const state = async () => JSON.stringify(await pieces(true));       // everything, exactly
const elsewhere = async () => JSON.stringify(await pieces(false));  // everything these four entries do not target
const pristine = await state(), untouched = await elsewhere();
async function rehearse(path, guard) {
  const sql = await text(path);
  const code = sql.replace(/--[^\n]*/g, '');
  assert.doesNotMatch(code, /^\s*(begin|commit|rollback)\s*;/im, path + ' must leave the transaction to the runner');
  assert.doesNotMatch(code, /CREATE\s+(OR\s+REPLACE\s+)?TRIGGER|cron\.schedule|net\.http_|\bDROP\s|\bDELETE\s|tenant_products\s*\(|tenant_services\s*\(|platform_admins\s*\(/i, path + ' creates no trigger or job, deletes nothing and assigns nothing');
  const start = await state();
  await db.exec('begin;' + sql + '\nrollback;');
  assert.equal(await state(), start, path + ' rollback leaves no trace');
  await db.exec('begin;' + sql + '\ncommit;');
  await assert.rejects(db.exec('begin;' + sql), guard); await db.exec('rollback');
  assert.equal(await elsewhere(), untouched, path + ' leaves every other policy, grant, function, trigger, catalogue row and data row as it was');
}

// 1. Dishbee Plus under Dishbee.
const plus = () => scalar("select to_jsonb(p) from product_catalogue p where product_key='dishbee-plus'");
const plusRefs = () => scalar("select (select coalesce(string_agg(to_jsonb(x)::text,';' order by service_key),'') from product_services x where product_key='dishbee-plus')||(select string_agg(to_jsonb(x)::text,';') from blueprint_products x where product_key='dishbee-plus')");
const audit = await text('verification/control-plane/dishbee-hosted-catalogue-audit.sql');
const [plusBefore, refsBefore, auditBefore] = [await plus(), await plusRefs(), (await rows(audit))[0]];
assert.deepEqual(auditBefore.product_gaps.filter(g => g.key === 'dishbee-plus'), [{ key: 'dishbee-plus', reason: 'role_mismatch' }]);
const alignment = await text('docs/factory/dishbee-plus-alignment-candidate.sql');
await db.exec('begin'); await db.query("insert into tenant_products(tenant_id,product_key,status) values($1,'dishbee-plus','requested')", [A]);
await assert.rejects(db.exec(alignment), /Dishbee Plus references changed/); await db.exec('rollback');
await rehearse('docs/factory/dishbee-plus-alignment-candidate.sql', /Check Dishbee Plus hosted baseline/);
assert.deepEqual(await plus(), { ...plusBefore, status: 'active', product_role: 'experience', parent_product_key: 'dishbee' }, 'exactly three fields change');
assert.equal(await plusRefs(), refsBefore, 'the three service links and the blueprint are unchanged');
const auditAfter = (await rows(audit))[0];
assert.deepEqual(auditAfter.product_gaps, auditBefore.product_gaps.filter(g => g.key !== 'dishbee-plus'));
for (const key of ['service_gaps', 'blueprint_gaps', 'entitlement_gaps', 'assigned_tenant_products', 'dishbee_connections']) assert.deepEqual(auditAfter[key], auditBefore[key]);
assert.equal(auditAfter.production_accepted, false);

// 2. WhatsApp channel privileges.
const source = await text('src/lib/whatsapp.functions.ts');
const channelSelect = source.match(/const channelSelect =\s*"([^"]+)"/)[1].split(',').map(c => c.trim());
const secrets = ['access_token', 'verify_token', 'app_secret'];
const safe = [...channelSelect, 'tenant_id', 'created_at'];
// Server code: a signed-in session never writes channels or names a credential; those go through the service role after a role check.
const flat = source.replace(/\s+/g, ' ');
assert.doesNotMatch(flat, /(?<!supabaseAdmin as any\)|admin|channels\(\)) ?\.from\("whatsapp_channels"\) ?\.(insert|update|upsert|delete)\(/);
const sessionReads = [...flat.matchAll(/\bdb ?\.from\("whatsapp_channels"\) ?\.select\(([^)]*)\)/g)].map(m => m[1]);
assert.equal(sessionReads.length, 3);
for (const read of sessionReads) {
  const columns = read === 'channelSelect' ? channelSelect : read.replace(/"/g, '').split(',').map(c => c.trim());
  for (const column of columns) assert.ok(safe.includes(column), 'session read of ' + column);
}
for (const fn of ['upsertChannel', 'inspectMetaChannel', 'setChannelMode', 'sendMessage']) {
  const body = source.slice(source.indexOf('export const ' + fn), source.indexOf('export const', source.indexOf('export const ' + fn) + 10) >>> 0 || undefined);
  assert.ok(body.indexOf('from("tenant_members")') > 0 && body.indexOf('from("tenant_members")') < body.indexOf('supabaseAdmin'), fn + ' checks the caller before using the service role');
}
const before2 = await discard(() => within('authenticated', ownerA, 'aal1', async () => {
  const leaked = await scalar('select access_token from whatsapp_channels');
  await db.exec("update whatsapp_channels set label='Changed from the browser'");
  return leaked;
}));
assert.equal(before2, secret('access'), 'before the change a workspace administrator session could read the credential and write the row');
await rehearse('docs/factory/whatsapp-channel-privileges-candidate.sql', /x^|did not narrow|Check WhatsApp/).catch(async error => {
  // The narrowing is idempotent by design, so a second run succeeds instead of stopping; everything else in rehearse() must still have held.
  if (!/Missing expected rejection/.test(String(error.message))) throw error;
  await db.exec('rollback');
  assert.equal(await elsewhere(), untouched);
});
assert.deepEqual((await rows("select column_name c from information_schema.column_privileges where table_schema='public' and table_name='whatsapp_channels' and grantee='authenticated' and privilege_type='SELECT' order by 1")).map(r => r.c), [...safe].sort(), 'signed-in users read exactly the safe columns');
assert.equal(await scalar("select count(*)::int from information_schema.column_privileges where table_schema='public' and table_name='whatsapp_channels' and grantee in ('authenticated','anon','PUBLIC') and privilege_type<>'SELECT'"), 0);
assert.equal(await acl('public.whatsapp_channels'), 'postgres=arwdDxtm/postgres,service_role=arwdDxtm/postgres');
assert.equal(await acl('public.whatsapp_channel_status'), 'authenticated=r/postgres,postgres=arwdDxtm/postgres,service_role=arwdDxtm/postgres');
assert.equal(await scalar("select relrowsecurity from pg_class where oid='public.whatsapp_channels'::regclass"), true);
assert.equal(await scalar("select count(*)::int from pg_policies where tablename='whatsapp_channels'"), 2);
const listSql = `select ${channelSelect.join(',')} from whatsapp_channels where tenant_id=$1 order by product_key, is_primary desc, created_at`;
await discard(async () => {
  await within('authenticated', ownerA, 'aal1', async () => {
    assert.equal((await rows(listSql, [A])).length, 1, 'the channel list still loads');
    assert.equal((await rows(listSql, [B])).length, 0, 'another tenant returns nothing');
    assert.equal((await rows('select id,label,product_key,scope_id,display_phone from whatsapp_channels where tenant_id=$1', [A])).length, 1);
    assert.deepEqual(await rows('select tenant_id from whatsapp_channel_status'), [{ tenant_id: A }]);
    for (const column of secrets) await refused(() => db.query('select ' + column + ' from whatsapp_channels'), /permission denied/);
    await refused(() => db.query('select * from whatsapp_channels'), /permission denied/);
    await refused(() => db.query("select id from whatsapp_channels where access_token like 'fixture%'"), /permission denied/);
    await refused(() => db.query("insert into whatsapp_channels(tenant_id,phone_number_id,access_token,verify_token,app_secret) values($1,'100000000009','x','y','z')", [A]), /permission denied/);
    await refused(() => db.exec("update whatsapp_channels set outbound_enabled=true"), /permission denied/);
    await refused(() => db.exec("update whatsapp_channel_status set outbound_enabled=true"), /permission denied/);
    await refused(() => db.exec('delete from whatsapp_channels'), /permission denied/);
  });
  for (const user of [agentA, stranger]) await within('authenticated', user, 'aal2', async () => {
    assert.equal((await rows(listSql, [A])).length, 0, 'only workspace owners and administrators see channels');
    assert.equal(await scalar('select count(*)::int from whatsapp_channel_status'), 0);
  });
  await within('authenticated', ownerB, 'aal1', async () => assert.deepEqual(await rows('select tenant_id from whatsapp_channels'), [{ tenant_id: B }]));
  await within('anon', null, 'aal1', async () => {
    await refused(() => db.query('select id from whatsapp_channels'), /permission denied/);
    await refused(() => db.query('select id from whatsapp_channel_status'), /permission denied/);
  });
  // The server's service role keeps credentials and writes: saving a number, changing its mode, verifying a webhook.
  await within('service_role', null, 'aal1', async () => {
    assert.equal(await scalar('select access_token from whatsapp_channels where tenant_id=$1', [A]), secret('access'));
    assert.equal(await scalar("select count(*)::int from whatsapp_channels where verify_token=$1", [secret('verify') + '100000000001']), 1);
    await db.query("update whatsapp_channels set inbound_enabled=true, updated_at=now() where tenant_id=$1", [A]);
    await db.query("insert into whatsapp_channels(tenant_id,phone_number_id,access_token,verify_token,app_secret) values($1,'100000000009','fixture','fixture-9','fixture')", [A]);
  });
});

// 3. Landlord instances: a verified platform administrator who is also an owner or administrator of the organisation.
const landlordAcl = () => scalar("select string_agg(a::text,',' order by a::text) from pg_proc p, unnest(p.proacl) a where p.oid=('public.'||$1)::regprocedure", [LANDLORD]);
const aclBefore = await landlordAcl();
await rehearse('docs/factory/landlord-instance-admin-candidate.sql', /Check landlord instance hosted baseline/);
assert.equal(await landlordAcl(), aclBefore); assert.equal(aclBefore, 'authenticated=X/postgres,postgres=X/postgres,service_role=X/postgres');
assert.equal(await scalar("select prosecdef and proconfig::text='{\"search_path=\\\"\\\"\"}' from pg_proc where oid=('public.'||$1)::regprocedure", [LANDLORD]), true);
const create = call("public.platform_create_landlord_instance('fixture-landlord','fleetora',$1,'Fixture landlord','gb')", [org]);
await discard(async () => {
  await within('anon', null, 'aal1', () => refused(create, /permission denied/));
  for (const [role, user, aal] of [['authenticated', landlordOwner, 'aal2'], ['authenticated', ownerA, 'aal2'], ['authenticated', stranger, 'aal2'], ['authenticated', adminOwner, 'aal1'], ['service_role', null, 'aal1']])
    await within(role, user, aal, () => refused(create, /Platform administrator required/));
  await within('authenticated', admin, 'aal2', () => refused(create, /Landlord instance access denied/));
  // As hosted today the catalogue identity still stops creation even for a fully authorised caller.
  await within('authenticated', adminOwner, 'aal2', () => refused(create, /Landlord product required/));
  assert.equal(await scalar('select count(*)::int from landlord_instances'), 0);
  await db.exec("update product_catalogue set product_role='landlord' where product_key='fleetora'");
  const id = await within('authenticated', adminOwner, 'aal2', create);
  assert.equal(await scalar('select status from landlord_instances where id=$1', [id]), 'draft', 'creation never activates');
});
assert.equal(await scalar("select product_role from product_catalogue where product_key='fleetora'"), 'product', 'the Fleetora identity is preserved');

// 4. Haccora service catalogue.
await rehearse('docs/factory/haccora-service-catalogue-candidate.sql', /Check Haccora catalogue hosted baseline/);
const present = (await rows("select service_key k from service_catalogue where service_key like 'haccora.%' order by 1")).map(r => r.k);
assert.deepEqual(present, ['analytics', 'allergens', 'core', 'document-ai', 'evidence', 'haccp', 'inspections', 'rag', 'sensors', 'traceability', 'training'].map(k => 'haccora.' + k).sort());
assert.equal(await scalar("select count(*)::int from service_dependencies where service_key like 'haccora.%'"), 14);
assert.equal(await scalar("select count(*)::int from service_dependencies d where d.service_key like 'haccora.%' and not exists(select 1 from service_catalogue s where s.service_key=d.depends_on_service_key)"), 0);
assert.deepEqual(await rows("select product_key p, count(*)::int n, bool_or(default_enabled) d, bool_or(required) r from product_services where service_key like 'haccora.%' group by 1 order by 1"),
  [{ p: 'dishbee', n: 1, d: false, r: false }, { p: 'haccora', n: 11, d: false, r: false }], 'every link is optional and off by default');
const reviewed = await text('supabase/migrations/20261004010000_haccora_saas_factory.sql');
for (const row of await rows("select service_key,name,description,family,owner_product_key,billable,provisioning_mode,status,implementation_status from service_catalogue where service_key like 'haccora.%'"))
  assert.ok(reviewed.includes(` ('${row.service_key}','${row.name}','${row.description}','${row.family}','${row.owner_product_key}',${row.billable},'${row.provisioning_mode}','${row.status}','${row.implementation_status}')`), row.service_key + ' matches the reviewed source');
for (const table of ['product_offer_catalogue', 'service_product_dependencies']) assert.equal(await scalar("select to_regclass('public.'||$1)", [table]), null);
await discard(async () => {
  // Enabling Haccora for a Dishbee tenant still stops, now at the Dishbee link service that was left out, and keeps nothing.
  await db.query("insert into tenant_products(tenant_id,product_key,status) values($1,'dishbee','requested')", [A]);
  await within('authenticated', admin, 'aal2', () => refused(call('public.platform_enable_haccora_for_dishbee($1,false)', [A]), /Unknown service/));
  assert.equal(await scalar("select (select count(*) from tenant_services)+(select count(*) from provisioning_jobs)+(select count(*) from tenant_products where product_key='haccora')"), 0);
  // A workspace administrator requesting one service gets it, with its requirement, as a request only.
  await within('authenticated', admin, 'aal2', () => scalar("select public.platform_set_tenant_service($1,'haccora.haccp',true,'{}'::jsonb)", [A]));
  assert.deepEqual(await rows("select service_key k,status s from tenant_services where tenant_id=$1 order by 1", [A]), [{ k: 'haccora.core', s: 'requested' }, { k: 'haccora.haccp', s: 'requested' }]);
  assert.equal(await scalar("select count(*)::int from tenant_services where tenant_id=$1", [B]), 0);
});

// 5. The scoped rollback refuses while anything is in use, and otherwise restores the starting state exactly.
const undo = await text('docs/factory/rollback/hosted-forward-0023-0026.rollback.sql');
await db.query("insert into tenant_services(tenant_id,service_key,status,source) values($1,'haccora.core','requested','manual')", [A]);
await assert.rejects(db.exec('begin;' + undo), /rollback refused/); await db.exec('rollback');
await db.exec("delete from tenant_services where service_key='haccora.core'");
await db.exec('begin;' + undo + '\ncommit;');
assert.equal(await state(), pristine, 'the scoped rollback restores the exact starting state');

console.log('PASS forward rehearsal 0023-0026: each candidate rolls back without trace and leaves everything it does not target identical; Dishbee Plus changes three fields only; signed-in sessions read safe channel columns for their own tenant and can neither read credentials nor write; visitors are denied; the service role keeps server operations; landlord creation needs a verified platform administrator who is an owner or administrator of the organisation; Haccora links are optional and off; the scoped rollback restores the starting state');
await db.close();
