import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fits, timetable } from "./timetable.mjs";
const course = { from: "2030-01-01", until: "2030-01-15", minutes: 45, active: true };
const option = { weekday: 2, start: "09:00", room: "Hall" };
test("each repeated date must fit the verified window in Pakistan time", () => {
  const calls = [];
  assert.equal(
    fits(
      (room, mode, start, end) => {
        calls.push([room, mode, new Date(start).toISOString(), end - start]);
        return true;
      },
      course,
      option,
    ),
    true,
  );
  assert.deepEqual(
    calls,
    ["01", "08", "15"].map((d) => [
      "Hall",
      "classroom",
      "2030-01-" + d + "T04:00:00.000Z",
      2700000,
    ]),
  );
  assert.equal(
    fits((_r, _m, s) => new Date(s).getUTCDate() !== 8, course, option),
    false,
  );
  assert.equal(
    fits(() => true, { ...course, until: null }, option),
    false,
  );
  assert.equal(
    fits(() => true, { ...course, active: false }, option),
    false,
  );
  assert.equal(
    fits(() => true, course, { ...option, start: "25:00" }),
    false,
  );
});
test("only scoped tutors and directors can reach the institutional RPC", async () => {
  const id = randomUUID(),
    tutor = randomUUID(),
    director = randomUUID();
  const config = {
    org: "unipathway",
    tenant: randomUUID(),
    auth: "https://synthetic.invalid",
    publicKey: "synthetic",
    timetableKey: "a".repeat(64),
    runs: { [id]: { staff: { tutor, director }, market: "PK", scheduleLecture: randomUUID() } },
  };
  let calls = 0;
  const request = {
    config,
    id,
    actor: { id: tutor, role: "tutor" },
    authorization: "Bearer synthetic",
    verify: () => true,
    send: async (url, options) => {
      calls++;
      assert.equal(url, config.auth + "/rest/v1/rpc/uni_timetable_exchange");
      assert.equal(options.redirect, "error");
      assert.equal(JSON.parse(options.body).p_run, id);
      return Response.json({ run: id, tenant: randomUUID() });
    },
  };
  for (const invalid of [
    { actor: { id: tutor, role: "director" } },
    { actor: { id: tutor, role: "learner" } },
    { config: { ...config, org: "skillfinch" } },
    { config: { ...config, timetableKey: null } },
    { verify: () => false },
  ]) {
    await assert.rejects(timetable({ ...request, ...invalid }));
  }
  assert.equal(calls, 0);
  await assert.rejects(timetable(request));
  assert.equal(calls, 1);
});
test("only new drafts can create, cancellation matches the saved class and mid-term checks skip past dates", () => {
  const draft = { ...course, draft: true, active: false, minutes: 90 };
  const create = { ...option, operation: "create" };
  assert.equal(
    fits(() => true, draft, create),
    true,
  );
  assert.equal(
    fits(() => true, course, create),
    false,
  );
  assert.equal(
    fits(() => true, draft, option),
    false,
  );
  const cancel = { ...option, operation: "cancel" };
  assert.equal(
    fits(() => false, { ...course, ...option }, cancel),
    true,
  );
  assert.equal(
    fits(() => true, { ...course, ...option, room: "Other" }, cancel),
    false,
  );
  assert.equal(
    fits(() => true, { ...course, ...option, active: false }, cancel),
    false,
  );
  const dates = [];
  assert.equal(
    fits(
      (_room, _mode, start) => {
        dates.push(new Date(start).getUTCDate());
        return true;
      },
      course,
      { ...option, from: "2030-01-06", operation: "move" },
    ),
    true,
  );
  assert.deepEqual(dates, [8, 15]);
  assert.equal(
    fits(() => true, course, { ...option, operation: "replace" }),
    false,
  );
});
