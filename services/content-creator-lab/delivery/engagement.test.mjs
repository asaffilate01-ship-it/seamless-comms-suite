import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { engagement } from "./engagement.mjs";
import { change } from "./casework.mjs";
import { pack } from "../curriculum/pilots.mjs";
import { previewEdition, readChoice } from "../web/editions.js";
import JSZip from "jszip";

test("65 assigned registrations, private voting, retry, closure, separation and audit", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const scope = { org: "skillfinch", tenant: "one", mfa: true };
  const config = { ...scope, runs: {} },
    poll = engagement(db, config);
  for (let n = 0; n < 66; n++)
    config.runs[n] = {
      staff: { learner: "student" + n, tutor: "teacher" },
      plan: "accounts",
      pollGroup: n === 65 ? "elsewhere" : "room",
    };
  const tutor = { ...scope, id: "teacher", role: "tutor" };
  const view = { phase: "studying" },
    course = pack("accounts", scope.org);
  const open = {
    action: "pollOpen",
    request: "A",
    payload: { question: "Which account?", options: ["Stock", "Bank"] },
  };
  const first = poll(0, tutor, view, course, open);
  assert.equal(first.id, poll(0, tutor, view, course, open).id);
  assert.throws(() => poll(0, tutor, view, course, { ...open, request: "B" }));
  assert.equal(poll(65, tutor, view, course).id, undefined);
  assert.equal(
    poll(1, tutor, view, { ...course, version: "changed" }).id,
    undefined,
  );
  for (let i = 0; i < 65; i++) {
    const learner = { ...scope, id: "student" + i, role: "learner" };
    const vote = {
      action: "pollVote",
      request: "r" + i,
      payload: { poll: first.id, choice: i % 2 },
    };
    assert.throws(() => poll(i, learner, view, course, open));
    assert.throws(() =>
      poll(i, { ...learner, tenant: "other" }, view, course, vote),
    );
    assert.throws(() =>
      poll(i, { ...learner, mfa: false }, view, course, vote),
    );
    const result = poll(i, learner, view, course, vote);
    assert.equal(result.counts, undefined);
    assert.equal(result.choice, i % 2);
    assert.deepEqual(result, poll(i, learner, view, course, vote));
    assert.throws(() =>
      poll(i, learner, view, course, {
        ...vote,
        request: "retry" + i,
        payload: { poll: first.id, choice: 1 - (i % 2) },
      }),
    );
  }
  const final = poll(0, tutor, view, course, {
    action: "pollClose",
    request: "closed",
    payload: { poll: first.id },
  });
  assert.deepEqual(final.counts, [33, 32]);
  assert.ok(final.closed);
  assert.throws(() =>
    poll(0, { ...scope, id: "student0", role: "learner" }, view, course, {
      action: "pollVote",
      request: "late",
      payload: { poll: first.id, choice: 0 },
    }),
  );
  assert.equal(db.prepare("SELECT count(*) n FROM lesson_event").get().n, 67);
});
test("lesson observation requires assessor and independent moderator", () => {
  const s = {},
    actor = { id: "a", role: "assessor" },
    p = { kind: "competence", date: "2030-01-01", evidence: "proof" };
  const add = (lesson) =>
    change(
      s,
      actor,
      "openAction",
      { ...p, lesson },
      "2026-12-25",
      { lessons: 16, phase: "studying" },
      "ref",
    );
  assert.throws(() => add(17));
  add(2);
  const verify = (id) =>
    change(
      s,
      { id, role: "moderator" },
      "checkAction",
      { item: "ref", evidence: "other" },
      "2026-12-25",
    );
  assert.throws(() => verify("a"));
  verify("b");
  assert.equal(s.casework[0].lesson, 2);
  assert.equal(s.casework[0].closed.by, "b");
});
test("master comparison preserves variants, detects collisions, rejects wrong scopes and slide identity changes", () => {
  const a = pack("accounts", "skillfinch"),
    b = structuredClone(a),
    c = pack("accounts", "unipathway"),
    orgs = ["skillfinch", "unipathway"];
  b.version = "next";
  b.classes[0].content.explanation = "Revised explanation";
  c.classes[1].content.lab = "Local workshop";
  c.classes[0].content.slides[1].support = "Local support";
  const before = JSON.stringify(c);
  const report = previewEdition(a, b, c, orgs);
  const result = report.apply("local-v2");
  assert.equal(result.classes[0].content.explanation, "Revised explanation");
  assert.equal(result.classes[1].content.lab, "Local workshop");
  assert.equal(result.classes[0].content.slides[1].support, "Local support");
  assert.equal(before, JSON.stringify(c));
  assert.equal(result.code, c.code);
  assert.throws(() => previewEdition(a, b, c, ["unipathway"]));
  c.classes[0].content.explanation = "Other";
  assert.throws(() => previewEdition(a, b, c, orgs).apply("v3"));
  b.classes[0].content.slides.reverse();
  assert.throws(() => previewEdition(a, b, c, orgs));
});
test("H5P text import keeps key separate, rejects scripts, multiple keys and unsupported libraries", async () => {
  const file = async (
    question,
    mainLibrary = "H5P.MultiChoice",
    correct = false,
  ) => {
    const z = new JSZip();
    z.file("h5p.json", JSON.stringify({ mainLibrary }));
    z.file(
      "content/content.json",
      JSON.stringify({
        question,
        answers: [
          { text: "One", correct: true },
          { text: "Two", correct },
        ],
      }),
    );
    z.file("untrusted.js", "throw Error()");
    const data = await z.generateAsync({ type: "uint8array" });
    return readChoice(
      {
        name: "exercise.h5p",
        size: data.length,
        arrayBuffer: async () => data,
      },
      JSZip,
    );
  };
  const item = await file("<p>How many?</p>");
  assert.equal(item.answer, "One");
  assert.equal(item.quiz, "How many?\n1. One\n2. Two");
  await assert.rejects(file("<script>bad</script>"));
  await assert.rejects(file("example", "H5P.Video"));
  await assert.rejects(file("example", undefined, true));
});

