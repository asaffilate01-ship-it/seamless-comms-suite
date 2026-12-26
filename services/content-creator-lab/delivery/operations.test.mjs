import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import assert from "node:assert/strict";
import { operations, rehearsalStaff as staff } from "./operations.mjs";
import { simulator } from "./simulator.mjs";
import { pack } from "../curriculum/pilots.mjs";
import { records } from "../portability/records.mjs";
import { learningStore } from "../portability/learning-store.mjs";
import { sequencePackage } from "../portability/pack.mjs";
import JSZip from "jszip";
const actor = (role, org = "skillfinch") => ({
  org,
  tenant: "lab",
  role,
  mfa: true,
  id: staff[role],
});
const course = pack("cloudops", "skillfinch");
test("operational exercise from the syllabus through appeal, board and transcript", () => {
  const db = new DatabaseSync(":memory:"),
    op = operations(db, staff);
  let rev = 0;
  const view = (r) => op.view(actor(r), "one");
  const run = (role, action, p = {}) => {
    rev = op.apply(actor(role), "one", "r" + rev, rev, action, {
      ...p,
      reason: "reviewed exercise",
    });
  };
  run("author", "draft", { course });
  assert.equal(
    op.apply(actor("author"), "one", "r0", 0, "draft", {
      course,
      reason: "reviewed exercise",
    }),
    1,
  );
  assert.throws(() =>
    op.apply(actor("author"), "one", "r0", 0, "draft", {
      course,
      reason: "changed",
    }),
  );
  assert.throws(() => run("author", "review"));
  assert.equal(op.view(actor("author", "unipathway"), "one"), null);
  assert.throws(() => op.view({ ...actor("author"), mfa: false }, "one"));
  run("reviewer", "review", {
    rights: "A",
    accuracy: "B",
    assessment: "C",
    accessibility: "D",
    mapping: "E",
  });
  run("registrar", "enrol", {
    route: "adult",
    consent: "C",
    eligibility: "E",
    supportReview: "S",
    tutorCheck: "T",
  });
  const b = { currency: "GBP", minor: 6300, authority: "mock" };
  assert.throws(() => run("finance", "budget", b));
  run("finance", "budget", {
    ...b,
    provider: "internal",
    offer: "example",
    period: "Y1",
  });
  run("finance", "payment", { ...b, reference: "p1" });
  assert.throws(() => run("finance", "payment", { ...b, reference: "p1" }));
  run("finance", "refund", { minor: 100, reference: "p2", currency: "GBP" });
  assert.equal(view("finance").difference, 100);
  assert.equal(view("learner").budget, undefined);
  const session = {
    lesson: 1,
    mode: "live",
    room: "hall",
    start: 1700000000000,
  };
  run("tutor", "session", session);
  assert.throws(() => run("tutor", "session", { ...session, lesson: 2 }));
  assert.throws(() =>
    run("learner", "submit", { work: "short task", evidence: "mock" }),
  );
  for (let i = 1; i <= course.classes.length; i++) {
    if (i > 1)
      run("tutor", "session", {
        ...session,
        lesson: i,
        mode: i === 2 ? "classroom" : "self-study",
        start: session.start + i * 86400000,
      });
    run("tutor", "attend", { lesson: i, evidence: "mock" + i });
  }
  run("tutor", "message", { to: "learner" });
  assert.equal(view("finance").notifications.length, 0);
  run("learner", "submit", { work: "submitted response", evidence: "E2" });
  const marks = { marks: [1, 2, 2, 1], fullReview: true };
  run("assessor", "mark", marks);
  assert.equal(view("learner").marks, undefined);
  assert.throws(() => run("assessor", "confirm"));
  run("moderator", "return");
  run("assessor", "mark", marks);
  run("moderator", "confirm");
  run("learner", "appeal");
  assert.throws(() => run("director", "close", { board: "mock" }));
  run("appealReviewer", "reassess");
  run("assessor", "mark", { marks: [2, 2, 2, 1], fullReview: true });
  run("moderator", "confirm");
  assert.throws(() => run("director", "close", { board: "mock" }));
  run("learner", "acknowledge");
  run("director", "close", { board: "mock" });
  assert.equal(view("learner").transcript.total, 7);
  assert.equal(view("director").log.length, rev);
  assert.throws(() => run("tutor", "message", { to: "learner" }));
  db.close();
});
test("synthetic editor and organisation boundaries", () => {
  const handle = simulator(),
    body = {
      action: "draft",
      request: "first",
      role: "author",
      revision: 0,
      payload: { plan: "cloudops", reason: "exercise" },
    };
  assert.equal(handle("skillfinch", "a", body).run.phase, "draft");
  assert.equal(
    handle("skillfinch", "b", { ...body, action: "view" }).run,
    null,
  );
  assert.throws(() => handle("traindirekt", "a", body));
});
test("xAPI transport accepts stable IDs and isolates registration reads and conflicting writes", async () => {
  const db = new DatabaseSync(":memory:"),
    a = actor("learner"),
    store = records(db, a),
    send = learningStore(db, a);
  const { id } = store.start(
    "test",
    [{ prompt: "Product?", outcome: "Maths", options: ["1", "2"], key: 1 }],
    { Maths: 1 },
    10,
  );
  store.answer(id, 0, { index: 0, choice: 1 });
  store.submit(id, 1);
  const [event] = store.pending();
  assert.equal(await store.drain(send), 0);
  const req = {
    org: a.org,
    tenant: a.tenant,
    headers: { "X-Experience-API-Version": "2.0.0" },
    method: "GET",
    path: "statements?registration=" + id,
  };
  assert.equal((await send(req).json()).statements.length, 2);
  assert.equal(
    (await learningStore(db, { ...a, id: "other" })(req).json()).statements
      .length,
    0,
  );
  assert.equal(send({ ...req, tenant: "different" }).status, 403);
  const put = {
    ...req,
    method: "PUT",
    path: "statements?statementId=" + event.id,
    body: JSON.stringify(event),
  };
  assert.equal(send(put).status, 204);
  assert.equal(
    send({
      ...put,
      body: JSON.stringify({ ...event, result: { completion: true } }),
    }).status,
    409,
  );
  assert.equal(
    send({
      ...put,
      method: "POST",
      path: "statements",
      body: JSON.stringify([{ ...event, id: undefined }, {}]),
    }).status,
    400,
  );
  assert.equal((await send(req).json()).statements.length, 2);
  db.close();
});
test("multi-SCO package orders lessons and withholds private notes", async () => {
  const c = structuredClone(course);
  c.classes[0].content.slides[0].notes = "PRIVATE_SENTINEL";
  const z = await JSZip.loadAsync(await sequencePackage(c), {
    checkCRC32: true,
  });
  const xml = await z.file("imsmanifest.xml").async("string");
  assert.equal(xml.match(/<item /g).length, 3);
  assert(xml.includes('flow="true"'));
  const page = await z.file("S1.html").async("string");
  assert(
    !page.includes("PRIVATE_SENTINEL") &&
      !page.includes(c.classes[1].content.title),
  );
});
import { teacherFile } from "./teacher.mjs";
test("Ilmvero local lesson preview is scoped and has no staff keys", () => {
  const course = pack("algebra","ilmvero");
  course.classes[0].content.answer = course.classes[0].content.slides[0].notes = "SECRET";
  const text = teacherFile(course,"ilmvero");
  assert.equal(JSON.parse(text).lessons.length,course.classes.length);
  assert.doesNotMatch(text,/SECRET/);
  assert.throws(()=>teacherFile(course,"skillfinch"));
  assert.throws(()=>teacherFile(pack("algebra","skillfinch"),"ilmvero"));
});


