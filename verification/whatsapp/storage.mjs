import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/postgres-js";

const options = {
  migrationsFolder: fileURLToPath(new URL("../../drizzle/migrations/", import.meta.url)),
};
const tracked = "84a95255faffd4bcf02821eaa4663ce74e48cb775d9d59502b669c4567023227";
const reviewed = "63a31eb3e5a9ab2c6e49959a57b7ceb76315fa87e1fe402dbad2eefe98c20d4f";
const project = "mqbmbzsadypjzirbfhja";

export class Refusal extends Error {}
function requireCheck(ok, reason) {
  if (!ok) throw new Refusal(reason);
}

// Rebuild the connection from checked parts. Never forward arbitrary URL options.
export function connection(raw) {
  requireCheck(raw, "Missing protected migration URL");
  const u = new URL(raw);
  const user = decodeURIComponent(u.username);
  const direct = u.hostname === "db." + project + ".supabase.co";
  const pool =
    /^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(u.hostname) && user.endsWith("." + project);
  requireCheck(
    (direct || pool) &&
      ["postgres:", "postgresql:"].includes(u.protocol) &&
      (!u.port || u.port === "5432") &&
      u.pathname === "/postgres" &&
      !u.hash &&
      ["", "?sslmode=verify-full"].includes(u.search) &&
      user &&
      u.password,
    "Expected Omniqora direct or session endpoint with verified TLS",
  );
  return {
    host: u.hostname,
    port: 5432,
    database: "postgres",
    user,
    password: decodeURIComponent(u.password),
    ssl: { rejectUnauthorized: true, servername: u.hostname },
    max: 1,
    connect_timeout: 12,
    onnotice: () => {},
  };
}
function verifiedFiles() {
  const files = readMigrationFiles(options);
  const entries = files.map((m) => [m.hash, m.folderMillis]);
  requireCheck(
    entries.length === 43 &&
      createHash("sha256").update(JSON.stringify(entries)).digest("hex") === "334ea7982b08fc4825193058c5ec87befd016d2cc1bb0fef89ad416cd8f888a8" &&
      createHash("sha256").update(JSON.stringify(entries.slice(0,42))).digest("hex") === "ed0f552eb7250c43497ff6a465aa2c8aea43465d2a830a614e6b2d16e94e2698" &&
      createHash("sha256").update(JSON.stringify(entries.slice(0,41))).digest("hex") === "7fbd1245d90bc8b9190d9e1d66870023d4f88e5b425b57c5570c7e3489f7f167" &&
      createHash("sha256").update(JSON.stringify(entries.slice(0,40))).digest("hex") === tracked &&
      createHash("sha256").update(JSON.stringify(entries.slice(0, 36))).digest("hex") === reviewed,
    "The reviewed migration chain changed",
  );
  return files;
}
export function inventory() {
  return verifiedFiles().map((m) => [m.hash, m.folderMillis]);
}
async function ledger(tx) {
  const rows = await tx.execute(
    sql`select hash,created_at from drizzle.__drizzle_migrations order by created_at`,
  );
  const source = inventory();
  requireCheck(
    rows.length >= 35 && rows.length <= source.length &&
      rows.every(
        (r, i) => r.hash === source[i][0] && String(r.created_at) === String(source[i][1]),
      ),
    "Unexpected Drizzle history",
  );
  return rows.length;
}
async function inert(tx) {
  const [r] = await tx.execute(sql`
    select count(*)=1 as ok from public.tenants t
    join public.tenant_products p on p.tenant_id=t.id
    join public.product_connections c on c.tenant_id=t.id and c.product_key=p.product_key
    where t.id='02ea0c9b-e50f-4cef-b59e-13fbdd27027a' and t.slug='motoresq' and t.status='draft' and p.product_key='all-road-aid'
      and p.status='requested' and p.launch_status='draft' and p.activated_at is null
      and c.status='disabled' and c.metadata->>'connectProduct'='motoresq'
      and c.base_url='https://motoresq.co.uk' and c.external_tenant_id='dcrdsarvdlqfcicgwymq'
      and c.credential_hash is null and c.last_verified_at is null and cardinality(c.capabilities)=0
      and public.connect_authorised(t.id,'motoresq',c.external_tenant_id,'whatsapp.service') is false
      and public.connect_authorised(t.id,'motoresq',c.external_tenant_id,'communication_event') is false`);
  requireCheck(r.ok, "Draft MotoResQ connection or authority mismatch");
}
async function installed(tx) {
  const [r] = await tx.execute(sql`
    select count(*)=6 and bool_and(c.relrowsecurity
      and has_table_privilege(u.name,c.oid,'select')=(u.name='service_role')
      and has_table_privilege(u.name,c.oid,'insert')=(u.name='service_role' and c.relname='whatsapp_pilot_state')
      and has_table_privilege(u.name,c.oid,'update')=(u.name='service_role' and c.relname='whatsapp_pilot_state')
      and not has_table_privilege(u.name,c.oid,'delete,truncate,references,trigger')
      and has_function_privilege(u.name,'public.connect_service_append'::regproc::oid,'execute')=(u.name='service_role'))
      and not exists(select from public.connect_service_journal)
      and not exists(select from public.whatsapp_pilot_state) as ok
    from pg_class c cross join (values ('anon'),('authenticated'),('service_role')) u(name)
    where c.oid in ('public.whatsapp_pilot_state'::regclass,'public.connect_service_journal'::regclass)`);
  requireCheck(r.ok, "Unexpected rows, RLS or grants");
}
export async function run(client, mode) {
  requireCheck(["check", "apply"].includes(mode), "Invalid operation");
  return drizzle(client).transaction(async (tx) => {
    if (mode === "check") await tx.execute(sql`set transaction read only`);
    await tx.execute(sql`set local lock_timeout='4s'`);
    await tx.execute(sql`set local statement_timeout='15s'`);
    await tx.execute(sql`set local search_path=pg_catalog,public,pg_temp`);
    if (mode === "apply")
      await tx.execute(sql`lock table drizzle.__drizzle_migrations in exclusive mode`);
    const count = await ledger(tx);
    await inert(tx);
    if (count >= 36) {
      await installed(tx);
      return "0035 already installed and empty. No change.";
    }
    const [r] = await tx.execute(sql`
      select to_regclass('public.connect_service_journal') is null
      and to_regclass('public.whatsapp_pilot_state') is null
      and not exists(select from pg_proc where pronamespace='public'::regnamespace
        and proname='connect_service_append') as ok`);
    requireCheck(r.ok, "Untracked WhatsApp objects");
    if (mode === "check") return "0034 verified. Only 0035 is in scope. Read only.";
    // The pinned driver uses a savepoint for the nested Drizzle migrator.
    // Postconditions and ledger writes share the outer transaction.
    // The standard folder migrator would also install Growth. Pass the exact
    // pinned prefix to the same Drizzle adapter and never replay later SQL.
    await tx.dialect.migrate(verifiedFiles().slice(0, 36), tx.session, options);
    requireCheck((await ledger(tx)) === 36, "Missing 0035 ledger entry");
    await installed(tx);
    await inert(tx);
    return "0035 installed. Empty private tables verified. MotoResQ still disabled.";
  });
}
