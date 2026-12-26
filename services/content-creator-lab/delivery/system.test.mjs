import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { randomUUID, randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync } from "node:fs";
import { lifecycle } from "./lifecycle.mjs";
import { statistics, exams } from "./intelligence.mjs";
import { exchange } from "../education/exchange.mjs";
import { institutions } from "../education/connector.mjs";
import { pack, pathwaysFor } from "../curriculum/pilots.mjs";
import { operations, rehearsalStaff } from "./operations.mjs";
function fixture(t, org = "skillfinch") {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const tenant = randomUUID(),
    id = randomUUID(),
    staff = Object.fromEntries(
      Object.keys(rehearsalStaff).map((r) => [r, randomUUID()]),
    );
  const actor = (role) => ({ id: staff[role], role, org, tenant, mfa: true });
  const plan = pathwaysFor(org)[0].id,
    course = pack(plan, org);
  const reg = {
    plan,
    staff,
    market: "UK",
    personalLiability: {
      verified: true,
      learner: staff.learner,
      evidence: "signed",
      maxMinor: 5000,
    },
    exchange: {
      course: randomUUID(),
      revision: 1,
      subject: randomUUID(),
      allowReturn: true,
    },
  };
  const config = {
    org,
    tenant,
    runs: { [id]: reg },
    connection: {
      key: randomBytes(32).toString("hex"),
      expires: "2099-01-01",
      enabled: true,
    },
    contracts: {},
    receipts: {},
  };
  const op = operations(db, staff);
  const assigned = new Map([[id, { op, staff, course }]]);
  let clock = Date.parse("2026-12-08T00:10:00Z");
  const book = lifecycle(db, config, () => clock);
  const academic = { phase: "studying", route: "private", budget: 7000 };
  const act = (
    role,
    action,
    p,
    request = randomUUID(),
    revision = book.view(id, actor(role)).revision,
  ) =>
    book.apply(
      id,
      actor(role),
      { revision, request, action, payload: { reason: "Test evidence", ...p } },
      academic,
    );
  return {
    db,
    id,
    staff,
    reg,
    actor,
    config,
    assigned,
    op,
    course,
    book,
    act,
    academic,
    now: () => clock,
    advance: (n) => (clock += n),
  };
}
test("seven full grace days, signed personal debt only, reviewed restriction, protected access and payment restoration", (t) => {
  const { id, actor, book, act, advance, config } = fixture(t);
  const reference = "one",
    invoice = {
      reference,
      minor: 3000,
      payer: "learner",
      evidence: "signed",
      due: "2026-12-01",
    };
  assert.throws(() =>
    act("finance", "invoice", { ...invoice, evidence: "guess" }),
  );
  const payment = { reference, receipt: "receipt01", minor: 3000 };
  const req = randomUUID();
  act("finance", "invoice", invoice, req, 0);
  act("finance", "invoice", invoice, req, 0);
  const decision = { reference, evidence: "proof" };
  assert.throws(() => act("director", "restrict", decision));
  assert.equal(book.access(id, actor("learner"), 0, true), true);
  advance(86400000);
  assert.equal(
    book.view(id, actor("director")).fees[0].next,
    "Director review required",
  );
  assert.ok(book.access(id, actor("learner"), 1));
  assert.throws(() => act("finance", "restrict", decision));
  act("director", "restrict", decision);
  assert.ok(book.access(id, actor("learner"), 0));
  assert.equal(book.access(id, actor("learner"), 1), false);
  for (const protection of ["dispute", "arrangement"]) {
    act("finance", protection, decision);
    assert.ok(book.access(id, actor("learner"), 1));
    assert.throws(() => act("director", "restrict", decision));
    act("director", "resolve", decision);
    assert.ok(book.access(id, actor("learner"), 1));
    act("director", "restrict", decision);
  }
  assert.throws(() => act("finance", "allocate", payment));
  config.receipts.receipt01 = {
    org: config.org,
    tenant: config.tenant,
    run: id,
    invoice: reference,
    minor: 3000,
    currency: "GBP",
    settled: true,
    verified: true,
  };
  act("finance", "allocate", payment);
  assert.ok(book.access(id, actor("learner"), 1));
  assert.throws(() => act("finance", "allocate", payment));
  assert.equal(book.view(id, actor("learner")).fees[0].balance, 0);
  assert.throws(() =>
    book.view(id, { ...actor("finance"), tenant: randomUUID() }),
  );
});
test("funder debt never follows the learner, deadlines require an existing verified schedule", (t) => {
  const { act, id, actor, book, config, academic } = fixture(t);
  academic.route = "public";
  const invoice = {
    reference: "A",
    payer: "funder",
    minor: 4000,
    contract: "C",
    evidence: "claim1",
  };
  act("finance", "invoice", invoice);
  const next = () => book.view(id, actor("finance")).fees[0].next;
  assert.match(next(), /Verify contract/);
  assert.equal(book.view(id, actor("learner")).fees.length, 0);
  const p = { reference: "A", evidence: "ticket" };
  assert.throws(() => act("finance", "claim", p));
  config.contracts.C = {
    verified: true,
    org: config.org,
    tenant: config.tenant,
    run: id,
    currency: "GBP",
    payer: "funder",
    validFrom: "2026-01-01",
    validTo: "2026-12-31",
    contact: "contact1",
    funder: "agency",
    evidence: "signed",
    instalments: [
      { reference: "A", minor: 4000, claimBy: "2026-11-01", due: "2026-11-30" },
    ],
  };
  assert.match(next(), /Claim due/);
  act("finance", "claim", p);
  assert.match(next(), /Follow up/);
  act("finance", "followUp", { ...p, date: "2026-12-15" });
  assert.match(next(), /Await funder/);
  assert.throws(() => act("director", "restrict", p));
  assert.ok(book.access(id, actor("learner"), 1));
});
test("admission, asset reservation, contracted teaching hours, moderation and internal CPD", (t) => {
  const { book, act, id, actor, config, db, academic, advance } = fixture(t);
  for (const a of ["enquiry", "apply", "offer", "accept"])
    act("registrar", a, { evidence: "E" });
  const start = Date.parse("2026-12-09T09:00:00Z");
  db.prepare("INSERT INTO edu_session VALUES(?,?,?,?,?,?,?,?,?)").run(
    config.org,
    config.tenant,
    id,
    1,
    actor("tutor").id,
    "room",
    start,
    start + 5400000,
    "classroom",
  );
  config.assets = ["projector"];
  const payload = { lesson: 1, asset: "projector", evidence: "attendance" };
  act("registrar", "reserve", payload);
  assert.throws(() => act("tutor", "reserve", payload));
  advance(2 * 86400000);
  assert.throws(() => act("tutor", "timesheet", payload));
  config.staffTerms = {
    [actor("tutor").id]: {
      verified: true,
      currency: "GBP",
      contract: "T",
      hourlyMinor: 2500,
    },
  };
  act("tutor", "timesheet", payload);
  assert.equal(
    act("director", "approveHours", payload).timesheets[0].minor,
    3750,
  );
  academic.phase = "assessing";
  act("assessor", "assess", { ...payload, score: 72 });
  assert.deepEqual(book.view(id, actor("learner")).modules, []);
  act("moderator", "verifyModule", { ...payload, minutes: 90 });
  academic.lessons = 1;
  academic.phase = "closed";
  config.runs[id].plan="care16";
  assert.throws(()=>act("director","graduate",payload));
  const observation=randomUUID();
  act("assessor","openAction",{lesson:1,kind:"competence",date:"2027-01-01",evidence:"observed"},observation);
  assert.throws(()=>act("director","graduate",payload));
  act("moderator","checkAction",{item:observation,evidence:"verified"});
  assert.equal(act("director", "graduate", payload).graduation.minutes, 90);
});
test("unique cohort, KR-20, answer analysis and suppressed small groups", (t) => {
  const f = fixture(t);
  const exam = exams(f.db, f.config, f.now);
  for (let n = 0; n < 10; n++) {
    const id = randomUUID(),
      learner = randomUUID(),
      a = { ...f.actor("learner"), id: learner };
    f.config.runs[id] = { ...f.reg, staff: { ...f.staff, learner } };
    let s = exam(id, a, "studying", { action: "start" });
    assert.ok(!("key" in s.items[0]));
    assert.throws(() => exam(id, a, "studying", { action: "start" }));
    s = exam(id, a, "studying", {
      action: "answer",
      index: 0,
      choice: 0,
      revision: s.revision,
    });
    assert.deepEqual(exam(id,f.actor("tutor"),"studying",{action:"preparation"}),[]);
    exam(id, a, "studying", { action: "submit", revision: s.revision });
    const topics=exam(id,f.actor("tutor"),"studying",{action:"preparation"});
    assert.ok(topics.length&&topics.every(x=>typeof x==="string"));
    assert.throws(()=>exam(id,f.actor("finance"),"studying",{action:"preparation"}));
  }
  const result = exam(f.id, f.actor("assessor"), "studying", {
    action: "report",
  });
  assert.equal(result.n, 10);
  assert.ok(result.questions.length);
  assert.equal(statistics([]).suppressed, true);
  const data = statistics(
    Array.from({ length: 10 }, (_, i) => ({
      items: ["a", "b"].map((prompt) => ({
        prompt,
        key: 0,
        options: ["y", "n"],
        outcome: "c",
      })),
      answers: i < 5 ? [0, 0] : [1, 1],
      result: { raw: i < 5 ? 2 : 0 },
    })),
  );
  assert.equal(data.kr20, 1);
  assert.equal(data.questions[0].correlation, 1);
});
for (const org of institutions)
  test(
    org + " authenticated exchange, revision gate and approved return",
    async (t) => {
      const { db, id, actor, config, assigned, op, course, reg } = fixture(
        t,
        org,
      );
      const hub = exchange(db, config, assigned);
      assert.throws(() => hub.release(actor("director"), id));
      op.apply(actor("author"), id, "a", 0, "draft", {
        course,
        reason: "Draft prepared",
      });
      op.apply(actor("reviewer"), id, "b", 1, "review", {
        rights: "R",
        accuracy: "A",
        assessment: "B",
        accessibility: "C",
        mapping: "D",
        reason: "Checked independently",
      });
      const event = hub.release(actor("director"), id);
      const post = (action, data, tenant = config.tenant) =>
        hub.transport(
          new Headers({ authorization: "Bearer " + config.connection.key }),
          JSON.stringify({ org, tenant, action, data }),
        );
      assert.equal(post("pending", {}, randomUUID()).status, 403);
      const { data } = await post("pending", {}).json();
      assert.equal(event, data.id);
      assert.equal(data.content.modules.length, course.classes.length);
      assert.equal(post("ack", { id: event, digest: data.digest }).status, 200);
      const result = {
        id: randomUUID(),
        type: "grade",
        value: 75,
        release: event,
        module: 1,
        subject: reg.exchange.subject,
      };
      assert.equal(post("event", result).status, 403);
      assert.equal(
        post("event", {
          id: randomUUID(),
          release: event,
          type: "review",
          value: "approved",
        }).status,
        200,
      );
      for (let n = 0; n < 2; n++)
        assert.equal(post("event", result).status, 200);
      assert.equal(post("event", { ...result, value: 85 }).status, 403);
      const reference = randomUUID();
      assert.equal(
        (await post("certificate", { reference }).json()).data.valid,
        false,
      );
      config.connection.certificates = {
        [reference]: {
          org,
          tenant: config.tenant,
          verified: true,
          revoked: false,
          expires: "2099-01-01",
          evidence: "verified",
        },
      };
      assert.equal(
        (await post("certificate", { reference }).json()).data.valid,
        true,
      );
      config.connection.certificates[reference].revoked = true;
      assert.equal(
        (await post("certificate", { reference }).json()).data.valid,
        false,
      );
      if (process.env.LINK_MATRIX) {
        const { link } = await import(
          process.env.LINK_MATRIX + "/" + org + "/link.mjs"
        );
        const dir = mkdtempSync(tmpdir() + "/edu-");
        t.after(() => rmSync(dir, { recursive: true, force: true }));
        const subject = reg.exchange.subject,
          reviewer = randomUUID();
        const c = link(
          {
            org,
            tenant: config.tenant,
            subjects: [subject],
            reviewers: [reviewer],
            origin: "https://test.invalid",
            key: config.connection.key,
            expires: "2099-01-01",
            path: dir + "/db",
          },
          async (url, o) => hub.transport(new Headers(o.headers), o.body),
        );
        t.after(() => c.close());
        db.prepare("UPDATE edu_release SET ack=NULL,decision=NULL").run();
        assert.equal((await c.cycle()).review, 1);
        c.decide(data.id, reviewer, data.digest, true);
        for (const [type, value] of Object.entries({
          grade: 92,
          progress: 87,
          minutes: 24,
          attendance: "present",
          iqa: "sampled",
          completion: "completed",
        }))
          c.record(randomUUID(), event, subject, type, value, 1);
        assert.equal((await c.cycle()).pending, 0);
      }
    },
  );
