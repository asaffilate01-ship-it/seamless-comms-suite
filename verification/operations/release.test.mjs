import postgres from "postgres";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
if (process.env.OPS_DISPOSABLE !== "1")
  throw Error("Requires disposable PostgreSQL");
const pool = postgres({
  host: "127.0.0.1",
  port: 55438,
  database: "omniqora_ops_test",
  username: "postgres",
  password: "fixture-only",
  ssl: false,
  max: 10,
  onnotice: () => {},
});

import { inventory } from "../whatsapp/storage.mjs";
import { authorise, release } from "./release.mjs";

const env = {
  GITHUB_REPOSITORY: "asaffilate01-ship-it/seamless-comms-suite",
  GITHUB_REF: "refs/heads/main",
  GITHUB_EVENT_NAME: "workflow_dispatch",
  GITHUB_RUN_ATTEMPT: "1",
  MODE: "apply",
  BACKUP_CONFIRMED: "true",
  CONFIRM: "APPLY-OMNIQORA-0040-0042",
};
for (const key of Object.keys(env))
  assert.throws(() => authorise({ ...env, [key]: "invalid" }));
assert.equal(authorise(env), "apply");
assert.equal(
  authorise({ ...env, MODE: "check", CONFIRM: "", BACKUP_CONFIRMED: "false" }),
  "check",
);

const source = inventory();
const check = () => release(pool, "check");
const apply = () => release(pool, "apply");
const seed = async (index) => {
  const [hash, time] = source[index];
  await pool`insert into drizzle.__drizzle_migrations(hash,created_at) values(${hash},${time})`;
};
try {
  const [fixture] =
    await pool`select current_database()='omniqora_ops_test' and to_regclass('public.tenants') is null and to_regnamespace('drizzle') is null as ok`;
  assert.equal(fixture.ok, true);
  await pool.unsafe(` CREATE ROLE authenticated;CREATE ROLE anon;CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$select current_setting('fixture.actor')::uuid$$;
 CREATE TABLE tenants(id uuid primary key);
 CREATE TABLE tenant_members(tenant_id uuid,user_id uuid,role text);
 CREATE TABLE tenant_products(tenant_id uuid,product_key text,status text);
 CREATE TABLE tenant_brands(id uuid primary key);CREATE TABLE tenant_locations(id uuid primary key,tenant_id uuid);
 CREATE TABLE integration_provider_catalogue(provider_key text primary key,display_name text,provider_family text,status text);
 CREATE TABLE product_catalogue(product_key text primary key);

 CREATE FUNCTION has_tenant_entitlement(uuid,text) RETURNS boolean LANGUAGE sql AS 'select false';
 CREATE ROLE service_role;
 CREATE FUNCTION get_fleetora_migration_readiness(uuid,text) RETURNS boolean LANGUAGE sql AS 'select false';
 CREATE SCHEMA drizzle;
 CREATE TABLE drizzle.__drizzle_migrations(id serial primary key,hash text not null,created_at bigint);
 `);
  const install = async (name) => {
    const migration = await readFile(
      new URL("../../drizzle/migrations/" + name + ".sql", import.meta.url),
      "utf8",
    );
    await pool.begin((tx) => tx.unsafe(migration));
  };
  await install("0031_dispatch_foundation");
  for (let i = 0; i < 40; i++) await seed(i);
  assert.deepEqual(await check(), { before: 40, after: 40 });
  await pool`update drizzle.__drizzle_migrations set hash='drift' where id=1`;
  await assert.rejects(apply(), /history/);
  await pool`update drizzle.__drizzle_migrations set hash=${source[0][0]} where id=1`;
  await pool`create table marketplace_vendors(id int)`;
  await assert.rejects(apply(), /objects/);
  await pool`drop table marketplace_vendors`;
  await pool`create index dispatch_member_once on tenants(id)`;
  await assert.rejects(
    apply(),
    (e) => e.cause?.code === "42P07" || e.code === "42P07",
  );
  assert.deepEqual(await check(), { before: 40, after: 40 });
  await pool`drop index dispatch_member_once`;
  await pool`create index broker_requests_scope on tenants(id)`;
  await assert.rejects(
    apply(),
    (e) => e.cause?.code === "42P07" || e.code === "42P07",
  );
  assert.deepEqual(await check(), { before: 40, after: 40 });
  await pool`drop index broker_requests_scope`;
  const resume = Number(process.env.RESUME_0040 || 0);
  if (resume >= 1) {
    await install("0040_marketplace_operations");
    await seed(40);
    assert.deepEqual(await check(), { before: 41, after: 41 });
  }
  if (resume === 2) {
    await install("0041_dispatch_field");
    await seed(41);
    assert.deepEqual(await check(), { before: 42, after: 42 });
  }
  const pair = await Promise.all([apply(), apply()]);
  assert.deepEqual(pair.map((r) => r.before).sort(), [40 + resume, 43]);
  assert.deepEqual(await check(), { before: 43, after: 43 });
  await pool`grant execute on function delivery_select_best_quote(uuid) to authenticated`;
  await assert.rejects(check(), /permissions/);
  await pool`revoke execute on function delivery_select_best_quote(uuid) from authenticated`;
  await pool`grant select on dispatch_field_events to anon`;
  await assert.rejects(check(), /permissions/);
  await pool`revoke select on dispatch_field_events from anon`;
  await pool`revoke execute on function public.field_desk(uuid,text,jsonb) from authenticated`;
  await assert.rejects(apply(), /permissions/);
  console.log(
    "Release guards, drift, rollback, concurrent installation, replay and access checks passed",
  );
} finally {
  await pool.end();
}
