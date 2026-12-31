import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
const sql = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
test("MealDeck requires explicit review and both rights on one verified connection", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
 create role anon; create role authenticated; create role service_role;
 create table sales_sequence_actions(id int);
 create table tenants(id uuid primary key,status text);
 create table tenant_services(tenant_id uuid,service_key text,status text,valid_from timestamptz,valid_until timestamptz);
 create table tenant_products(tenant_id uuid,product_key text,status text,external_tenant_id text);
 create table product_connections(tenant_id uuid,product_key text,metadata jsonb,external_tenant_id text,credential_expires_at timestamptz,status text,last_verified_at timestamptz,capabilities text[]);
 insert into tenants values(gen_random_uuid(),'active');
 insert into tenant_services select id,'omniqora.connect','active',now(),null from tenants;
 insert into tenant_products select id,'dishbee','active','test' from tenants;
 `);
  await db.exec(sql("../../drizzle/migrations/0008_connect_binding_scope.sql"));
  const patch = sql("./mealdeck-authority.sql");
  await assert.rejects(db.exec(patch), /0035/);
  await db.exec(sql("../../drizzle/migrations/0035_whatsapp_rehearsal_storage.sql"));
  await db.exec(
    `insert into product_connections select id,'dishbee','{"connectProduct":"mealdeck"}','test',null,'connected',now(),array['communication_event','whatsapp.service','other'] from tenants`,
  );
  const allowed = async (cap = "whatsapp.service", product = "mealdeck", external = "test") =>
    (
      await db.query("select connect_authorised(id,$1,$2,$3) as ok from tenants", [
        product,
        external,
        cap,
      ])
    ).rows[0].ok;
  assert.equal(await allowed(), false);
  await db.exec(patch);
  assert.equal(await allowed(), false);
  assert.equal(await allowed("communication_event"), true);
  await db.exec(
    `update product_connections set metadata=metadata||'{"mealDeckWhatsAppReviewed":true}'::jsonb`,
  );
  assert.equal(await allowed(), true);
  assert.equal(await allowed("other"), false);
  assert.equal(await allowed("whatsapp.service", "epos"), false);
  assert.equal(await allowed("whatsapp.service", "mealdeck", "wrong"), false);
  const append = `select connect_service_append(id,'mealdeck','test','luton','test-binding',repeat('a',64),gen_random_uuid(),0,gen_random_uuid(),repeat('b',64),'enquiry','{"stage":"enquiry"}',5) as rev from tenants`;
  assert.equal((await db.query(append)).rows[0].rev, 1);
  for (const mutation of [
    "status='disabled'",
    "credential_expires_at=now()",
    "last_verified_at=null",
    "capabilities=array['communication_event']",
    "capabilities=array['whatsapp.service']",
    "metadata='{}'",
  ]) {
    await db.exec("begin;update product_connections set " + mutation);
    assert.equal(await allowed(), false);
    await assert.rejects(db.query(append), /Service denied/);
    await db.exec("rollback");
  }
  await assert.rejects(db.exec(patch), /drift/);
  assert.equal(
    (await db.query("select count(*)::int as n from connect_service_journal")).rows[0].n,
    1,
  );
});