test("case tasks and verified mailbox receipts stay within scope", (t) => {
  const f = fixture(t);
  f.reg.mailbox = "office";
  const msg = {
    mailbox: "office",
    tenant: f.config.tenant,
    org: f.config.org,
    run: f.id,
    verified: true,
    date: "2026-12-01",
    thread: "thread",
    direction: "incoming",
    receipt: "reference",
    privateBody: "excluded",
  };
  f.config.mailIndex = [
    msg,
    { ...msg, tenant: randomUUID() },
    { ...msg, verified: false },
    { ...msg, run: randomUUID() },
  ];
  f.act("registrar", "enquiry", { evidence: "enquiry" });
  f.act("registrar", "task", { evidence: "task", date: "2026-12-01" });
  const v = f.book.view(f.id, f.actor("director"));
  assert.equal(v.correspondence.length, 1);
  assert.ok(v.tasks[0].overdue);
  assert.equal(v.correspondence[0].privateBody, undefined);
  assert.equal(f.book.view(f.id, f.actor("learner")).tasks, undefined);
  f.act("director", "completeTask", { task: "task", evidence: "done" });
  assert.throws(() =>
    f.act("director", "completeTask", { task: "task", evidence: "done" }),
  );
});
test("reminder suppression and targeted practice leave original mark intact", (t) => {
  const f = fixture(t);
  f.act("finance", "invoice", {
    reference: "one",
    minor: 300,
    payer: "learner",
    evidence: "signed",
    due: "2026-12-01",
  });
  f.act("finance", "reminder", { reference: "one", evidence: "receipt" });
  assert.throws(() =>
    f.act("finance", "reminder", { reference: "one", evidence: "again" }),
  );
  const exam = exams(f.db, f.config, f.now);
  const send = (action, p = {}) =>
    exam(f.id, f.actor("learner"), "studying", { action, ...p });
  const a = send("start");
  assert.throws(() => send("drill"));
  const result = send("submit", { revision: a.revision });
  const drill = send("drill");
  assert.ok(drill.remaining > 0 && !Object.hasOwn(drill.item, "key"));
  assert.ok(send("respond", { revision: 0, choice: 0 }).feedback);
  assert.throws(() => send("respond", { revision: 0, choice: 0 }));
  assert.deepEqual(send("view").result, result.result);
});
import {
  resources,
  reviewed,
  examWindow,
  commissioning,
} from "./commission.mjs";
test("scoped classroom release, recording consent and external decision evidence", (t) => {
  const { reg, id, actor, config, book, act } = fixture(t);
  const now = Date.now(),
    start = now - 1000;
  reg.registration = randomUUID();
  const entry = {
    verified: true,
    registration: reg.registration,
    org: config.org,
    tenant: config.tenant,
    run: id,
    expires: "2099-01-01",
    evidence: "check",
    start,
    lesson: 1,
    live: "https://teams.microsoft.com/meet/1234",
  };
  reg.classroom = { 1: entry };
  const session = { start, finish: now + 60000, lesson: 1, mode: "live" };
  const list = () =>
    resources(
      config,
      id,
      actor("learner"),
      { sessions: [session] },
      book.access,
    );
  assert.equal(list()[0].kind, "live");
  entry.live = "https://teams.microsoft.com.invalid/meet/1234";
  assert.deepEqual(list(), []);
  session.finish = now - 1;
  config.recordingOrigins = ["https://training.invalid"];
  Object.assign(entry, {
    recording: "https://training.invalid/private/1",
    consent: "consent",
    release: true,
  });
  assert.deepEqual(list(), []);
  entry.captions = "captions";
  assert.equal(list()[0].kind, "recording");
  entry.tenant = randomUUID();
  assert.deepEqual(list(), []);
  reg.requireEQA = true;
  assert.ok(commissioning(config).issues.length);
  const decision = { phase: "decision", revision: 8 };
  assert.equal(reviewed(config, id, decision), false);
  reg.externalReview = {
    ...entry,
    tenant: config.tenant,
    status: "confirmed",
    revision: 8,
    reviewer: actor("assessor").id,
  };
  assert.equal(reviewed(config, id, decision), false);
  reg.externalReview.reviewer = randomUUID();
  assert.ok(reviewed(config, id, decision));
  assert.equal(reviewed(config, id, { ...decision, revision: 9 }), false);
  act("assessor", "observe", { evidence: "origin" });
  assert.equal(book.view(id, actor("learner")).incidents, undefined);
  assert.throws(() =>
    act("assessor", "resolveObservation", {
      reference: "origin",
      evidence: "review",
    }),
  );
  act("director", "resolveObservation", {
    reference: "origin",
    evidence: "review",
  });
  assert.ok(book.view(id, actor("moderator")).incidents[0].resolution);
});
test("exam booking includes the approved extra time", () => {
  const day = Date.parse("2026-12-15T11:00:00Z");
  const cfg = {
    examMinutes: 30,
    extraMinutes: 10,
    examWindow: {
      opens: "2026-12-15T11:00:00Z",
      closes: "2026-12-15T11:40:00Z",
      approved: true,
      evidence: "authority",
    },
  };
  examWindow(cfg, day);
  assert.throws(() => examWindow(cfg, day - 1));
  assert.throws(() => examWindow(cfg, day + 1));
});


