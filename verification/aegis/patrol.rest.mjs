// Parent supplies only the newly initialised disposable PostgreSQL instance.
import { spawn } from "node:child_process";
import { randomUUID, randomInt, createHmac } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import assert from "node:assert/strict";
export async function verifyRest(config, db, { t, user, op, admin, viewer, outsider, site, cp }) {
  await db.exec(`create or replace function auth.uid() returns uuid language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''), nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid $$`);
  const port = randomInt(50001, 59500),
    secret = randomUUID() + randomUUID();
  const processHandle = spawn(process.env.POSTGREST, [], {
    env: {
      PATH: process.env.PATH,
      PGRST_DB_URI:
        "postgres://postgres:" + config.password + "@127.0.0.1:" + config.port + "/postgres",
      PGRST_SERVER_HOST: "127.0.0.1",
      PGRST_SERVER_PORT: String(port),
      PGRST_DB_SCHEMAS: "public",
      PGRST_DB_ANON_ROLE: "anon",
      PGRST_JWT_SECRET: secret,
      PGRST_DB_CHANNEL_ENABLED: "false",
      PGRST_LOG_LEVEL: "error",
    },
    stdio: "ignore",
  });
  const root = "http://127.0.0.1:" + port + "/";
  const encode = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  function token(actor) {
    const body =
      encode({ alg: "HS256", typ: "JWT" }) +
      "." +
      encode({ sub: actor, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 180 });
    return body + "." + createHmac("sha256", secret).update(body).digest("base64url");
  }
  async function call(actor, path, body, extra = {}, method) {
    const response = await fetch(root + path, {
      method: method || (body ? "POST" : "GET"),
      headers: {
        Authorization: "Bearer " + token(actor),
        "Content-Type": "application/json",
        ...extra,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    });
    const raw = await response.text();
    if (!response.ok) throw Error(path + " " + response.status + " " + raw.slice(0, 180));
    return raw ? JSON.parse(raw) : null;
  }
  const rpc = (actor, name, args) => call(actor, "rpc/vx_" + name, args);
  try {
    for (let i = 0; i < 60; i++) {
      try {
        if ((await fetch(root)).ok) break;
      } catch {}
      await pause(100);
    }
    const { device, secret: key } = await rpc(user, "enrol", { t });
    await rpc(admin, "device_action", { t, d: device, action: "approve" });
    await assert.rejects(rpc(user, "control_snapshot", { t }), /Administrator/);
    await assert.rejects(rpc(outsider, "control_snapshot", { t }), /Administrator/);
    const event = {
      v: 1,
      t,
      user,
      op,
      device,
      cp,
      req: randomUUID(),
      method: "GPS",
      tag: null,
      x: 51,
      y: -1,
      acc: 5,
      stamp: new Date().toISOString(),
      offline: true,
    };
    const payload = JSON.stringify(event);
    const packet = {
      payload,
      mac: createHmac("sha256", Buffer.from(key, "base64")).update(payload).digest("hex"),
    };
    const result = await rpc(user, "submit", packet);
    assert.equal(result.result, "review");
    assert.deepEqual(await rpc(user, "submit", packet), result);
    assert.equal((await rpc(admin, "control_snapshot", { t })).pendingReviews, 1);
    await rpc(admin, "decide", {
      t,
      u: user,
      req: event.req,
      outcome: "confirmed",
      note: "Matched test log",
    });
    assert.equal((await rpc(admin, "control_snapshot", { t })).pendingReviews, 0);
    assert.equal((await call(outsider, "vx_patrol_receipts?select=*")).length, 0);
    assert.equal((await call(viewer, "vx_devices?select=*")).length, 0);
    console.log(
      "PASS PostgREST device, signed offline scan, review, Aegis snapshot and tenant isolation",
    );
    const j = randomUUID();
    await rpc(admin, "job", {
      t,
      s: site,
      u: user,
      label: "Test latch",
      cat: "Maintenance",
      urgency: "urgent",
      days: 7,
      req: j,
    });
    const transfer = { t, j, expected: user, incoming: admin, note: "Test handoff" };
    await assert.rejects(rpc(user, "transfer", transfer), /Administrator/);
    await rpc(admin, "transfer", transfer);
    await assert.rejects(rpc(admin, "transfer", transfer), /Refresh/);
    assert.equal((await call(user, "vx_jobs?select=*")).length, 0);
    await rpc(admin, "progress", { t, j, expected: "Open", note: "" });
    assert.equal((await rpc(admin, "control_snapshot", { t })).working, 1);
    await rpc(admin, "progress", { t, j, expected: "Working", note: "Inspected" });
    assert.equal((await call(admin, "vx_jobs?stage=eq.Open")).length, 1);
    const rate = { t, op, expected: 0, labour: 1525, client: 2400 };
    await rpc(admin, "price", rate);
    await assert.rejects(rpc(admin, "price", rate), /Rates changed/);
    assert.equal((await call(user, "vx_cost_rates")).length, 0);
    assert.equal((await call(admin, "vx_cost_rates")).length, 1);
    assert.equal((await call(user, "vx_current_rates")).length, 0);
    assert.equal((await call(admin, "vx_current_rates"))[0].revision, 1);
    assert.equal((await call(user, "vx_attendance"))[0].clock_out, null);
    assert.equal((await call(outsider, "vx_attendance")).length, 0);
    assert.equal(
      (await rpc(user, "field_page", { t, stamp: null, cursor_id: null }))[0].kind,
      "attendance_in",
    );
    await assert.rejects(
      rpc(admin, "prepare_sheet", { t, op, expected: 1, unpaid: 0 }),
      /attendance/,
    );
    const header = { Prefer: "return=representation" };
    const [h] = await call(
      admin,
      "aegis_handovers",
      {
        tenant_id: t,
        site_id: site,
        incoming_id: user,
        summary: "Review test site",
        request_id: randomUUID(),
      },
      header,
    );
    await call(
      admin,
      "aegis_handovers?id=eq." + h.id,
      { stage: "offered", revision: 2 },
      header,
      "PATCH",
    );
    assert.equal(
      (
        await call(
          user,
          "aegis_handovers?id=eq." + h.id,
          { stage: "acknowledged", revision: 3, response: "Reviewed" },
          header,
          "PATCH",
        )
      )[0].stage,
      "acknowledged",
    );
    console.log("PASS PostgREST transfer, recurring work, admin-only rates and named handover");
  } finally {
    processHandle.kill();
  }
}
