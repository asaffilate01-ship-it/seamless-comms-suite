// Disposable PostgreSQL only. No database URL or hosted client is accepted.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const file = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const db = new PGlite();
const sql = (s) => db.exec(s);
const scalar = async (q) => Object.values((await db.query(q)).rows[0])[0];
const id = (i) =>
  "'00000000-0000-4000-8000-" + String(i).padStart(12, "0") + "'";
const reject = async (q, reason) => {
  await sql("SAVEPOINT attempt");
  await assert.rejects(sql(q), reason);
  await sql("ROLLBACK TO attempt; RELEASE attempt");
};
try {
  await sql(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'select current_setting(''demo.actor'')::uuid';
CREATE TABLE tenants(id uuid primary key);
CREATE TABLE tenant_members(tenant_id uuid,user_id uuid,role text);
CREATE TABLE tenant_products(tenant_id uuid,product_key text,status text);
CREATE TABLE tenant_locations(id uuid primary key);
CREATE TABLE tenant_brands(id uuid primary key);
CREATE TABLE product_catalogue(product_key text primary key);
CREATE TABLE provider_catalogue(provider_key text primary key);
CREATE TABLE integration_provider_catalogue(provider_key text primary key);
CREATE FUNCTION get_fleetora_migration_readiness(uuid,text) RETURNS boolean LANGUAGE sql AS 'select false';
CREATE FUNCTION has_tenant_entitlement(uuid,text) RETURNS boolean LANGUAGE sql AS $$select $1=${id(1)} and $2 IN ('omniqora.dispatch','omniqora.delivery-broker')$$;
CREATE FUNCTION can_write(uuid,uuid) RETURNS boolean LANGUAGE sql AS $$select $1=${id(1)} and $2=${id(3)}$$;
CREATE FUNCTION is_platform_admin(uuid) RETURNS boolean LANGUAGE sql AS 'select false';
INSERT INTO tenants VALUES(${id(1)}),(${id(2)});
INSERT INTO tenant_members VALUES(${id(1)},${id(3)},'admin'),(${id(1)},${id(4)},'viewer');
INSERT INTO tenant_products VALUES(${id(1)},'pilot','active');
INSERT INTO product_catalogue VALUES ('pilot'),('other');
SET demo.actor=${id(3)};
BEGIN;`);
  await sql(file("../../drizzle/migrations/0031_dispatch_foundation.sql"));
  await sql("COMMIT;BEGIN");
  const candidate = file("./foundation.candidate.sql");
  await sql(candidate);
  await sql(file("./assignment.candidate.sql"));
  const tables = [...candidate.matchAll(/CREATE TABLE public\.(\w+)/g)].map(
    (m) => m[1],
  );
  assert.equal(tables.length, 28);
  for (const name of tables)
    assert(
      await scalar(
        `select relrowsecurity AND NOT has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE') AND NOT has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE') from pg_class where oid='public.${name}'::regclass`,
      ),
      name,
    );
  await reject(candidate, /already exists/);
  await sql(`INSERT INTO dispatch_jobs(id,tenant_id,product_key,job_type,required_skills,capacity_demand,required_vehicle_types) VALUES(${id(5)},${id(1)},'pilot','delivery','{cold}',2,'{van}');
INSERT INTO dispatch_agents(id,tenant_id,product_key,name,skills,capacity,status) VALUES
(${id(6)},${id(1)},'pilot','one','{cold}',2,'available'),(${id(7)},${id(2)},'pilot','two','{cold}',2,'available'),
(${id(8)},${id(1)},'other','three','{cold}',2,'available'),(${id(9)},${id(1)},'pilot','four','{}',1,'available');
INSERT INTO dispatch_vehicles(id,tenant_id,product_key,vehicle_type,capacity) VALUES(${id(10)},${id(1)},'pilot','van',2);`);
  const assign = (a = 6, v = 10) =>
    `select dispatch_assign_job(${id(5)},${id(a)},${id(v)})`;
  await reject(assign(), /not assignable/);
  await sql(
    `insert into dispatch_job_stops(job_id,tenant_id,position,stop_kind,latitude,longitude) values(${id(5)},${id(1)},0,'service',0,0);set demo.actor=${id(4)}`,
  );
  await reject(assign(), /access denied/);
  await sql(`set demo.actor=${id(3)}`);
  for (const n of [7, 8, 9]) await reject(assign(n), /eligible agent/);
  await reject(assign(6, 11), /eligible vehicle/);
  assert.equal(
    await scalar(`select status from dispatch_agents where id=${id(6)}`),
    "available",
  );
  await sql(assign());
  await reject(assign(), /not assignable/);
  assert.equal(await scalar("select status from dispatch_jobs"), "assigned");
  const legacy = file(
    "../../supabase/migrations/20261002130000_commerce_marketplace_v2.sql",
  );
  await sql(
    legacy.slice(
      legacy.indexOf(
        "CREATE OR REPLACE FUNCTION public.marketplace_create_order",
      ),
      legacy.indexOf("CREATE OR REPLACE FUNCTION public.booking_create"),
    ),
  );
  await sql(`insert into marketplace_vendors(id,tenant_id,product_key,name,vendor_key,commission_bps) values(${id(12)},${id(1)},'pilot','Demo','demo',1250);
insert into marketplace_listings(id,tenant_id,product_key,vendor_id,title,price_minor) values(${id(13)},${id(1)},'pilot',${id(12)},'Item',1000);`);
  const order = `select marketplace_create_order(${id(1)},'pilot','test','[{"listingId":"${id(13).slice(1, -1)}","quantity":2}]','reference-1')`;
  assert.equal(await scalar(order), await scalar(order));
  assert.deepEqual(
    (
      await db.query(
        "select gross_minor::int,commission_minor::int,net_minor::int from marketplace_vendor_settlements",
      )
    ).rows,
    [{ gross_minor: 2000, commission_minor: 250, net_minor: 1750 }],
  );
  await sql(file("./quote.candidate.sql"));
  await sql(`INSERT INTO integration_provider_catalogue VALUES('one'),('two');
INSERT INTO tenant_locations VALUES(${id(19)});
INSERT INTO delivery_provider_accounts(id,tenant_id,product_key,location_id,provider_key,enabled) VALUES
(${id(14)},${id(1)},'pilot',null,'one',true),(${id(15)},${id(1)},'pilot',${id(19)},'two',true);
INSERT INTO delivery_quote_requests(id,tenant_id,product_key,external_order_ref,pickup,dropoff,status)
VALUES(${id(16)},${id(1)},'pilot','test','{}','{}','quoted');
INSERT INTO delivery_routing_policies(tenant_id,product_key,max_delivery_eta_minutes,max_provider_cost_minor) VALUES(${id(1)},'pilot',30,500);
INSERT INTO delivery_quotes(id,tenant_id,request_id,provider_account_id,provider_key,provider_quote_ref,price_minor,delivery_eta_minutes,expires_at) VALUES
(${id(17)},${id(1)},${id(16)},${id(14)},'one','valid',400,20,now()+interval '5 min'),
(${id(18)},${id(1)},${id(16)},${id(15)},'two','wrong-site',10,10,null),
(${id(20)},${id(1)},${id(16)},${id(14)},'one','expired',5,2,now()-interval '1 min'),
(${id(21)},${id(1)},${id(16)},${id(14)},'one','unknown-eta',1,null,null),
(${id(22)},${id(1)},${id(16)},${id(14)},'one','slow',1,65,null),
(${id(23)},${id(1)},${id(16)},${id(14)},'one','expensive',550,2,null);`);
  const selectQuote = `select delivery_select_best_quote(${id(16)})`;
  assert.equal(await scalar(selectQuote), id(17).slice(1, -1));
  await sql(
    `update delivery_provider_accounts set enabled=false where id=${id(14)}`,
  );
  await reject(selectQuote, /No eligible delivery quote/);
  await sql("update delivery_quote_requests set status='booked'");
  await reject(selectQuote, /not open for selection/);
  assert.equal(
    await scalar("select count(*)::int from delivery_broker_jobs"),
    0,
  );
  await sql("ROLLBACK");
  assert.equal(
    await scalar("select to_regclass('public.marketplace_orders')"),
    null,
  );
  assert.equal(await scalar("select count(*)::int from dispatch_jobs"), 0);
  console.log(
    "PASS: isolated 0031, 28 protected tables, collision rejection, scoped assignment, rollback, order retry commission split and quote selection",
  );
} catch (e) {
  console.error(e.message, e.detail, e.where);
  process.exitCode = 1;
} finally {
  await db.close();
}