import { reviewBatch, verifiedPay } from "./handoff.mjs";
import { bankFor } from "../portability/practice.mjs";

test("adaptive recall survives resume, keeps scores fixed and limits activity to assigned reviewers", (t) => {
  const f = fixture(t);
  const exam = exams(f.db, f.config, f.now);
  const use = (action, data = {}) =>
    exam(f.id, f.actor("learner"), "studying", { action, ...data });
  const history = () => exam(f.id, f.actor("moderator"), "studying", { action: "timeline" });
  const start = use("start");
  use("focusLost", { revision: start.revision });
  assert.equal(history().flags, 1);
  assert.throws(() => use("timeline"));
  assert.throws(() => exam(f.id, { ...f.actor("assessor"), tenant: randomUUID() },
    "studying", { action: "timeline" }));
  const result = use("submit", { revision: start.revision }).result;
  assert.deepEqual(history().events.map(e => e.action), ["start", "focusLost", "submit"]);
  assert.doesNotMatch(JSON.stringify(history()), /answers|person|choice|prompt/);
  const bank = bankFor(f.config.org, f.reg.plan);
  const first = use("drill");
  const key = item => bank.find(q => q.prompt === item.prompt).key;
  let next = use("respond", { revision: 0, choice: (key(first.item) + 1) % first.item.options.length });
  assert.equal(next.remaining, first.remaining + 1);
  assert.deepEqual(use("drill"), next);
  let repeats = 0;
  for (let i = 0; next.item && i <= bank.length + 1; i++) {
    if (next.item.prompt === first.item.prompt) repeats++;
    next = use("respond", { revision: next.revision, choice: key(next.item) });
  }
  assert.equal(repeats, 2);
  assert.equal(next.topics, 0);
  assert.deepEqual(use("view").result, result);
});

