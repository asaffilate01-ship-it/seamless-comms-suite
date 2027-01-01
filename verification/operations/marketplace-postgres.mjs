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
});
const id = (i) => "00000000-0000-4000-8000-" + String(i).padStart(12, "0");
const migration = await readFile(
  new URL(
    "../../drizzle/migrations/0040_marketplace_operations.sql",
    import.meta.url,
  ),
  "utf8",
);
const one = async (q) => Object.values((await pool.unsafe(q))[0])[0];
try {
  assert.equal(await one("select current_database()"), "omniqora_ops_test");
  assert.equal(await one("select to_regclass('public.tenants')"), null);
  await pool.unsafe(`
 CREATE ROLE authenticated;CREATE ROLE anon;CREATE SCHEMA auth;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$select current_setting('fixture.actor')::uuid$$;
 CREATE TABLE tenants(id uuid primary key);
 CREATE TABLE tenant_members(tenant_id uuid,user_id uuid,role text);
 CREATE TABLE tenant_products(tenant_id uuid,product_key text,status text);
 CREATE TABLE tenant_brands(id uuid primary key);CREATE TABLE tenant_locations(id uuid primary key);
 CREATE TABLE product_catalogue(product_key text primary key);
 CREATE FUNCTION has_tenant_entitlement(uuid,text) RETURNS boolean LANGUAGE sql AS $$select $1<>'${id(9)}' AND $2='omniqora.marketplace'$$;
 INSERT INTO tenants VALUES('${id(1)}'),('${id(2)}'),('${id(9)}');
 INSERT INTO tenant_members VALUES('${id(1)}','${id(3)}','admin'),('${id(1)}','${id(4)}','viewer'),('${id(1)}','${id(5)}','agent'),('${id(9)}','${id(3)}','admin');
 INSERT INTO product_catalogue VALUES('pilot'),('other'),('paused');
 INSERT INTO tenant_products VALUES('${id(1)}','pilot','active'),('${id(1)}','other','active'),('${id(1)}','paused','suspended'),('${id(2)}','pilot','active'),('${id(9)}','pilot','active');
 `);
  const install = () => pool.begin((tx) => tx.unsafe(migration));
  await install();
  await assert.rejects(install(), /already exists/);
  const call = (action, input = {}, actor = 3, tenant = 1, product = "pilot") =>
    pool.begin(async (tx) => {
      await tx.unsafe("set local role authenticated");
      await tx`select set_config('fixture.actor',${id(actor)},true)`;
      return (
        await tx`select public.marketplace_desk(${id(tenant)},${product},${action},${tx.json(input)}) result`
      )[0].result;
    });
  for (const args of [
    [4, 1],
    [3, 2],
    [3, 9],
    [3, 1, "paused"],
  ])
    await assert.rejects(call("read", {}, ...args), /access denied/);
  await assert.rejects(call("vendor", {}, 5), /Administrator required/);
  assert.equal(
    await one(
      "select has_function_privilege('anon','public.marketplace_desk(uuid,text,text,jsonb)','EXECUTE')",
    ),
    false,
  );
  for (const [, t] of migration.matchAll(/CREATE TABLE public\.(\w+)/g)) {
    assert(
      await one(
        `select relrowsecurity and not has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE') and not has_table_privilege('anon',oid,'SELECT,INSERT,UPDATE,DELETE') from pg_class where oid='public.${t}'::regclass`,
      ),
    );
  }
  const vendor = await call("vendor", {
    name: "Demo",
    vendorKey: "test",
    commissionBps: 1250,
  });
  const second = await call("vendor", {
    name: "Second",
    vendorKey: "second",
    commissionBps: 0,
  });
  const stock = {
    name: "Item",
    externalRef: "stock1",
    locationName: "Depot",
    quantity: 1,
  };
  const item = await call("stock", stock);
  await assert.rejects(
    call("stock", { ...stock, locationName: "Uncommitted" }),
    /duplicate key/,
  );
  const overview = await call("read");
  assert.equal(overview.stockLocations.length, 1);
  assert.equal(
    await one("select count(*)::int from inventory_stock_locations"),
    1,
  );
  const listing = {
    title: "Product",
    vendorId: vendor.id,
    inventoryItemId: item.id,
    stockLocationId: overview.stockLocations[0].id,
    trackInventory: true,
    priceMinor: 2000,
    currency: "GBP",
  };
  await assert.rejects(
    call("listing", listing, 3, 1, "other"),
    /Invalid listing/,
  );
  const first = await call("listing", listing);
  const extra = await call("listing", {
    title: "Extra",
    vendorId: second.id,
    priceMinor: 125,
    currency: "GBP",
  });
  const order = {
    buyerRef: "demo",
    idempotencyKey: "pilot-order-1",
    items: [
      {
        listingId: first.id,
        quantity: 1,
        expectedMinor: 2000,
        currency: "GBP",
      },
      { listingId: extra.id, quantity: 2, expectedMinor: 125, currency: "GBP" },
    ],
  };
  const changed = structuredClone(order);
  changed.items[0].expectedMinor = 123;
  await assert.rejects(call("order", changed, 5), /Listing unavailable/);
  assert.equal(await one("select count(*)::int from marketplace_orders"), 0);
  const outcomes = await Promise.all(
    Array.from({ length: 8 }, () => call("order", order, 5)),
  );
  assert.equal(new Set(outcomes.map((x) => x.id)).size, 1);
  assert.equal(outcomes.filter((x) => !x.replayed).length, 1);
  await assert.rejects(
    call("order", { ...order, buyerRef: "different" }),
    /reference conflict/,
  );
  const snapshot = await call("read");
  assert.equal(snapshot.orders.length, 1);
  assert.equal(snapshot.orders[0].total_minor, 2250);
  assert.deepEqual(
    snapshot.orders[0].settlements
      .map((x) => x.net_minor)
      .sort((a, b) => a - b),
    [250, 1750],
  );
  assert.equal(snapshot.stockLocations[0].available, 0);
  assert.equal((await call("read", {}, 3, 1, "other")).orders.length, 0);
  const cancel = { orderId: outcomes[0].id };
  await assert.rejects(call("cancel", cancel, 5), /Administrator required/);
  const cancellations = await Promise.all([
    call("cancel", cancel),
    call("cancel", cancel),
  ]);
  assert.equal(cancellations.filter((x) => !x.replayed).length, 1);
  assert.equal((await call("read")).stockLocations[0].available, 1);
  assert.equal(
    await one(
      "select count(*)::int from marketplace_vendor_settlements where status='reversed'",
    ),
    2,
  );
  const race = await Promise.allSettled(
    Array.from({ length: 8 }, (_, i) =>
      call("order", { ...order, idempotencyKey: "different-" + i }),
    ),
  );
  assert.equal(race.filter((x) => x.status === "fulfilled").length, 1);
  for (const r of race)
    if (r.status === "rejected")
      assert.match(r.reason.message, /Insufficient stock/);
  assert.equal(await one("select count(*)::int from marketplace_orders"), 2);
  assert.equal(
    await one(
      "select count(*)::int from marketplace_order_events where action='order'",
    ),
    2,
  );
  assert.equal(
    await one("select reserved::int from inventory_stock_balances"),
    1,
  );
  const winner = race.find((x) => x.status === "fulfilled").value.id;
  await pool`update marketplace_orders set status='paid' where id=${winner}`;
  await assert.rejects(
    call("cancel", { orderId: winner }),
    /cancellation unavailable/,
  );
  console.log(
    "PASS — role and tenant isolation, stock rollback, 8 identical retries, two-vendor split, cancellation, 8 competing orders, paid order protection",
  );
} finally {
  await pool.end();
}
