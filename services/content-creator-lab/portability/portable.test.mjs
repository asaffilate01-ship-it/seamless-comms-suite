import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import JSZip from "jszip";
import { catalog } from "../catalog.js";
import { runtime } from "./runtime.mjs";
import { records, analytics } from "./records.mjs";
import { packCourse, questionArchive } from "./pack.mjs";
import { rehearsal, bankFor } from "./practice.mjs";

test("every institution exports practice keys separately from learner packages", async () => {
  const run = rehearsal();
  for (const [org, course] of Object.entries(catalog)) {
    const c = structuredClone(course);
    const lesson = c.classes[0].content;
    lesson.slides[0].notes =
      lesson.answer =
      lesson.markScheme =
      lesson.rubric =
        "NEVER_SHARE_PRIVATE";
    for (const format of ["scorm12", "scorm2004"]) {
      const zip = await JSZip.loadAsync(await packCourse(c, format), {
        checkCRC32: true,
      });
      assert.deepEqual(Object.keys(zip.files), [
        "imsmanifest.xml",
        "index.html",
      ]);
      const page = await zip.file("index.html").async("string");
      assert(!page.includes("NEVER_SHARE_PRIVATE"));
      assert(page.includes("API_1484_11"));
    }
    const bank = bankFor(org);
    const qti = await JSZip.loadAsync(await questionArchive(bank), {
      checkCRC32: true,
    });
    assert.equal(Object.keys(qti.files).length, bank.length + 1);
    const { attempt } = run(org, "staff", { action: "start", extra: 5 });
    assert(attempt.items.length && !JSON.stringify(attempt).includes('"key":'));
    assert.equal(run(org, "other", { action: "resume" }).attempt, null);
  }
});
test("resume, stale autosave, server timeout and isolated event delivery", async () => {
  const db = new DatabaseSync(":memory:");
  let now = 1000;
  const identity = {
    org: "unipathway",
    role: "learner",
    tenant: "one",
    id: "test",
    mfa: true,
  };
  const open = (opts) => records(db, { ...identity, ...opts }, () => now);
  const r = open(),
    bank = bankFor(identity.org);
  const a = r.start("v1", bank, { [bank[0].outcome]: 1 }, 1, 1);
  assert.throws(() => open({ mfa: false }));
  for (const change of [
    { tenant: "two" },
    { id: "stranger" },
    { org: "aviation" },
  ]) {
    const other = open(change);
    assert.throws(() => other.resume(a.id));
    assert.deepEqual(other.pending(), []);
  }
  const choice = a.items[0].options.indexOf(bank[0].options[bank[0].key]);
  r.answer(a.id, 0, { index: 0, choice });
  assert.throws(() => r.answer(a.id, 0, { index: 0, choice: 0 }));
  assert.throws(() => r.submit(a.id, 0));
  now += 61000;
  assert.equal(open().resume(a.id).answers[0], choice);
  now += 60000;
  const done = r.answer(a.id, 1, { index: 0, choice: (choice + 1) % 3 });
  assert.deepEqual(done.result, { raw: 1, max: 1, expired: true, revise: [] });
  assert.deepEqual(r.submit(a.id, 0), done);
  const first = r.pending();
  assert.equal(first.length, 2);
  assert.equal(await r.drain(async () => ({ status: 503 })), 2);
  assert.deepEqual(r.pending(), first);
  const sent = [];
  assert.equal(
    await r.drain(async (req) => {
      sent.push(JSON.parse(req.body));
      return { status: 204 };
    }),
    0,
  );
  assert.deepEqual(sent, first);
  assert.throws(() => analytics(db, identity, "v1"));
  assert.equal(
    analytics(db, { ...identity, role: "assessor" }, "v1")[0].proportionCorrect,
    1,
  );
  db.close();
});
test("runtime rejects invalid state, unsupported fields and failed storage", () => {
  const r = runtime(true, {}, () => false);
  assert.equal(r.Commit(""), "false");
  assert.equal(r.Initialize(""), "true");
  assert.equal(r.SetValue("cmi.progress_measure", "2"), "false");
  assert.equal(r.SetValue("cmi.learner_id", "any"), "false");
  assert.equal(r.Commit(""), "false");
  assert.equal(r.Terminate(""), "false");
});
test("course scopes, context, answer explanations and targeted revision", () => {
  const run = rehearsal();
  const go = (body) => run("skillfinch", "one", body);
  const plans = go({ action: "resume" }).programmes;
  assert.throws(() => go({ action: "start", plan: "no-such-pack", extra: 0 }));
  const first = go({ action: "start", plan: plans[0].id, extra: 0 });
  assert.equal(first.review.length, 0);
  assert.throws(() => go({ action: "start", extra: 0 }));
  const done = go({ action: "submit", id: first.attempt.id, revision: 0 });
  assert(done.review.every((r) => r.why && r.answer));
  const retry = go({ action: "start", revise: true, extra: 0 });
  assert.deepEqual(
    new Set(retry.attempt.items.map((q) => q.outcome)),
    new Set(done.attempt.result.revise),
  );
  assert.equal(retry.selected, plans[0].id);
  const bank = bankFor("skillfinch");
  assert(
    bank.some((q) => q.prompt.includes("£2,400") && q.prompt.includes("£810")),
  );
});