test("Verified timetable checks are scoped, private and atomic for weekly sessions", () => {
  const db=new DatabaseSync(":memory:");
  const start=Date.UTC(2027,0,5,9), week=7*86400000;
  const window={verified:true,from:start,until:start+3*3600000};
  const room={...window,id:"A",capacity:10,modes:["classroom"]};
  const policy={rooms:[{...room,id:"small",capacity:9},room,{...room,id:"B"}],availability:{[staff.tutor]:[window]}};
  const op=operations(db,staff,()=>start-60000,policy,10);
  let rev=0;
  function run(role,action,p){
    rev=op.apply(actor(role),"one","op"+rev,rev,action,{reason:"synthetic review",...p});
  }
  run("author","draft",{course});
  run("reviewer","review",{rights:"A",accuracy:"B",assessment:"C",accessibility:"D",mapping:"E"});
  run("registrar","enrol",{route:"adult",consent:"C",eligibility:"E",supportReview:"S",tutorCheck:"T"});
  run("finance","budget",{currency:"GBP",minor:6300,authority:"mock",provider:"internal",offer:"example",period:"Y1"});
  const view=role=>op.view(actor(role),"one");
  assert.equal(view("learner").options,undefined);
  assert.equal(view("director").options[0].room,"A");
  const p={lesson:1,room:"A",mode:"classroom",start};
  for(const change of [{mode:"live"},{room:"small"},{dates:[start,start+week]}])
    assert.throws(()=>run("tutor","session",{...p,...change}));
  assert.equal(view("tutor").sessions.length,0);
  const occupy=db.prepare("insert into edu_session values('skillfinch',?, ?,1,?,?,?,?,'classroom')");
  occupy.run("other","x",staff.tutor,"A",start,start+3600000);
  assert.equal(view("registrar").options[0].room,"A");
  occupy.run("lab","y","another","A",start,start+3600000);
  assert.equal(view("tutor").options[0].room,"B");
  assert.throws(()=>run("tutor","session",p));
  room.verified=false;
  run("tutor","session",{...p,room:"B"});
  assert.ok(view("tutor").options.every(x=>x.start>=view("tutor").sessions[0].finish));
  room.verified=true;
  const move={lesson:1,room:"A",previous:start,start:start+3600000};
  assert.throws(()=>run("registrar","moveSession",move));
  for(const patch of [{room:"small"},{start},{previous:start-1},{start:start+week}])
    assert.throws(()=>run("tutor","moveSession",{...move,...patch}));
  assert.equal(view("learner").sessions[0].room,"B");
  assert.deepEqual(view("director").moves,[]);
  const before=rev;
  run("tutor","moveSession",move);
  assert.equal(op.apply(actor("tutor"),"one","op"+before,before,"moveSession",{reason:"synthetic review",...move}),rev);
  assert.equal(view("director").moves.length,1);
  assert.equal(view("learner").moves,undefined);
  assert.equal(view("learner").sessions[0].moveRevision,rev);
  assert.equal(view("learner").sessions[0].room,"A");
  assert.throws(()=>run("tutor","moveSession",move));
  run("tutor","moveSession",{...move,previous:move.start,room:"B"});
  assert.equal(view("registrar").moves.length,2);
  db.close();
});
