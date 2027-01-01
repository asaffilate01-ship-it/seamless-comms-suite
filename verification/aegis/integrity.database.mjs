import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { prepare } from "./patrol-fixture.mjs";
test("Only verifier may consume a fresh device challenge. Replay, substitution, revocation and stale counters fail", async (suite) => {
  const { db, t, user, admin, viewer, outsider, call, enrol, act, submit, op, cp } =
    await prepare();
  suite.after(() => db.close());
  const { secret, device: d } = await enrol();
  await act(d);
  const mac = (text) =>
    createHmac("sha256", Buffer.from(secret, "base64")).update(text).digest("hex");
  const issue = (actor) => call(actor, "select vx_challenge($1,$2) v", t, d);
  await assert.rejects(issue(admin));
  await assert.rejects(issue(viewer));
  await assert.rejects(issue(outsider));
  const make = async () => {
    const { nonce } = await issue(user);
    return [t, user, d, nonce, mac(["vx-integrity-v1", t, user, d, nonce].join("|"))];
  };
  const complete =
    "select vx_integrity_finish($1,$2,$3,$4,$5,'apple-production','synthetic-test-key','fixture-only',$6)";
  const finish = (args, seq = 0) =>
    db.transaction(async (tx) => {
      await tx.exec("set local role service_role");
      await tx.query(complete, [...args, seq]);
    });
  const old = await make(),
    current = await make();
  await assert.rejects(call(user, complete, ...current, 0), /permission denied/);
  await assert.rejects(call(admin, complete, ...current, 0), /permission denied/);
  await assert.rejects(finish(old), /challenge/);
  await assert.rejects(finish([...current.slice(0, -1), "0".repeat(64)]), /proof/);
  await finish(current);
  await assert.rejects(finish(current), /challenge/);
  const renewal = await make();
  await assert.rejects(finish(renewal, 0), /counter/);
  await finish(renewal, 1);
  await new Promise((resolve) => setTimeout(resolve, 15));
  const payload = JSON.stringify({
    v: 1,
    t,
    user,
    device: d,
    op,
    cp,
    req: randomUUID(),
    method: "GPS",
    tag: null,
    x: 51,
    y: -1,
    acc: 5,
    stamp: new Date().toISOString(),
    offline: true,
  });
  const receipt = await submit({ payload, mac: mac(payload) });
  assert.equal(
    await call(
      admin,
      "select integrity_provider v from vx_patrol_receipts where request_id=$1",
      receipt.req,
    ),
    "apple-production",
  );
  const expired = await make();
  await db.exec("update aegis_private.vx_challenges set issued=now()-interval '3 minutes'");
  await assert.rejects(finish(expired, 2), /challenge/);
  const revoke = await make();
  await act(d, "revoke");
  await assert.rejects(finish(revoke, 2), /unavailable/);
});