test("review tasks are scoped, reproducible and withdrawn immediately on dispute", (t) => {
  const { book, config, actor, act, advance, reg } = fixture(t);
  const batch = (user = actor("finance")) => reviewBatch(config, user, book);
  config.runs[randomUUID()] = { ...reg, staff: { ...reg.staff, finance: randomUUID() } };
  act("finance", "invoice", { reference: "A", payer: "learner", minor: 500,
    evidence: "signed", due: "2026-12-01" });
  const snapshot = batch();
  assert.equal(snapshot.tasks.length, 1);
  assert.equal(snapshot.tasks[0].kind, "Review reminder");
  assert.deepEqual(snapshot, batch());
  assert.throws(() => batch(actor("learner")));
  assert.throws(() => batch({ ...actor("finance"), mfa: false }));
  assert.throws(() => batch({ ...actor("finance"), tenant: randomUUID() }));
  advance(86400000);
  assert.equal(batch().tasks.length, 2);
  act("finance", "dispute", { reference: "A", evidence: "case" });
  assert.deepEqual(batch().tasks, []);
  const terms = { verified: true, contract: "C", currency: "GBP", hourlyMinor: 1000 };
  const line = { contract: "C", minutes: 90, minor: 1500 };
  assert.ok(verifiedPay(terms, "GBP", line));
  assert.equal(verifiedPay({ ...terms, hourlyMinor: "1000" }, "GBP", line), false);
});

