import { test } from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { connection, inventory, run } from "./storage.mjs";
import { readFileSync } from "node:fs";

test("fixed endpoint, TLS, project and transport", () => {
  const url = "postgresql://tester:fixture@db.mqbmbzsadypjzirbfhja.supabase.co:5432/postgres";
  assert.equal(connection(url).ssl.rejectUnauthorized, true);
  for (const v of [
    "",
    url + "?sslmode=disable",
    url.replace("5432", "6543"),
    url.replace("mqbm", "other"),
    url.replace(".co:", ".co.invalid:"),
  ])
    assert.throws(() => connection(v));
});

// A local database with a fixture ledger, never a hosted schema or credentials.
test("tracked 0035 is atomic, inert and serialised on PostgreSQL", async () => {
  const db = postgres({
    host: "127.0.0.1",
    port: 56433,
    database: "oq_wa_fixture",
    user: "postgres",
    password: process.env.FIXTURE_PASSWORD,
    ssl: false,
    onnotice: () => {},
  });
  try {
    await db.unsafe(`
 create role anon;create role authenticated;create role service_role bypassrls;
 create schema drizzle;create table drizzle.__drizzle_migrations(id serial primary key,hash text not null,created_at bigint);
 create table tenants(id uuid primary key,slug text,status text);
 create table tenant_products(tenant_id uuid,product_key text,status text,launch_status text,activated_at timestamptz,external_tenant_id text);
 create table product_connections(tenant_id uuid,product_key text,status text,metadata jsonb,base_url text,external_tenant_id text,credential_hash text,last_verified_at timestamptz,capabilities text[],credential_expires_at timestamptz);
 create table tenant_services(tenant_id uuid,service_key text,status text,valid_from timestamptz,valid_until timestamptz);
 create table sales_sequence_actions(id int);
 alter default privileges in schema public grant all on tables to anon,authenticated,service_role;`);
    await db.begin(async (tx) => {
      await tx.unsafe(readFileSync("drizzle/migrations/0008_connect_binding_scope.sql", "utf8"));
    });
    await db.unsafe(`
 insert into tenants values('02ea0c9b-e50f-4cef-b59e-13fbdd27027a','motoresq','draft');
 insert into tenant_products select id,'all-road-aid','requested','draft',null,null from tenants;
 insert into product_connections select id,'all-road-aid','disabled','{"connectProduct":"motoresq"}','https://motoresq.co.uk','dcrdsarvdlqfcicgwymq',null,null,'{}',null from tenants;`);
    for (const [hash, time] of inventory().slice(0, 35))
      await db`insert into drizzle.__drizzle_migrations(hash,created_at) values(${hash},${time})`;
    assert.match(await run(db, "check"), /Only 0035/);
    await db`update drizzle.__drizzle_migrations set hash='drift' where id=7`;
    await assert.rejects(run(db, "apply"), /history/);
    await db`update drizzle.__drizzle_migrations set hash=${inventory()[6][0]} where id=7`;
    await db`update product_connections set status='connected'`;
    await assert.rejects(run(db, "apply"), /authority mismatch/);
    await db`update product_connections set status='disabled'`;
    await db`create table whatsapp_pilot_state (id int)`;
    await assert.rejects(run(db, "apply"), /Untracked/);
    await db`drop table whatsapp_pilot_state`;
    // Simulate an inherited grant which survives the migration's explicit REVOKE.
    await db.unsafe(
      "create role extra;grant extra to authenticated;alter default privileges in schema public grant select on tables to extra;",
    );
    await assert.rejects(run(db, "apply"), /RLS or grants/);
    assert.equal((await db`select to_regclass('public.connect_service_journal') as x`)[0].x, null);
    assert.match(await run(db, "check"), /Only 0035/);
    await db.unsafe(
      "alter default privileges in schema public revoke select on tables from extra;",
    );
    const results = await Promise.all([run(db, "apply"), run(db, "apply")]);
    assert.equal(results.filter((x) => x.includes("already")).length, 1);
    assert.match(await run(db, "check"), /already/);
    assert.equal((await db`select count(*)::int as n from drizzle.__drizzle_migrations`)[0].n, 36);
    await assert.rejects(
      db`select connect_service_append(id,'motoresq','dcrdsarvdlqfcicgwymq','recovery-uk','test',repeat('a',64),gen_random_uuid(),0,gen_random_uuid(),repeat('b',64),'human','{"stage":"staff"}',1) from tenants`,
      /Service denied/,
    );
    // Only simulate later ledger receipts in this isolated fixture. No Growth or Marketplace SQL runs.
    const tail = inventory().slice(36);
    assert.equal(tail.length, 7);
    for (const [hash, time] of tail) {
      await db`insert into drizzle.__drizzle_migrations(hash,created_at) values(${hash},${time})`;
      assert.match(await run(db, "check"), /already/);
    }
    assert.match(await run(db, "apply"), /already/);
    await db`update drizzle.__drizzle_migrations set hash='drift' where created_at=${tail.at(-1)[1]}`;
    await assert.rejects(run(db, "check"), /history/);
    await db`delete from drizzle.__drizzle_migrations where created_at>=${tail[0][1]}`;
    // Test the real scope predicate against an isolated eligible sender, then undo it.
    await db.begin(async (tx) => {
      await tx.unsafe(`
     update tenants set status='active';
     update tenant_products set status='active',external_tenant_id='dcrdsarvdlqfcicgwymq';
     update product_connections set status='connected',last_verified_at=now(),capabilities=array['communication_event','whatsapp.service'];
     insert into tenant_services select id,'omniqora.connect','active',now(),null from tenants;
   `);
      const [row] = await tx`select id from tenants`;
      const event = crypto.randomUUID(),
        session = crypto.randomUUID();
      await tx`set local role service_role`;
      const record = async () =>
        (
          await tx`select connect_service_append(${row.id},'motoresq','dcrdsarvdlqfcicgwymq','recovery-uk','test',repeat('a',64),${session},0,${event},repeat('b',64),'human','{"stage":"staff"}',1) as revision`
        )[0].revision;
      assert.equal(await record(), 1);
      assert.equal(await record(), -1);
      await tx.rollback();
    });
    assert.match(await run(db, "check"), /already/);
  } finally {
    await db.end();
  }
});
