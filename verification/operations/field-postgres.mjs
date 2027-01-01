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
  assert.equal(await one("select to_regclass('public.dispatch_jobs')"), null);
  assert.equal(await one("select count(*)::int from tenants"), 3);
  await pool.unsafe(`
 CREATE ROLE service_role;
 CREATE FUNCTION get_fleetora_migration_readiness(uuid,text) RETURNS boolean LANGUAGE sql AS 'select false';
 CREATE OR REPLACE FUNCTION has_tenant_entitlement(uuid,text) RETURNS boolean LANGUAGE sql AS $$select $1='${id(1)}' AND $2 IN ('omniqora.dispatch','omniqora.agent','omniqora.marketplace')$$;
 INSERT INTO tenant_members VALUES('${id(1)}','${id(6)}','agent'),('${id(2)}','${id(7)}','agent');
 `);
  for (const name of ["0031_dispatch_foundation", "0041_dispatch_field"]) {
    const migration = await readFile(
      new URL("../../drizzle/migrations/" + name + ".sql", import.meta.url),
      "utf8",
    );
    await pool.begin((tx) => tx.unsafe(migration));
  }
  const call = (action, input = {}, actor = 3, tenant = 1) =>
    pool.begin(async (tx) => {
      await tx.unsafe("set local role authenticated");
      await tx`select set_config('fixture.actor',${id(actor)},true)`;
      return (
        await tx`select public.field_desk(${id(tenant)},${action},${tx.json(input)}) result`
      )[0].result;
    });
  for (const t of [
    "dispatch_agents",
    "dispatch_jobs",
    "dispatch_job_stops",
    "dispatch_position_latest",
    "dispatch_attestations",
    "dispatch_field_events",
  ])
    assert(
      await one(
        `select relrowsecurity AND NOT has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE') FROM pg_class WHERE oid='public.${t}'::regclass`,
      ),
    );
  await assert.rejects(call("board", {}, 5), /denied/);
  await assert.rejects(call("board", {}, 3, 2), /denied/);
  await assert.rejects(
    call("driver", { name: "Test", productKey: "paused" }),
    /Active product/,
  );
  const agentId = (await call("driver", { name: "Test", productKey: "pilot" }))
    .id;
  await assert.rejects(
    call("bind", { agentId, userId: id(7) }),
    /Staff membership/,
  );
  await call("bind", { agentId, userId: id(5) });
  await assert.rejects(
    call("bind", { agentId, userId: id(6) }),
    /already linked/,
  );
  const create = (ref, extra = {}) =>
    call("create", {
      productKey: "pilot",
      externalRef: ref,
      jobType: "delivery",
      stops: [
        { kind: "pickup", lat: 1, lng: 2 },
        { kind: "dropoff", lat: 2, lng: 3 },
      ],
      ...extra,
    });
  await assert.rejects(
    create("invalid", { stops: [{ kind: "pickup", lat: 91, lng: 0 }] }),
    /check constraint/,
  );
  const jobs = await Promise.all(
    Array.from({ length: 8 }, (_, i) => create("job-" + i)),
  );
  await assert.rejects(
    call("assign", { agentId, jobId: jobs[0].id, vehicleId: id(99) }),
    /eligible vehicle/,
  );
  const races = await Promise.allSettled(
    jobs.map((j) => call("assign", { jobId: j.id, agentId })),
  );
  assert.equal(races.filter((r) => r.status === "fulfilled").length, 1);
  for (const result of races)
    if (result.status === "rejected")
      assert.match(result.reason.message, /eligible driver/);
  const mine = (await call("mine", {}, 5)).jobs;
  assert.equal(mine.length, 1);
  assert.equal(mine[0].stops.length, 2);
  assert.equal((await call("mine", {}, 6)).jobs.length, 0);
  const jobId = mine[0].id;
  const advance = (status) => call("progress", { jobId, status }, 5);
  await assert.rejects(
    call("progress", { jobId, status: "accepted" }, 6),
    /Assigned agent/,
  );
  await assert.rejects(advance("completed"), /Invalid status/);
  await assert.rejects(
    call("attest", { jobId, recipient: "Demo" }, 5),
    /Arrival/,
  );
  const point = {
    jobId,
    latitude: 51,
    longitude: 0,
    accuracy: 15,
    observedAt: new Date().toISOString(),
  };
  await call("position", point, 5);
  await assert.rejects(call("position", point, 5), /Older position/);
  assert.equal(
    (await call("board")).jobs.find((j) => j.id === jobId).position.latitude,
    51,
  );
  for (const state of [
    "accepted",
    "en_route",
    "arrived",
    "collected",
    "en_route_dropoff",
    "arrived_dropoff",
  ])
    await advance(state);
  await assert.rejects(advance("completed"), /attestation required/);
  await call("attest", { jobId, recipient: "Demo" }, 5);
  await advance("completed");
  assert.equal((await call("mine", {}, 5)).jobs.length, 0);
  assert.equal(
    await one("select count(*)::int from dispatch_position_latest"),
    0,
  );
  assert.equal((await call("board")).agents[0].status, "available");
  assert.equal(await one("select count(*)::int from dispatch_jobs"), 8);
  await assert.rejects(call("position", point, 5), /Assigned agent/);
  const report = await pool.unsafe(
    await readFile(new URL("./activation-check.sql", import.meta.url), "utf8"),
  );
  assert.equal(
    report.reduce((n, r) => n + Number(r.objects), 0),
    21,
  );
  assert(
    report.every((r) =>
      ["restricted", "authenticated only among client roles"].includes(
        r.result,
      ),
    ),
  );
  console.log(
    "PASS — restricted 0031, driver binding, 8 competing dispatches, invalid stops, field isolation, GPS freshness, handover and driver release",
  );
} finally {
  await pool.end();
}