test("duplicate contractual dates cannot create a claim or a contact instruction", (t) => {
  const { book, config, actor, act, id, academic } = fixture(t);
  academic.route = "public";
  act("finance", "invoice", { reference: "A", payer: "funder", minor: 500,
    contract: "C", evidence: "claim" });
  const entry = { reference: "A", minor: 500, claimBy: "2026-12-01", due: "2026-12-09" };
  config.contracts.C = { org: config.org, tenant: config.tenant, run: id, verified: true,
    evidence: "signed", currency: "GBP", payer: "funder", contact: "contact",
    funder: "agency", validFrom: "2026-01-01", validTo: "2026-12-31",
    instalments: [entry, { ...entry, due: "2026-12-10" }] };
  const task = () => reviewBatch(config, actor("finance"), book).tasks[0];
  assert.equal(task().kind, "Verify contract");
  assert.equal(task().contact, undefined);
  assert.throws(() => act("finance", "claim", { reference: "A", evidence: "ticket" }));
  config.contracts.C.instalments.pop();
  assert.equal(task().date, entry.claimBy);
  config.contracts.C.verified = false;
  assert.equal(task().kind, "Verify contract");
});

test("commissioning detects invalid exchange, stale review and incompatible terms", (t) => {
  const { reg, config, id } = fixture(t);
  reg.mailbox = "office";
  config.staffTerms = { [reg.staff.tutor]: { verified: true, contract: "C", currency: "GBP", hourlyMinor: 1200 } };
  const view = { phase: "decision", revision: 5 };
  assert.deepEqual(commissioning(config, view).issues, []);
  reg.requireEQA = true;
  reg.registration = randomUUID();
  reg.externalReview = { verified: true, status: "confirmed", reviewer: randomUUID(),
    org: config.org, tenant: config.tenant, registration: reg.registration, run: id,
    revision: 4, expires: "2099-01-01", evidence: "checked" };
  config.connection.key = "0".repeat(64);
  config.staffTerms[reg.staff.tutor].currency = "EUR";
  reg.exchange.revision = 0;
  assert.equal(commissioning(config, view).issues.length, 4);
  reg.externalReview.revision = 5;
  assert.equal(commissioning(config, view).issues.length, 3);
});