import { gradePreview } from "./engagement.mjs";
test("synthetic AGS preview needs closure, internal completion and director access", () => {
  const actor = { role: "director", org: "skillfinch", tenant: "test" },
    transcript = {
      reference: "t",
      total: 6,
      maximum: 8,
      date: "2026-12-25T10:00:00Z",
    },
    academic = { phase: "closed", transcript },
    info = { graduation: {} };
  assert.equal(
    gradePreview({ ...actor, role: "learner" }, "r", academic, info),
    undefined,
  );
  assert.equal(gradePreview(actor, "r", academic, {}), undefined);
  const a = gradePreview(actor, "r", academic, info);
  assert.equal(a.score.scoreGiven, 6);
  assert.equal(a.score.scoreMaximum, 8);
  assert.notEqual(
    a.score.userId,
    gradePreview(actor, "other", academic, info).score.userId,
  );
  assert.throws(() =>
    gradePreview(
      actor,
      "r",
      { ...academic, transcript: { ...transcript, total: 9 } },
      info,
    ),
  );
});
import { recordSummary } from "./engagement.mjs";
test("inactivity check is scoped, respects an agreed pause and ignores future lessons", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const actor = {
    org: "test",
    tenant: "site",
    mfa: true,
    id: "teacher",
    role: "tutor",
  };
  const rule = { enabled: true, days: 7, evidence: "support-plan" };
  const config = {
    org: "test",
    tenant: "site",
    runs: {
      abc: {
        staff: { tutor: "teacher", learner: "student" },
        supportRule: rule,
      },
    },
  };
  db.exec(`create table edu_run(org,tenant,run,state);insert into edu_run values('test','site','abc','{"attended":[]}');
 create table edu_decision(run,org,tenant,at,action,revision);insert into edu_decision values('abc','test','site','2026-12-10','session',1);
 create table exam_log(run,action,at);`);
  engagement(db, config);
  const now = Date.parse("2026-12-25");
  const checkAt = (start) =>
    recordSummary(
      db,
      config,
      "abc",
      actor,
      {
        phase: "studying",
        sessions: [{ lesson: 1, start, finish: start + 1000 }],
      },
      {},
      now,
    );
  const start = Date.parse("2026-12-10");
  assert.equal(checkAt(start).supportSignal.days, 15);
  assert.equal(checkAt(now + 1000).supportSignal, undefined);
  rule.pauseUntil = "2027-01-01";
  assert.equal(checkAt(start).supportSignal, undefined);
  delete rule.pauseUntil;
  db.prepare("insert into study_activity values(?,?,?)").run(
    "abc",
    "student",
    now,
  );
  assert.equal(checkAt(start).supportSignal, undefined);
});
