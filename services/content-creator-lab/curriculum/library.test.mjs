import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { snapshot, schema } from "./build.mjs";
import { pack, plans } from "./pilots.mjs";
import { annual } from "./year.mjs";
import { manifest, compare, fork } from "../web/revisions.js";
import { handout } from "./player.mjs";
import { project } from "../education/connector.mjs";
import { validate } from "../web/course.js";
test("portable private schema, no auto-release or duplicate teaching module", async () => {
  const db = new DatabaseSync(":memory:");
  snapshot(db);
  const count = (q) => db.prepare(q).get().n;
  assert.equal(count("select count(*) n from lesson"), 255);
  assert.equal(
    count("select count(*) n from programme_module where module_id='ledgers'"),
    2,
  );
  assert.equal(
    count(
      "select planned_minutes n from workload where programme_id='accounts'",
    ),
    360,
  );
  assert.equal(
    count("select mapped_sessions n from workload where programme_id='year'"),
    48,
  );
  assert.equal(
    count(
      "select count(*) n from material where audience='practice' and kind in ('answer','notes','markScheme','rubric')",
    ),
    0,
  );
  assert.throws(() => db.exec("update programme set status='approved'"));
  assert.throws(() =>
    db.exec("update material set audience='practice' where kind='answer'"),
  );
  db.close();
  const pg = new PGlite();
  try {
    await pg.exec(
      "create schema private_curriculum; set search_path=private_curriculum;" +
        schema,
    );
  } finally {
    await pg.close();
  }
});
test("all pilots validate, unsupported institutions fail, learner projections omit notes and keys", () => {
  for (const [id, , orgs] of plans) {
    for (const org of orgs.split(" ")) {
      const c = pack(id, org);
      c.classes[0].content.markScheme = "PRIVATE-KEY";
      c.classes[0].content.slides[0].notes = "PRIVATE-NOTE";
      assert.doesNotMatch(handout(c), /PRIVATE-/);
      assert.doesNotMatch(JSON.stringify(project(c, org)), /PRIVATE-/);
      assert.throws(() => project(c, "wrong"));
    }
    assert.throws(() => pack(id, "unknown"));
  }
  assert.throws(() => annual("dispatchdeck"));
  assert.equal(project(annual("unipathway"), "unipathway").classes.length, 48);
});
test("added, removed, reordered and changed outcomes require review and preserve source", () => {
  const c = pack("accounts", "skillfinch"),
    original = JSON.stringify(c);
  const next = manifest(c);
  next.version = "next";
  next.assessment = "Revised format";
  next.outcomes.reverse();
  next.outcomes.pop();
  next.outcomes[1].objective = "New outcome";
  next.outcomes.push({ key: "new-unit", objective: "New unit" });
  const report = compare(c, next);
  assert.equal(report.assessment, true);
  assert.deepEqual(report.removed, ["journal"]);
  const d = fork(c, next, (title) => ({ title }));
  assert.equal(d.classes[0].content.title, c.classes[3].content.title);
  assert.equal(d.classes[1].content.answer, undefined);
  assert.throws(() => validate(d, true));
  assert.equal(JSON.stringify(c), original);
  assert.throws(() => compare(c, { ...next, school: "Unexpected" }));
  assert.throws(() =>
    compare(c, { ...next, outcomes: [...next.outcomes, next.outcomes[0]] }),
  );
});
test("no script injection or stale automatic practice after edits", () => {
  const c = pack("accounts", "skillfinch");
  c.title = "</script><script>alert(1)</script>";
  c.classes[0].content.quiz = "Changed prompt";
  const html = handout(c);
  assert.equal(html.match(/<script>/g).length, 1);
  assert.equal(html.match(/"practice":/g).length, 3);
});
import { tools } from "./tools.mjs";
test("local tools restrict discovery and deny marks, cross-institution data and mutations", () => {
  const db = new DatabaseSync(":memory:");
  snapshot(db);
  const handle = tools(db, "stemcoach");
  const call = (name, args = {}) =>
    handle({ id: 3, method: "tools/call", params: { name, arguments: args } });
  assert.equal(
    call("lesson_briefs", { id: "accounts" }).result.content[0].text,
    "[]",
  );
  assert.match(
    call("lesson_briefs", { id: "algebra" }).result.content[0].text,
    /factorising/,
  );
  assert.ok(call("review_queue", { id: "algebra", org: "unipathway" }).error);
  for (const metric of ["teaching_load","material_coverage"]) {
    assert.equal(call(metric, {id:"accounts"}).result.content[0].text, "[]");
    assert.ok(JSON.parse(call(metric, {id:"algebra"}).result.content[0].text).length);
  }
  assert.ok(call("publish").error);
  assert.ok(call("constructor").error);
  assert.throws(() => tools(db, "unrecognised"));
  db.close();
});
import { advance } from "./assessment.mjs";
import { questions, long, paper } from "./paper.mjs";
test("independent practice totals and no tutor long-form solutions in HTML", () => {
  assert.equal(questions.length, 35);
  assert.equal(questions.length * 2 + long.length * 15, 100);
  assert.equal(new Set(questions.map((q) => q.prompt)).size, 35);
  for (const q of questions)
    assert(q.options[q.key] && new Set(q.options).size === 3 && q.why);
  for (const q of long) assert(!paper().includes(q[2]));
});
test("human-only, independent review, appeal and policy boundaries", () => {
  const s = {
    org: "s",
    policy: "human_only",
    phase: "submitted",
    assistant: "bot",
    assessor: "a",
    moderator: "m",
    learner: "l",
    appealReviewer: "r",
    history: [],
    rubric: "r1",
    maxima: [2, 3],
  };
  const actor = (role) => ({ org: s.org, id: s[role], role, mfa: true });
  const p = { reason: "fictional evidence", fullReview: true, marks: [2, 2] };
  assert.throws(() =>
    advance(s, actor("assistant"), "suggest", { text: "x", reason: "test" }),
  );
  assert.throws(() =>
    advance(s, { ...actor("assessor"), org: "x" }, "mark", p),
  );
  assert.throws(() =>
    advance(s, actor("assessor"), "mark", { ...p, marks: [3, 2] }),
  );
  const marked = advance(s, actor("assessor"), "mark", p);
  assert.throws(() =>
    advance(
      { ...marked, moderator: "a" },
      { ...actor("moderator"), id: "a" },
      "confirm",
      p,
    ),
  );
  const reviewed = advance(marked, actor("moderator"), "confirm", p);
  const appeal = advance(reviewed, actor("learner"), "appeal", p);
  const back = advance(appeal, actor("appealReviewer"), "reassess", p);
  const again = advance(back, actor("assessor"), "mark", {
    ...p,
    marks: [2, 3],
  });
  assert.equal(again.history.length, 5);
  assert.deepEqual(again.history[0].marks, [2, 2]);
  assert.deepEqual(s.history, []);
  assert.throws(() =>
    advance({ ...s, policy: "external" }, actor("assessor"), "mark", p),
  );
});
import { reviewStore } from "./review-store.mjs";
test("private gradebook rehearsal isolates tenants, retries and challenged marks", () => {
  const db = new DatabaseSync(":memory:");
  const s = {
    org: "skillfinch",
    tenant: "mock-centre",
    attempt: "a1",
    rubric: "r2",
    maxima: [2, 3],
    policy: "internal_formative",
    allowSuggestions: true,
    learner: "student",
    assistant: "bot",
    assessor: "tutor",
    moderator: "other",
    appealReviewer: "panel",
  };
  const { open, submit } = reviewStore(db);
  assert.throws(() => open({ ...s, assistant: s.assessor }));
  assert.throws(() => open({ ...s, policy: "human_only" }));
  open(s);
  const actor = (role) => ({
    role,
    id: s[role],
    mfa: true,
    org: s.org,
    tenant: s.tenant,
  });
  const step = (action, revision, extra = {}) => ({
    attempt: s.attempt,
    action,
    request: "req-" + revision,
    revision,
    payload: { reason: "synthetic criterion evidence", ...extra },
  });
  const draft = step("suggest", 0, { text: "Check the subtotal." });
  assert.throws(() =>
    submit({ ...actor("assistant"), tenant: "other" }, draft),
  );
  assert.throws(() =>
    submit(
      actor("assistant"),
      step("suggest", 0, { marks: [1, 1], text: "x" }),
    ),
  );
  assert.equal(submit(actor("assistant"), draft), 1);
  assert.equal(submit(actor("assistant"), draft), 1);
  assert.throws(() =>
    submit(actor("assistant"), step("suggest", 0, { text: "edited" })),
  );
  const mark = step("mark", 1, { fullReview: true, marks: [2, 2] });
  assert.throws(() => submit(actor("assessor"), { ...mark, revision: 0 }));
  assert.equal(submit(actor("assessor"), mark), 2);
  assert.throws(() => submit(actor("assessor"), step("confirm", 2)));
  assert.equal(submit(actor("moderator"), step("confirm", 2)), 3);
  assert.equal(submit(actor("learner"), step("appeal", 3)), 4);
  assert.equal(
    reviewStore(db).submit(actor("appealReviewer"), step("reassess", 4)),
    5,
  );
  assert.equal(
    submit(
      actor("assessor"),
      step("mark", 5, { fullReview: true, marks: [2, 3] }),
    ),
    6,
  );
  assert.equal(submit(actor("moderator"), step("confirm", 6)), 7);
  const stored = JSON.parse(
    db.prepare("select body from mock_review").get().body,
  );
  assert.deepEqual(stored.history[1].marks, [2, 2]);
  assert.deepEqual(stored.marks, [2, 3]);
  assert.equal(db.prepare("select count(*) n from mock_change").get().n, 7);
  db.close();
});
