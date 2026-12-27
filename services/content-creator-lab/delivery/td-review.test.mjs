import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { operations, rehearsalStaff } from "./operations.mjs";
import { resources } from "./commission.mjs";

test("TrainDirekt tutor decisions, conflict rollback, repeat delivery, stale classroom links and attendance protection", () => {
  const db = new DatabaseSync(":memory:"),
    start = Date.UTC(2032, 1, 2, 10),
    hour = 3600000;
  const teacher = randomUUID(),
    staff = { ...rehearsalStaff, tutor: teacher };
  const actor = {
    org: "traindirekt",
    tenant: randomUUID(),
    role: "tutor",
    id: teacher,
    mfa: true,
  };
  const run = randomUUID(),
    ids = [actor.org, actor.tenant, run];
  const window = { verified: true, from: start, until: start + 4 * hour };
  const policy = {
    rooms: ["A", "B"].map((id) => ({
      ...window,
      id,
      modes: ["live"],
      capacity: 10,
    })),
    availability: { [teacher]: [window] },
  };
  const op = operations(db, staff, () => start - hour, policy, 10);
  const state = {
    phase: "studying",
    revision: 7,
    minutes: 60,
    lessons: 2,
    messages: [],
    attended: [],
  };
  db.prepare("insert into edu_run values(?,?,?,?,?)").run(
    ...ids,
    7,
    JSON.stringify(state),
  );
  const add = db.prepare("insert into edu_session values(?,?,?,?,?,?,?,?,?)");
  add.run(...ids, 1, teacher, "A", start, start + hour, "live");
  const id = randomUUID(),
    p = {
      lesson: 1,
      previous: start,
      previousRoom: "A",
      start: start + hour,
      finish: start + 2 * hour,
      room: "B",
      reason: "Confirm reviewed move",
    };
  const move = (a = actor, x = p) => op.apply(a, run, id, 7, "tdMove", x);
  for (const patch of [
    { id: randomUUID() },
    { mfa: false },
    { org: "skillfinch" },
    { role: "director", id: staff.director },
  ])
    assert.throws(() => move({ ...actor, ...patch }));
  for (const patch of [
    { previousRoom: "B" },
    { previous: start + 1 },
    { finish: p.finish + 1 },
  ])
    assert.throws(() => move(actor, { ...p, ...patch }));
  add.run(
    actor.org,
    actor.tenant,
    "other",
    1,
    "other",
    "B",
    p.start,
    p.finish,
    "live",
  );
  assert.throws(() => move());
  assert.equal(op.view(actor, run).sessions[0].room, "A");
  db.exec("update edu_session set room='b' where run='other'");
  assert.throws(() => move());
  db.exec("delete from edu_session where run='other'");
  assert.equal(move(), 8);
  assert.equal(move(), 8);
  assert.throws(() => move(actor, { ...p, reason: "another reason" }));
  const cancel = {
    lesson: 1,
    previous: p.start,
    previousRoom: "B",
    reason: "Cancel after review",
  };
  const reject = randomUUID();
  assert.equal(op.apply(actor, run, reject, 8, "tdDecline", cancel), 9);
  assert.equal(op.view(actor, run).sessions.length, 1);
  const cid = randomUUID();
  assert.throws(() => op.apply(actor, run, cid, 8, "tdCancel", cancel));
  assert.equal(op.apply(actor, run, cid, 9, "tdCancel", cancel), 10);
  assert.equal(op.apply(actor, run, cid, 9, "tdCancel", cancel), 10);
  assert.equal(op.view(actor, run).sessions.length, 0);
  assert.equal(op.view(actor, run).lessons, 2);
  assert.throws(() =>
    op.apply(actor, run, randomUUID(), 10, "session", {
      lesson: 1, room: "B", mode: "recorded", start: p.start,
      reason: "Cannot replace required live teaching with a recording",
    }),
  );
  op.apply(actor, run, randomUUID(), 10, "session", {
    lesson: 1,
    room: "B",
    mode: "live",
    start: p.start,
    reason: "Replacement session",
  });
  const view = op.view(actor, run);
  assert.equal(view.sessions[0].moveRevision, 10);
  const entry = {
    verified: true,
    org: actor.org,
    tenant: actor.tenant,
    run,
    registration: "reg",
    lesson: 1,
    start: p.start,
    room: "B",
    evidence: "ev",
    expires: "2099-01-01",
    live: "https://teams.microsoft.com/meet/1234",
    moveRevision: 8,
  };
  assert.deepEqual(
    resources(
      {
        org: actor.org,
        tenant: actor.tenant,
        runs: { [run]: { registration: "reg", classroom: { 1: entry } } },
      },
      run,
      actor,
      view,
      () => true,
    ),
    [],
  );
  const saved = JSON.parse(db.prepare("select state from edu_run").get().state);
  assert.equal(saved.tdDecisions.length, 3);
  saved.attended.push({ lesson: 1, evidence: "kept" });
  db.prepare("update edu_run set state=?").run(JSON.stringify(saved));
  assert.throws(() =>
    op.apply(actor, run, randomUUID(), 11, "tdCancel", cancel),
  );
  assert.equal(op.view(actor, run).sessions.length, 1);
  db.close();
});