for(const org of institutions){
 test(org+" support referrals, isolation, withdrawal and replay",t=>{
  const {id,act,book,actor}=fixture(t,org);
  const view=r=>book.view(id,actor(r));
  for(const kind of ["visa","university","employment","placement","internship","workExperience"]){
   const item=randomUUID(),p={kind,evidence:kind+"-consent"},rev=view("learner").revision;
   assert.throws(()=>act("registrar","requestSupport",p));
   act("learner","requestSupport",p,item,rev);
   act("learner","requestSupport",p,item,rev);
   assert.throws(()=>act("learner","requestSupport",{...p,evidence:kind+"again"}));
   for(const r of ["tutor","assessor","moderator","finance","author","reviewer","appealReviewer"])
    assert.equal(view(r).progression,undefined);
   assert.equal(view("learner").progression.at(-1).log,undefined);
   assert.throws(()=>book.view(id,{...actor("director"),tenant:randomUUID()}));
   assert.throws(()=>book.view(id,{...actor("registrar"),mfa:false}));
   let n=0;
   while(view("registrar").progression.at(-1).next){
    const step={item,evidence:kind+(++n),stage:view("registrar").progression.at(-1).next};
    assert.throws(()=>act("tutor","advanceSupport",step));
    assert.throws(()=>act("registrar","advanceSupport",{...step,stage:"Wrong"}));
    act("registrar","advanceSupport",step);
   }
   assert.equal(view("learner").progression.at(-1).complete,true);
   act("learner","withdrawSupport",{item,evidence:kind+"-stop"});
   assert.equal(view("registrar").progression.at(-1).log,undefined);
   assert.throws(()=>act("registrar","advanceSupport",{item,evidence:"another"}));
  }
 });
}
test("messages stay within a registration and only recipients acknowledge or reply",t=>{
 const {actor,op,course,id}=fixture(t);
 let rev=op.apply(actor("author"),id,"draft",0,"draft",{course,reason:"First draft"});
 const send=(role,action,p,request=randomUUID())=>op.apply(actor(role),id,request,rev,action,{...p,reason:"Synthetic message"});
 rev=send("tutor","message",{to:"learner"},"msg");
 assert.deepEqual(op.view(actor("director"),id).notifications,[]);
 assert.throws(()=>send("director","readMessage",{item:"msg"}));
 assert.throws(()=>send("learner","message",{to:"finance",replyTo:"msg"}));
 rev=send("learner","readMessage",{item:"msg"});
 assert.ok(op.view(actor("tutor"),id).notifications[0].readAt);
 assert.throws(()=>send("learner","readMessage",{item:"msg"}));
 rev=send("learner","message",{to:"tutor",replyTo:"msg"});
 assert.equal(op.view(actor("tutor"),id).notifications[1].replyTo,"msg");
});
import {educationTools} from "./education-mcp.mjs";
test("read-only education tools use one institution and never return records or course answers",()=>{
 for(const org of institutions){
  const handle=educationTools(org,()=>({org:"other",staff:"secret"}));
  const call=(method,params)=>handle({jsonrpc:"2.0",id:1,method,params});
  assert.ok(call("tools/list").error);
  call("initialize",{protocolVersion:"2025-06-18"});
  handle({jsonrpc:"2.0",method:"notifications/initialized"});
  assert.equal(call("tools/list").result.tools.length,5);
  const tool=(name,args)=>call("tools/call",{name,arguments:args});
  assert.ok(tool("plan_activity_review",{org:"other"}).error);
  const review=tool("plan_activity_review",{}).result;
  assert.deepEqual(JSON.parse(review.content[0].text),review.structuredContent);
  const {queue,checked,institution,learnerRelease}=review.structuredContent;
  assert.equal(institution,org);
  assert.equal(learnerRelease,false);
  assert.equal(checked,pathwaysFor(org).length);
  for(const [i,row] of queue.entries()){
    assert.ok(pathwaysFor(org).some(p=>p.id===row.programme));
    assert.ok(!i || queue[i-1].repeats>=row.repeats);
    assert.deepEqual(Object.keys(row).sort(),["groups","programme","repeats"]);
    assert.ok(row.groups.every(g=>g.length>1 && g.every(Number.isSafeInteger)));
  }
  assert.ok(tool("publish",{}).error);
  assert.ok(tool("list_programmes",{org:"other"}).error);
  assert.ok(tool("check_curriculum",{programme:"other"}).error);
  assert.ok(tool("review_readiness",{}).result.isError);
  const data=JSON.parse(tool("check_curriculum",{programme:pathwaysFor(org)[0].id}).result.content[0].text);
  assert.equal(data.institution,org);
  assert.ok(data.lessons>0);
  assert.equal(data.learnerRelease,false);
  assert.equal(data.classes,undefined);
 }
});
import {specialist} from "./casework.mjs";
test("specialist evidence requires the right destination and a separate verifier",t=>{
 assert.deepEqual(Object.values(specialist).map(x=>x[3]).sort(),[...institutions].sort());
 for(const [kind,[,owner,reviewer,org]] of Object.entries(specialist)){
  const {act,book,id,actor}=fixture(t,org);
  const view=r=>book.view(id,actor(r));
  const item=randomUUID(),p={kind,date:"2026-12-10",evidence:"local"};
  assert.ok(view(owner).available.some(x=>x.kind===kind));
  for(const other of Object.keys(specialist).filter(k=>k!==kind)){
    assert.throws(()=>act(specialist[other][1],"openAction",{...p,kind:other}));
  }
  act(owner,"openAction",p,item);
  assert.equal(view(reviewer).actions[0].owner,reviewer);
  assert.equal(view("learner").actions.length,0);
  assert.throws(()=>act(owner,"checkAction",{item,evidence:"checked"}));
  act(reviewer,"checkAction",{item,evidence:"checked"});
  assert.ok(view(owner).actions[0].closed);
 }
});
for(const org of institutions)test(org+" complete private journey",t=>{
 const {op,book,id,actor,course,reg}=fixture(t,org);
 reg.market=org==="traindirekt"?"DE":org==="unipathway"?"PK":"UK";
 const currency={UK:"GBP",DE:"EUR",PK:"PKR"}[reg.market];
 const roleview=r=>op.view(actor(r),id);
 const office=r=>book.view(id,actor(r));
 const step=(r,a,p={})=>op.apply(actor(r),id,randomUUID(),roleview(r)?.revision||0,a,{...p,reason:"Private exercise"});
 const task=(r,action,p={})=>book.apply(id,actor(r),{action,revision:office(r).revision,request:randomUUID(),payload:{reason:"Synthetic case",...p}},roleview(r));
 for(const a of ["enquiry","apply","offer","accept"])task("registrar",a,{evidence:a});
 assert.equal(office("registrar").admission,"accepted");
 step("author","draft",{course});
 step("reviewer","review",{rights:"R",accuracy:"A",assessment:"B",accessibility:"C",mapping:"D"});
 step("registrar","enrol",{route:"private",consent:"yes",eligibility:"passed",supportReview:"reviewed",tutorCheck:"checked"});
 task("learner","requestSupport",{kind:"visa",evidence:"request"});
 const item=office("registrar").progression[0].id;
 task("registrar","advanceSupport",{item,stage:"Checklist reviewed",evidence:"check"});
 task("learner","withdrawSupport",{item,evidence:"withdraw"});
 step("finance","budget",{minor:100000,currency,authority:"example"});
 step("finance","payment",{minor:100000,currency,reference:"receipt"});
 assert.equal(roleview("finance").difference,0);
 for(let i=1;i<=course.classes.length;i++){
 step("tutor","session",{lesson:i,start:1700000000000+i*86400000,room:"roomA",mode:i%2?"live":"classroom"});
 step("tutor","attend",{lesson:i,evidence:"att"+i});
 }
 step("learner","submit",{work:"Private work",evidence:"work"});
 step("assessor","mark",{marks:[1,2,2,1],fullReview:true});
 step("moderator","confirm");
 step("learner","appeal");
 assert.throws(()=>step("director","close",{board:"test"}));
 step("appealReviewer","reassess");
 step("assessor","mark",{marks:[2,2,2,1],fullReview:true});
 step("moderator","confirm");
 for(let i=1;i<=course.classes.length;i++){
 task("assessor","assess",{lesson:i,evidence:"test"+i,score:80});
 task("moderator","verifyModule",{lesson:i,evidence:"review"+i,minutes:45});
 }
 assert.throws(()=>task("director","graduate",{evidence:"board"}));
 step("learner","acknowledge");step("director","close",{board:"test"});
 task("director","graduate",{evidence:"board"});
 assert.equal(office("learner").graduation.minutes,course.classes.length*45);
 task("learner","requestSupport",{kind:"employment",evidence:"optin"});
 let i=0;
 while(office("registrar").progression.at(-1).next){
 const {id:item,next:stage}=office("registrar").progression.at(-1);
 task("registrar","advanceSupport",{item,stage,evidence:"job"+i++});
 }
 assert.equal(office("learner").progression.at(-1).complete,true);
});

