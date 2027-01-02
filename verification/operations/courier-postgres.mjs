import assert from "node:assert/strict";
import postgres from "postgres";
import {
  claimBooking,
  courierConnection,
  courierOffer,
} from "../../src/modules/dispatch/courier-contract.server.ts";
const now = Date.parse("2027-01-02T00:00:00Z");
const offer = {
  quoteRef: "quoted",
  priceMinor: 0,
  pickupEtaMinutes: 5,
  deliveryEtaMinutes: 25,
  expiresAt: "2027-01-02T00:01:00Z",
};
assert.equal(courierOffer(offer, "GBP", now).price, 0);
assert.equal(
  courierOffer({ ...offer, priceMinor: undefined, pricePence: 225 }, "GBP", now)
    .price,
  225,
);
for (const bad of [
  { priceMinor: undefined },
  { priceMinor: null },
  { priceMinor: "" },
  { priceMinor: -2 },
  { priceMinor: 1.7 },
  { priceMinor: Infinity },
  { pricePence: 1 },
  { currency: "USD" },
  { pickupEtaMinutes: 26 },
  { available: false },
  { quoteRef: " " },
  { expiresAt: null },
  { expiresAt: "2027-01-02T00:00:00Z" },
]) {
  assert.equal(courierOffer({ ...offer, ...bad }, "GBP", now), null);
}
const account = {
  id: "account",
  tenant_id: "one",
  product_key: "shop",
  provider_key: "test",
  credential_handle: "OQ_COURIER_TEST_TOKEN",
};
const env = {
  OQ_COURIER_TEST_URL: "https://courier.invalid/api",
  OQ_COURIER_TEST_TOKEN: "fixture",
  OQ_COURIER_TEST_PROVIDER: "test",
  OQ_COURIER_TEST_ACCOUNT: "account",
  OQ_COURIER_TEST_TENANT: "one",
  OQ_COURIER_TEST_PRODUCT: "shop",
};
assert.equal(
  courierConnection(account, env.OQ_COURIER_TEST_URL, env).token,
  "fixture",
);
for (const key of Object.keys(account))
  assert.equal(
    courierConnection(
      { ...account, [key]: "other" },
      env.OQ_COURIER_TEST_URL,
      env,
    ),
    null,
  );
for (const url of [
  "http://courier.invalid",
  "https://user@courier.invalid",
  "https://courier.invalid/?other",
]) {
  assert.equal(
    courierConnection(account, url, { ...env, OQ_COURIER_TEST_URL: url }),
    null,
  );
}
assert.equal(courierConnection(account, "https://wrong.invalid", env), null);
if (process.env.OPS_DISPOSABLE !== "1")
  throw Error("Disposable PostgreSQL required");
const pool = postgres({
  host: "127.0.0.1",
  port: 55438,
  database: "omniqora_ops_test",
  username: "postgres",
  password: "fixture-only",
  ssl: false,
});
try {
  const req = {
    id: "r",
    tenant_id: "one",
    product_key: "shop",
    selected_quote_id: "q",
    status: "selected",
  };
  await pool`create table delivery_quote_requests(id text primary key,tenant_id text,product_key text,selected_quote_id text,status text,updated_at timestamptz)`;
  await pool`insert into delivery_quote_requests ${pool(req)}`;
  // Translate the service's conditional update into a real competing PostgreSQL write.
  const db = {
    from(table) {
      assert.equal(table, "delivery_quote_requests");
      const filters = [];
      return {
        update(values) {
          this.values = values;
          return this;
        },
        eq(k, v) {
          filters.push(pool`${pool(k)}=${v}`);
          return this;
        },
        select() {
          return this;
        },
        async maybeSingle() {
          const where = filters.reduce((a, b) => pool`${a} and ${b}`);
          const [data] =
            await pool`update delivery_quote_requests set ${pool(this.values)} where ${where} returning id`;
          return { data };
        },
      };
    },
  };
  for (const key of [
    "tenant_id",
    "product_key",
    "selected_quote_id",
    "status",
  ]) {
    const changed = {
      ...req,
      [key]: key === "status" ? "quoted" : "different",
    };
    await assert.rejects(
      claimBooking(db, changed, changed.selected_quote_id),
      /selection changed/,
    );
  }
  const races = await Promise.allSettled(
    Array.from({ length: 16 }, () => claimBooking(db, req, "q")),
  );
  assert.equal(races.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    races.filter(
      (r) =>
        r.status === "rejected" &&
        r.reason.message.includes("selection changed"),
    ).length,
    15,
  );
  assert.equal(
    (await pool`select status from delivery_quote_requests`)[0].status,
    "booking",
  );
  console.log(
    "Courier offer, provider binding and 16-way booking claim passed",
  );
} finally {
  await pool.end();
}
