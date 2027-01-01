import assert from "node:assert/strict";
import { createHmac, createHash, randomUUID } from "node:crypto";
import { prepare } from "./patrol-fixture.mjs";
import test from "node:test";
await test("Disposable Vardelyx patrol database", async (suite) => {
  const {
    db,
    t,
    other,
    admin,
    user,
    viewer,
    outsider,
    as,
    call,
    op,
    attendance,
    point,
    cp,
    enrol,
    act,
    submit,
  } = await prepare();
  suite.after(() => db.close());
  const { device, secret } = await enrol();
  const make = (overrides = {}) => ({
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
  function sign(event) {
    const payload = JSON.stringify(event);
    return {
      payload,
      mac: createHmac("sha256", Buffer.from(secret, "base64")).update(payload).digest("hex"),
    };
  }
  const send = (fields) => submit(sign(make(fields)));
  const count = async (table) => call(admin, "select count(*)::int v from " + table);
  await suite.test(
    "independent device approval, hidden keys and no viewer or foreign enrolment",
    async () => {
      await assert.rejects(send(), /Approved device/);
      await assert.rejects(act(device, "approve", user));
      await assert.rejects(act(device, "approve", outsider));
      await assert.rejects(call(viewer, "select vx_enrol($1)", t));
      await assert.rejects(call(user, "select vx_enrol($1)", other));
      const own = await call(admin, "select vx_enrol($1) v", t);
      await assert.rejects(act(own.device), /independent/);
      await act(device);
      await assert.rejects(as(admin, "select * from aegis_private.vx_keys"));
      assert.equal((await as(outsider, "select * from vx_devices")).length, 0);
      assert.equal((await as(viewer, "select * from vx_devices")).length, 0);
      await assert.rejects(as(user, "update vx_devices set approved=now()"));
      await assert.rejects(
        as(user, "select vx_record($1,$2,$3,null,51,-1,5,now(),gen_random_uuid())", t, op, cp),
        /signed patrol/,
      );
    },
  );
  // Advance synthetic attendance history without sleeping.
  await db.exec(
    "update aegis_field_events set recorded_at=now()-interval '1 hour'; update vx_devices set approved=now()-interval '1 hour' where approved is not null",
  );
  const event = make(),
    packet = sign(event);
  await suite.test("MAC, tenant, actor, checkpoint and operation binding", async () => {
    await assert.rejects(
      submit({ ...packet, payload: packet.payload.replace('"x":51', '"x":52') }),
      /device proof/,
    );
    await assert.rejects(submit(packet, admin), /Officer/);
    await assert.rejects(send({ t: other }), /Officer/);
    await assert.rejects(send({ op: randomUUID() }), /Assignment/);
    await assert.rejects(send({ cp: randomUUID() }), /checkpoint/);
    assert.equal(await count("vx_patrol_receipts"), 0);
  });
  await suite.test(
    "lost response, simultaneous retries, reused ID with changed body and double tap",
    async () => {
      const [a, b] = await Promise.all([submit(packet), submit(packet)]);
      assert.deepEqual(a, b);
      assert.equal(a.result, "matched");
      assert.equal(a.fingerprint, createHash("sha256").update(packet.payload).digest("hex"));
      await assert.rejects(submit(sign({ ...event, acc: 6 })), /already used/);
      assert.equal((await send({ stamp: event.stamp })).reason, "repeat_scan");
      assert.equal(await count("aegis_field_events"), 2);
      assert.equal(await count("vx_fixes"), 0);
    },
  );
  const past = (seconds) => new Date(Date.now() - seconds * 1000).toISOString();
  await suite.test(
    "delayed, out-of-order, future, stale, inaccurate and outside-perimeter samples",
    async () => {
      for (const [changes, reason] of [
        [{ stamp: past(-90) }, "clock_window"],
        [{ stamp: past(4000) }, "outside_attendance"],
        [{ acc: 55 }, "accuracy"],
        [{ acc: null }, "accuracy"],
        [{ stamp: past(10), x: 53 }, "perimeter"],
        [{ method: "NFC" }, "tag_mismatch"],
      ]) {
        assert.equal((await send(changes)).reason, reason);
      }
      for (const age of [90, 180])
        assert.equal((await send({ stamp: past(age) })).result, "review");
      assert.equal((await send({ stamp: past(15), offline: true })).result, "review");
      assert.equal(await count("aegis_field_events"), 2);
      assert.equal(
        (
          await as(
            admin,
            "select * from vx_patrol_receipts where result='rejected' and lat is not null",
          )
        ).length,
        0,
      );
    },
  );
  await suite.test(
    "QR and NFC rotation, token expiry, wrong modality, reuse and disabled checkpoint",
    async () => {
      for (const method of ["QR", "NFC"]) {
        const tag = randomUUID(),
          pointId = await point(method, tag);
        const scan = { method, tag, cp: pointId };
        assert.equal((await send({ ...scan, stamp: past(90) })).result, "review");
        const issue = (who) => call(who, "select vx_issue_pass($1,$2) v", t, pointId);
        await assert.rejects(issue(user));
        const fresh = await issue(admin);
        await db.exec("update aegis_private.vx_passes set issued=now()-interval '15 minutes'");
        assert.equal((await send({ ...scan, tag: fresh })).reason, "invalid_or_spent_pass");
        assert.equal((await send(scan)).reason, "invalid_or_spent_pass");
        const pass = await issue(admin);
        await db.exec("update aegis_private.vx_passes set issued=now()-interval '5 minutes'");
        const valid = sign(make({ ...scan, tag: pass, stamp: past(60) }));
        assert.equal((await submit(valid)).result, "review");
        assert.equal((await submit(valid)).result, "review");
        assert.equal((await send({ ...scan, tag: pass })).reason, "invalid_or_spent_pass");
        await as(admin, "update aegis_checkpoints set status='disabled' where id=$1", pointId);
        assert.equal((await send(scan)).reason, "inactive");
      }
    },
  );
  await suite.test("independent, one-time decision, RLS and immutable evidence", async () => {
    const req = await call(
      admin,
      "select request_id v from vx_patrol_receipts where result='review' limit 1",
    );
    const decide = (who) =>
      call(who, "select vx_decide($1,$2,$3,'confirmed','Checked against shift log')", t, user, req);
    await assert.rejects(decide(user));
    await assert.rejects(decide(outsider));
    await decide(admin);
    await assert.rejects(decide(admin));
    for (const actor of [outsider, viewer])
      assert.equal((await as(actor, "select * from vx_patrol_receipts")).length, 0);
    await assert.rejects(as(admin, "update vx_patrol_receipts set result='matched'"));
    await assert.rejects(as(user, "delete from vx_patrol_receipts"));
    assert.equal(await count("vx_fixes"), 0);
  });
  await suite.test(
    "post-shift recovery, cached receipt, permission changes and revocation",
    async () => {
      await attendance("attendance_out");
      await as(admin, "update aegis_operations set status='completed',revision=4 where id=$1", op);
      assert.equal((await send({ stamp: past(250) })).reason, "shift_closed");
      assert.equal((await send({ stamp: past(-2) })).reason, "outside_attendance");
      assert.equal((await submit(packet)).result, "matched");
      await db.query("update tenant_members set role='viewer' where user_id=$1", [user]);
      await assert.rejects(submit(packet), /Officer/);
      assert.equal((await as(user, "select * from vx_patrol_receipts")).length, 0);
      await db.query("update tenant_members set role='agent' where user_id=$1", [user]);
      await db.query("update tenant_products set status='suspended' where tenant_id=$1", [t]);
      await assert.rejects(submit(packet), /Officer/);
      assert.equal(await count("vx_patrol_receipts"), 0);
      await db.query("update tenant_products set status='active' where tenant_id=$1", [t]);
      await act(device, "revoke");
      await assert.rejects(submit(packet), /Approved device/);
      await assert.rejects(act(device));
    },
  );
});
