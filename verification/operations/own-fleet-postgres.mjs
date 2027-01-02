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
const one = async (q) => Object.values((await pool.unsafe(q))[0])[0];
try {
  assert.equal(await one("select current_database()"), "omniqora_ops_test");

  assert.equal(
    await one("select to_regclass('public.delivery_quote_requests')"),
    null,
  );
  const source = await readFile(
    new URL("./foundation.candidate.sql", import.meta.url),
    "utf8",
  );
  const tables = source.slice(
    source.indexOf("CREATE TABLE public.delivery_provider_accounts"),
    source.indexOf("CREATE TABLE public.billing_plan_catalogue"),
  );
  const booking = await readFile(
    new URL("./own-fleet.candidate.sql", import.meta.url),
    "utf8",
  );
  await pool.begin((tx) =>
    tx.unsafe(`
  CREATE TABLE integration_provider_catalogue(provider_key text primary key);
  INSERT INTO integration_provider_catalogue VALUES('own_fleet');
  ALTER TABLE tenant_locations ADD COLUMN tenant_id uuid;
  INSERT INTO tenant_locations VALUES('${id(10)}','${id(2)}');
  CREATE OR REPLACE FUNCTION has_tenant_entitlement(uuid,text) RETURNS boolean LANGUAGE sql AS $$select $1='${id(1)}' AND $2 IN ('omniqora.dispatch','omniqora.agent','omniqora.delivery-broker')$$;
  ${tables}
  ${booking}
  INSERT INTO delivery_provider_accounts(id,tenant_id,product_key,provider_key,account_model,enabled,health_status)
  VALUES('${id(11)}','${id(1)}','pilot','own_fleet','own_fleet',true,'connected');
  `),
  );
  const seed = async (n) => {
    await pool`insert into delivery_quote_requests(id,tenant_id,product_key,external_order_ref,pickup,dropoff,status)
      values(${id(n)},${id(1)},'pilot',${"fleet-" + n},'{"lat":51,"lng":0}','{"latitude":52,"longitude":1}','selected')`;
    await pool`insert into delivery_quotes(id,tenant_id,request_id,provider_account_id,provider_key,provider_quote_ref,price_minor,expires_at,selected)
      values(${id(n + 100)},${id(1)},${id(n)},${id(11)},'own_fleet','test',425,now()+interval '5 minutes',true)`;
    await pool`update delivery_quote_requests set selected_quote_id=${id(n + 100)} where id=${id(n)}`;
  };
  const call = (n, role = "service_role", tenant = 1, product = "pilot") =>
    pool.begin(async (tx) => {
      await tx.unsafe("set local role " + role);
      return (
        await tx`select public.server_book_own_fleet(${id(tenant)},${product},${id(n)},${id(n + 100)}) as result`
      )[0].result;
    });
  for (const n of [20, 21, 22]) await seed(n);
  for (const role of ["anon", "authenticated"])
    await assert.rejects(call(20, role), /permission denied/);
  await assert.rejects(call(20, "service_role", 2), /access denied/);
  await assert.rejects(
    call(20, "service_role", 1, "other"),
    /Selection changed/,
  );
  await pool`update delivery_quote_requests set location_id=${id(10)} where id=${id(20)}`;
  await assert.rejects(call(20), /Location unavailable/);
  await pool`update delivery_quote_requests set location_id=null,dropoff='{"lat":91,"lng":2}' where id=${id(20)}`;
  await assert.rejects(call(20), /Invalid fleet coordinates/);
  assert.equal(
    await one(
      "select count(*)::int from dispatch_jobs where external_ref='fleet-20'",
    ),
    0,
  );
  assert.equal(
    await one(
      "select count(*)::int from dispatch_agents where status='available' and product_key='pilot' and tenant_id='" +
        id(1) +
        "'",
    ),
    1,
  );
  await pool`update delivery_quote_requests set dropoff='{"lat":52,"lng":1}' where id=${id(20)}`;
  await pool`update delivery_quotes set expires_at=now() where request_id=${id(22)}`;
  await assert.rejects(call(22), /quote unavailable/);
  const contenders = await Promise.allSettled([call(20), call(21)]);
  assert.equal(contenders.filter((c) => c.status === "fulfilled").length, 1);
  const winner = contenders[0].status === "fulfilled" ? 20 : 21;
  const retries = await Promise.all(
    Array.from({ length: 12 }, () => call(winner)),
  );
  assert.equal(new Set(retries.map((x) => x.jobId)).size, 1);
  assert.equal(retries[0].priceMinor, 425);
  assert.equal(await one("select count(*)::int from delivery_broker_jobs"), 1);
  assert.equal(
    await one("select count(*)::int from delivery_broker_events"),
    1,
  );
  assert.equal(
    await one(
      "select count(*)::int from dispatch_job_stops where job_id in (select dispatch_job_id from delivery_broker_jobs)",
    ),
    2,
  );
  assert.equal(
    await one(
      "select count(*)::int from delivery_quote_requests where status='booked'",
    ),
    1,
  );
  console.log("Fleet rollback, isolation, expiry, race and 12 retries passed");
} finally {
  await pool.end();
}
