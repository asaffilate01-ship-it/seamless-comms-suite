import assert from "node:assert/strict";
export async function exercise({ db, asUser, admin, officer, viewer, site, tenant, other, field }) {
  const call = (who, sql, ...params) =>
    asUser(who, async () => (await db.query(sql, params)).rows[0]);
  const schedule = (who, t, req, expiry = 3) =>
    call(
      who,
      "select vx_schedule($1,$2,$3,date_trunc('day',now()),date_trunc('day',now())+interval '24 hours','Dog patrol','School','Gate',$4,'Synthetic check',date_trunc('day',now())+make_interval(days=>$5)) id",
      t,
      site.id,
      officer,
      req,
      expiry,
    );
  const request = crypto.randomUUID();
  await assert.rejects(schedule(officer, tenant, request));
  await assert.rejects(schedule(admin, other, request));
  await assert.rejects(schedule(admin, tenant, request, 0), /entire shift/);
  const { id } = await schedule(admin, tenant, request);
  assert.equal((await schedule(admin, tenant, request)).id, id);
  assert.equal(await call(officer, "select * from vx_reviews"), undefined);
  assert.equal((await call(admin, "select * from vx_reviews")).reviewer, admin);
  await assert.rejects(schedule(admin, tenant, crypto.randomUUID()), /already booked/);
  await call(admin, "update aegis_operations set status='active',revision=3 where id=$1", id);
  await assert.rejects(field(admin, "attendance_in", null, id));
  await field(officer, "attendance_in", null, id);
  await assert.rejects(
    call(admin, "update aegis_operations set status='completed',revision=4 where id=$1", id),
    /on duty/,
  );
  for (const method of ["QR", "NFC", "GPS"]) {
    const tag = method === "GPS" ? null : crypto.randomUUID();
    const { cp } = await call(
      admin,
      "select vx_register($1,$2,'Gate',51,-1,60,$3,$4) cp",
      tenant,
      site.id,
      method,
      tag,
    );
    await assert.rejects(call(officer, "select digest from vx_points"));
    const now = new Date(),
      rid = crypto.randomUUID();
    const sample = (who, key = tag, x = 51, stamp = now, acc = 8) =>
      call(
        who,
        "select vx_record($1,$2,$3,$4,$5,-1,$6,$7,$8) result",
        tenant,
        id,
        cp,
        key,
        x,
        acc,
        stamp,
        rid,
      );
    await assert.rejects(sample(viewer));
    await assert.rejects(sample(admin));
    await assert.rejects(sample(officer, crypto.randomUUID()), /mismatch/);
    await assert.rejects(sample(officer, tag, 52), /outside/);
    await assert.rejects(sample(officer, tag, 51, new Date(0)), /Fresh/);
    await assert.rejects(sample(officer, tag, 51, now, 120), /Fresh/);
    assert.equal((await sample(officer)).result, method);
    assert.equal((await sample(officer)).result, method);
    assert.equal(await call(viewer, "select * from vx_fixes"), undefined);
    await assert.rejects(call(officer, "delete from vx_fixes"));
    await db.exec(
      "update vx_fixes set logged=now()-interval '1 minute', sampled=now()-interval '1 minute'",
    );
  }
  assert.equal((await call(admin, "select count(*)::int n from vx_fixes")).n, 3);
  await field(officer, "attendance_out", null, id);
  await assert.rejects(
    call(officer, "select vx_record($1,$2,null,null,51,-1,5,now(),gen_random_uuid())", tenant, id),
    /Open scheduled/,
  );
  const job = crypto.randomUUID();
  await call(
    admin,
    "select vx_job($1,$2,$3,'Lift','Asset service','urgent',30,$4)",
    tenant,
    site.id,
    officer,
    job,
  );
  const advance = (who, stage, note) =>
    call(who, "select vx_progress($1,$2,$3,$4) stage", tenant, job, stage, note);
  await assert.rejects(advance(viewer, "Open", ""));
  assert.equal((await advance(officer, "Open", "")).stage, "Working");
  await assert.rejects(advance(officer, "Working", ""));
  assert.equal((await advance(officer, "Working", "Test passed")).stage, "Done");
  await assert.rejects(advance(officer, "Working", "Duplicate"));
  assert.equal(
    (
      await call(
        admin,
        "select count(*)::int n from vx_jobs where stage='Open' and due>now()+interval '29 days'",
      )
    ).n,
    1,
  );
  console.log(
    "Vardelyx access, scheduling, attendance, scan, location and maintenance tests passed",
  );
}
