import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prepare } from "./patrol-fixture.mjs";

test("Shift review, cursor continuity, isolation and separate financial batches", async (ctx) => {
  const { db, t, op, as, user, viewer, outsider, admin, call, attendance } = await prepare();
  ctx.after(() => db.close());
  const reviewer = randomUUID(),
    other = randomUUID();
  for (const id of [reviewer, other]) {
    await db.query("insert into auth.users(id) values ($1)", [id]);
    await db.query("insert into tenant_members values($1,$2,'admin')", [t, id]);
  }
  const price = (expected) => call(admin, "select vx_price($1,$2,$3,1525,2400) v", t, op, expected);
  const prepareSheet = (who, rev, minutes) =>
    call(who, "select vx_prepare_sheet($1,$2,$3,$4) v", t, op, rev, minutes);
  const review = (who, sheet, status, reason = "Checked attendance") =>
    call(who, "select vx_review_sheet($1,$2,$3,$4) v", t, sheet, status, reason);
  const batch = (who, id, kind, ids) =>
    call(who, "select vx_batch($1,$2,$3,$4) v", t, id, kind, ids);
  await price(0);
  await assert.rejects(prepareSheet(admin, 1, 0), /attendance/);
  await db.exec("update aegis_field_events set recorded_at=now()-interval '1 hour';");
  await as(
    user,
    "insert into aegis_field_events(tenant_id,operation_id,kind,request_id) select $1,$2,'welfare_check',gen_random_uuid() from generate_series(1,1002)",
    t,
    op,
  );
  const page = await as(admin, "select id,recorded_at::text stamp from vx_field_page($1)", t);
  const older = await as(
    admin,
    "select id from vx_field_page($1,$2,$3)",
    t,
    page[49].stamp,
    page[49].id,
  );
  assert.equal(page.length, 51);
  assert.equal(older[0].id, page[50].id);
  assert.equal(new Set([...page.slice(0, 50), ...older].map((x) => x.id)).size, 101);
  assert.equal((await as(outsider, "select * from vx_field_page($1)", t)).length, 0);
  assert.equal(
    (await as(user, "select * from vx_attendance where clock_in is not null and clock_out is null"))
      .length,
    1,
  );
  await attendance("attendance_out");
  await db.exec(
    "update aegis_field_events set recorded_at=(select recorded_at from aegis_field_events where kind='attendance_in')+interval '1 hour' where kind='attendance_out'",
  );
  await assert.rejects(prepareSheet(admin, 1, 0), /attendance/);
  await as(admin, "update aegis_operations set status='completed',revision=4 where id=$1", op);
  for (const who of [viewer, outsider, user])
    await assert.rejects(prepareSheet(who, 1, 0), /Administrator/);
  for (const minutes of [-1, 60, null])
    await assert.rejects(prepareSheet(admin, 1, minutes), /unpaid/i);
  const first = await prepareSheet(other, 1, 15);
  assert.equal(first, await prepareSheet(other, 1, 15));
  await assert.rejects(prepareSheet(other, 1, 12), /exists/);
  await assert.rejects(price(1), /locked/);
  for (const who of [admin, other])
    await assert.rejects(review(who, first, "approved"), /Independent/);
  await assert.rejects(review(reviewer, first, "approved", ""), /reason/);
  await assert.rejects(batch(admin, randomUUID(), "payroll", [first]), /Approved/);
  await review(reviewer, first, "returned", "Check the break");
  await price(1);
  await assert.rejects(prepareSheet(admin, 1, 0), /Refresh/);
  const id = await prepareSheet(admin, 2, 10);
  await db.query("update tenant_members set role='admin' where user_id=$1", [user]);
  await assert.rejects(review(user, id, "approved"), /Independent/);
  await db.query("update tenant_members set role='agent' where user_id=$1", [user]);
  await review(reviewer, id, "approved");
  await review(reviewer, id, "approved");
  await assert.rejects(review(reviewer, id, "returned"), /already/);
  await assert.rejects(price(2), /locked/);
  const [record] = await as(admin, "select * from vx_timesheets where decision='approved'");
  assert.deepEqual(
    [record.net_seconds, Number(record.labour_total), Number(record.client_total)],
    [3000, 1271, 2000],
  );
  const req = randomUUID();
  await assert.rejects(batch(admin, req, "billing", [first, id]), /Approved/);
  await assert.rejects(batch(admin, req, "billing", [id, id]), /Duplicate/);
  assert.equal(await batch(admin, req, "billing", [id]), req);
  assert.equal(await batch(admin, req, "billing", [id]), req);
  await assert.rejects(batch(admin, req, "payroll", [id]), /conflict/);
  await assert.rejects(batch(admin, randomUUID(), "billing", [id]), /Already/);
  await batch(admin, randomUUID(), "payroll", [id]);
  for (const who of [user, viewer, outsider]) {
    assert.equal((await as(who, "select * from vx_timesheets")).length, 0);
    assert.equal((await as(who, "select * from vx_export_batches")).length, 0);
    await assert.rejects(batch(who, randomUUID(), "billing", [id]), /Administrator/);
    await assert.rejects(review(who, id, "approved"), /Administrator/);
  }
  await assert.rejects(as(admin, "delete from vx_timesheets"), /permission denied/);
  await db.exec("update tenant_products set status='suspended'");
  assert.equal((await as(admin, "select * from vx_timesheets")).length, 0);
  await assert.rejects(batch(admin, req, "billing", [id]), /Administrator/);
});
