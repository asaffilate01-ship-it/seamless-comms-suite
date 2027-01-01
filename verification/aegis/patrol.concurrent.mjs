// Starts a fresh local instance. No URL, credentials or schema from the host.
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID, randomInt, createHmac } from "node:crypto";
import assert from "node:assert/strict";
import { prepare } from "./patrol-fixture.mjs";
const root = await mkdtemp(join(tmpdir(), "vx-"));
const config = { port: randomInt(24000, 49000), user: "postgres", password: randomUUID() };
const instance = new EmbeddedPostgres({
  ...config,
  databaseDir: join(root, "db"),
  authMethod: "scram-sha-256",
  persistent: false,
  postgresFlags: ["-h", "127.0.0.1", "-c", "unix_socket_directories="],
  initdbFlags: ["--encoding=UTF8"],
  onLog: () => {},
});
await instance.initialise();
await instance.start();
const pool = new pg.Pool({
  ...config,
  database: "postgres",
  host: "127.0.0.1",
  max: 14,
  statement_timeout: 8000,
});
pool.on("error", (e) => {
  if (!(pool.ending && e.code === "57P01")) throw e;
});
const db = {
  exec: (sql) => pool.query(sql),
  query: (sql, args) => pool.query(sql, args),
  async transaction(fn) {
    const client = await pool.connect();
    try {
      await client.query("begin");
      const result = await fn({
        exec: (sql) => client.query(sql),
        query: (sql, args) => client.query(sql, args),
      });
      await client.query("commit");
      return result;
    } catch (e) {
      await client.query("rollback");
      throw e;
    } finally {
      client.release();
    }
  },
};
try {
  const fixture = await prepare(db);
  const { as, t, user, op, cp, admin, submit, act, enrol, point, call, attendance } = fixture;
  if (process.env.POSTGREST) {
    await (await import("./patrol.rest.mjs")).verifyRest(config, db, fixture);
    await db.exec("delete from vx_patrol_receipts");
  }
  const workers = await Promise.all(Array.from({ length: 12 }, () => pool.connect()));
  const pids = await Promise.all(
    workers.map(async (c) => (await c.query("select pg_backend_pid() pid")).rows[0].pid),
  );
  assert.equal(new Set(pids).size, 12);
  workers.forEach((c) => c.release());
  console.log(
    "Independent sessions",
    pids.length,
    (await pool.query("show server_version")).rows[0].server_version,
  );
  const { device, secret } = await enrol();
  await act(device);
  await db.exec(
    "update aegis_field_events set recorded_at=now()-interval '1 hour';update vx_devices set approved=now()-interval '1 hour'",
  );
  const sign = (overrides) => {
    const payload = JSON.stringify({
      v: 1,
      t,
      user,
      device,
      op,
      cp,
      req: randomUUID(),
      method: "GPS",
      tag: null,
      x: 51,
      y: -1,
      acc: 5,
      stamp: new Date().toISOString(),
      offline: false,
      ...overrides,
    });
    return {
      payload,
      mac: createHmac("sha256", Buffer.from(secret, "base64")).update(payload).digest("hex"),
    };
  };
  const race = (fn) => Promise.all(Array.from({ length: 12 }, (_, i) => fn(i)));
  const packet = sign();
  const responses = await race(() => submit(packet));
  assert.equal(new Set(responses.map((r) => r.fingerprint)).size, 1);
  assert.equal(responses[0].result, "matched");
  assert.equal((await db.query("select count(*)::int n from vx_patrol_receipts")).rows[0].n, 1);
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from aegis_field_events where kind='checkpoint_observation'",
      )
    ).rows[0].n,
    1,
  );
  console.log("PASS 12 identical submissions, one receipt and observation");
  const second = await point("GPS"),
    stamp = new Date().toISOString();
  const distinct = await race(() => submit(sign({ cp: second, stamp })));
  assert.equal(distinct.filter((r) => r.result === "matched").length, 1);
  assert.equal(distinct.filter((r) => r.reason === "repeat_scan").length, 11);
  console.log("PASS competing IDs, one accepted sample");
  const qr = await point("QR", randomUUID()),
    tag = await call(admin, "select vx_issue_pass($1,$2) v", t, qr);
  await db.exec("update aegis_private.vx_passes set issued=now()-interval '5 minutes'");
  const scans = await race((i) =>
    submit(
      sign({
        cp: qr,
        tag,
        method: "QR",
        stamp: new Date(Date.now() - (i + 10) * 6000).toISOString(),
      }),
    ),
  );
  assert.equal(scans.filter((r) => r.result === "review").length, 1);
  assert.equal(scans.filter((r) => r.reason === "invalid_or_spent_pass").length, 11);
  const winning = scans.find((r) => r.result === "review");
  const decisions = await Promise.allSettled(
    [0, 1].map((i) =>
      call(
        admin,
        "select vx_decide($1,$2,$3,$4,'Reviewed evidence')",
        t,
        user,
        winning.req,
        i ? "confirmed" : "disputed",
      ),
    ),
  );
  assert.equal(decisions.filter((x) => x.status === "fulfilled").length, 1);
  assert.match(decisions.find((x) => x.status === "rejected").reason.message, /Refresh review/);
  console.log("PASS atomic single-use redemption and independent decision race");
  const before = sign({
    cp: await point("GPS"),
    stamp: new Date(Date.now() - 60000).toISOString(),
  });
  await Promise.all([attendance("attendance_out"), submit(before)]);
  assert.equal((await submit(before)).result, "review");
  const contested = sign({
    cp: await point("GPS"),
    stamp: new Date(Date.now() - 70000).toISOString(),
  });
  const connection = await pool.connect();
  try {
    await connection.query("begin");
    await connection.query("set local role authenticated");
    await connection.query("select set_config('request.jwt.claim.sub',$1,true)", [admin]);
    await connection.query("select vx_device_action($1,$2,'revoke')", [t, device]);
    const denied = assert.rejects(submit(contested), /Approved device/);
    await new Promise((r) => setTimeout(r, 80));
    await connection.query("commit");
    await denied;
  } finally {
    connection.release();
  }
  assert.equal(
    (
      await db.query("select count(*)::int n from vx_patrol_receipts where request_id=$1", [
        JSON.parse(contested.payload).req,
      ])
    ).rows[0].n,
    0,
  );
  console.log("PASS clock-out race, revocation blocks in-flight write");
  await as(admin, "update aegis_operations set status='completed',revision=4 where id=$1", op);
  if (!process.env.POSTGREST) await call(admin, "select vx_price($1,$2,0,1525,2400)", t, op);
  const reviewer = randomUUID();
  await db.query("insert into auth.users(id) values($1)", [reviewer]);
  await db.query("insert into tenant_members values($1,$2,'admin')", [t, reviewer]);
  const ids = await race(() => call(admin, "select vx_prepare_sheet($1,$2,1,10) v", t, op));
  assert.equal(new Set(ids).size, 1);
  const id = ids[0];
  const reviews = await Promise.allSettled(
    ["approved", "returned"].map((x) =>
      call(reviewer, "select vx_review_sheet($1,$2,$3,'Review complete')", t, id, x),
    ),
  );
  assert.equal(reviews.filter((x) => x.status === "fulfilled").length, 1);
  let approved = id;
  if (reviews[1].status === "fulfilled") {
    await call(admin, "select vx_price($1,$2,1,1525,2400)", t, op);
    approved = await call(admin, "select vx_prepare_sheet($1,$2,2,10) v", t, op);
    await call(reviewer, "select vx_review_sheet($1,$2,'approved','Review complete')", t, approved);
  }
  const batches = await Promise.allSettled(
    ids.map(() =>
      call(admin, "select vx_batch($1,$2,'payroll',$3) v", t, randomUUID(), [approved]),
    ),
  );
  assert.equal(batches.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal((await as(admin, "select * from vx_export_batches")).length, 1);
  console.log(
    "PASS 12 concurrent submissions, competing decisions and 12 payroll reservations produce one approved batch",
  );
} finally {
  await pool.end();
  await instance.stop();
  await rm(root, { recursive: true, force: true });
}