import {scheme} from "./editor.js";
test("Term planning bounds, unique practice and private MCP output",()=>{
  for(const org of institutions){
    const programme=pathwaysFor(org)[0].id;
    const c=pack(programme,org);
    c.frequency=1;
    c.classes[1].content.quiz="  "+c.classes[0].content.quiz.toUpperCase()+" ";
    const rows=scheme(c,1,2);
    assert.equal(rows[1].calendarWeek,4);
    assert.equal(rows[1].duplicateQuestion,1);
    assert.throws(()=>scheme(c,0));
    assert.throws(()=>scheme(c,1,13));
    const handle=educationTools(org);
    const rpc=(method,params)=>handle({jsonrpc:"2.0",id:9,method,params});
    rpc("initialize",{});
    handle({jsonrpc:"2.0",method:"notifications/initialized"});
    const plan=args=>rpc("tools/call",{name:"plan_teaching",arguments:args});
    assert.ok(plan({programme,org:"other"}).error);
    const data=plan({programme}).result.structuredContent;
    assert.equal(data.rows.length,c.classes.length);
    assert.equal(data.learnerRelease,false);
    assert.doesNotMatch(JSON.stringify(data),/notes|answer|markScheme|workedExample/);
  }
});
test("Lab handoff is time, role, roster and slot specific and expires on reschedule",t=>{
 const {config,id,actor,reg}=fixture(t);
 const now=Date.now(),learner=actor("learner");
 const slot={start:now-500,finish:now+60000,lesson:1,room:"Lab",mode:"live"};
 reg.registration=randomUUID();
 const entry={...slot,org:config.org,tenant:config.tenant,run:id,registration:reg.registration,verified:true,evidence:"private",expires:"2099-01-01"};
 const lab={...entry,role:"learner",user:learner.id,origin:"https://labs.invalid",workspace:"work1",active:true};
 entry.lab=lab;reg.classroom={1:entry};config.labOrigins=[lab.origin];
 const links=(who=learner,access=true)=>resources(config,id,who,{sessions:[slot]},()=>access);
 assert.equal(links()[0].url,"https://labs.invalid/labs/work1");
 assert.deepEqual(links(actor("tutor")),[]);
 assert.deepEqual(links(learner,false),[]);
 for(const patch of [{tenant:randomUUID()},{active:false},{registration:randomUUID()},{workspace:"../wrong"},{origin:"https://evil.invalid"},{expires:"2000-01-01"},{role:"tutor"},{user:randomUUID()}]){
   entry.lab={...lab,...patch};assert.deepEqual(links(),[]);
 }
 entry.lab=lab;slot.moveRevision=5;assert.deepEqual(links(),[]);
 entry.moveRevision=5;assert.deepEqual(links(),[]);lab.moveRevision=5;assert.equal(links().length,1);
 slot.finish=now-100;assert.deepEqual(links(),[]);
});
