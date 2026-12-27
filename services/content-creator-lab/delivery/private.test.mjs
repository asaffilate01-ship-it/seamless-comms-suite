import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delivery, httpService } from "./private-service.mjs";
import { rehearsalStaff } from "./operations.mjs";
import { institutions } from "../education/connector.mjs";
import { pack, pathwaysFor } from "../curriculum/pilots.mjs";
import { once } from "node:events";
function setup(t, org = "skillfinch") {
  const root = mkdtempSync(tmpdir() + "/private-learning-");
  const id = randomUUID(),
    tenant = randomUUID(),
    registration = randomUUID();
  const staff = Object.fromEntries(
    Object.keys(rehearsalStaff).map((k) => [k, randomUUID()]),
  );
  const plan = org === "skillfinch" ? "cloudops" : pathwaysFor(org)[0].id;
  const config = {
    org,
    tenant,
    path: root + "/db",
    publicKey: "test",
    auth: "https://auth.invalid",
    runs: {
      [id]: {
        market:
          org === "traindirekt" ? "DE" : org === "unipathway" ? "PK" : "UK",
        staff,
        plan,
        registration,
      },
    },
  };
  let active = true;
  const auth = async (url, opts) => {
    assert.equal(url, config.auth + "/auth/v1/user");
    const role = opts.headers.Authorization.split(".")[2];
    return Response.json({
      id: staff[role],
      factors: [{ status: "verified" }],
      app_metadata: { academic_delivery: { [org]: { role, tenant, active } } },
    });
  };
  let s = delivery(config, auth);
  t.after(() => {
    s.close();
    rmSync(root, { recursive: true, force: true });
  });
  const token = (role, aal = "aal2") =>
    "Bearer test." +
    Buffer.from(
      JSON.stringify({ aal, sub: staff[role], exp: Date.now() / 1000 + 300 }),
    ).toString("base64url") +
    "." +
    role;
  const call = (role, route = "", method = "GET", body, headers = {}) =>
    s.handle({
      method,
      path: "/runs/" + id + route,
      headers: {
        authorization: token(role),
        "content-type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
    });
  let rev = 0;
  async function act(role, action, payload = {}, status = 200) {
    const res = await call(role, "/decisions", "POST", {
      action,
      request: "r" + rev,
      revision: rev,
      payload: { reason: "Independent test evidence", ...payload },
    });
    assert.equal(res.status, status, action);
    if (status === 200) rev++;
  }
  const restart = (readSource) => {
    s.close();
    s = delivery(config, auth,readSource);
  };
  return {
    call,
    act,
    token,
    id,
    staff,
    config,
    registration,
    service: s,
    current:()=>s,
    restart,
    revoke: () => (active = false),
  };
}
test("all institutional templates start with isolated actors and an assigned regional course", async (t) => {
  for (const org of institutions) {
    const { call, act, config, id } = setup(t, org);
    await act("author", "draft");
    assert.equal((await call("learner", "/study")).status, 403);
    const c = await (await call("reviewer", "/curriculum")).json();
    assert.equal(c.code, org + "-01");
    assert.equal(
      c.classes.length,
      pack(config.runs[id].plan, org).classes.length,
    );
  }
});
test("live HTTP boundary verifies factor, grant and roster on each call and rejects changed bindings", async (t) => {
  const { service, token, revoke, config, call } = setup(t);
  const server = httpService({ ...service, close() {} });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const list = async (authorization) =>
    fetch("http://127.0.0.1:" + server.address().port + "/runs", {
      headers: { authorization },
    });
  assert.equal((await list(token("author", "aal1"))).status, 403);
  assert.equal((await list(token("learner"))).status, 200);
  assert.equal((await call("learner", "/curriculum")).status, 403);
  assert.throws(() => delivery({ ...config, tenant: randomUUID() }));
  revoke();
  assert.equal((await list(token("learner"))).status, 403);
});
test("budget, attendance, xAPI, sequencing, independent moderation, appeal and closure survive restart", async (t) => {
  const { act, call, restart } = setup(t);
  await act("learner", "draft", {}, 409);
  await act("author", "draft");
  await act("reviewer", "review", {
    rights: "R",
    accuracy: "A",
    assessment: "B",
    accessibility: "C",
    mapping: "D",
  });
  await act("registrar", "enrol", {
    route: "adult",
    consent: "a",
    eligibility: "b",
    supportReview: "c",
    tutorCheck: "d",
  });
  const budget = {
    currency: "GBP",
    minor: 12500,
    authority: "grant",
    provider: "centre",
    offer: "adult",
    period: "2026",
  };
  await act("finance", "budget", { ...budget, currency: "EUR" }, 409);
  await act("finance", "budget", budget);
  await act("finance", "payment", {
    minor: 900,
    currency: "GBP",
    reference: "P1",
  });
  const view = async (role) => (await (await call(role)).json()).view;
  assert.equal((await view("learner")).budget, undefined);
  assert.equal((await view("finance")).difference, 11600);
  for (let lesson = 1; lesson <= 3; lesson++) {
    await act("tutor", "session", {
      lesson,
      start: 1700000000000 + lesson * 86400000,
      room: "one",
      mode: ["live", "classroom", "recorded"][lesson - 1],
    });
    await act("tutor", "attend", { lesson, evidence: "attended" + lesson });
  }
  const officeView=async role=>(await call(role,"/office")).json();
  assert.equal((await officeView("learner")).history.filter(x=>x.action==="attend").length,3);
  assert.equal((await officeView("tutor")).followUp.length,0);
  assert.equal((await officeView("finance")).history,undefined);
  const postPoll=async(role,action,payload)=>call(role,"/office","POST",{action,payload,request:randomUUID()});
  assert.equal((await postPoll("learner","pollOpen",{question:"test",options:["A","B"]})).status,409);
  const poll=await (await postPoll("tutor","pollOpen",{question:"Which?",options:["Yes","No"]})).json();
  assert.ok(poll.id);
  const vote=await (await postPoll("learner","pollVote",{poll:poll.id,choice:1})).json();
  assert.equal(vote.choice,1);assert.equal(vote.counts,undefined);
  restart();
  assert.deepEqual((await officeView("tutor")).poll.counts,[0,1]);
  assert.ok((await (await postPoll("tutor","pollClose",{poll:poll.id})).json()).closed);
  const study = async () => await (await call("learner", "/study")).json();
  const { attempt: a, course } = await study();
  assert.equal(course.classes[0].slides[0].notes, undefined);
  const headers = { "X-Experience-API-Version": "1.0.3" };
  const doc =
    "/xapi/activities/state?" +
    new URLSearchParams({
      agent: JSON.stringify(a.agent),
      registration: a.registration,
      activityId: a.activity,
      stateId: "page",
    });
  const request = (method, body, extra) =>
    call("learner", doc, method, body, { ...headers, ...extra });
  const tag = (
    await request("PUT", { page: 1 }, { "if-none-match": "*" })
  ).headers.get("etag");
  assert.ok(tag);
  assert.equal(
    (await request("PUT", { page: 2 }, { "if-none-match": "*" })).status,
    412,
  );
  assert.equal(
    (await request("POST", { chapter: 2 }, { "if-match": tag })).status,
    204,
  );
  assert.equal(
    (await request("DELETE", undefined, { "if-match": tag })).status,
    412,
  );
  const statement = {
    id: randomUUID(),
    actor: a.agent,
    object: { objectType: "Activity", id: a.activity },
    context: { registration: a.registration },
    verb: { id: "http://adlnet.gov/expapi/verbs/experienced" },
    timestamp: new Date().toISOString(),
  };
  const statements = (body) =>
    call("learner", "/xapi/statements", "POST", body, headers);
  assert.equal((await statements(statement)).status, 200);
  assert.equal(
    (
      await statements({
        ...statement,
        context: { registration: randomUUID() },
      })
    ).status,
    409,
  );
  const commit = (revision, current, move, done) =>
    call("learner", "/sequence", "POST", {
      revision,
      current,
      move,
      values: {
        location: "0.5",
        completion_status: done ? "completed" : "incomplete",
        progress_measure: done ? 1 : 0,
        suspend_data: JSON.stringify({ i: 0, j: 5, done: done ? [0] : [] }),
      },
    });
  assert.equal((await commit(0, 0, "continue", false)).status, 409);
  assert.equal((await commit(0, 0, "continue", true)).status, 200);
  restart();
  assert.equal((await study()).attempt.current, 1);
  assert.deepEqual(await (await request("GET")).json(), {
    page: 1,
    chapter: 2,
  });
  assert.equal((await commit(0, 0, "continue", true)).status, 409);
  assert.equal((await commit(1, 1, "continue", true)).status, 200);
  assert.equal((await commit(2, 2, "stay", true)).status, 200);
  assert.equal((await study()).attempt.complete, true);
  const history = await (
    await call(
      "learner",
      "/xapi/statements?registration=" + a.registration,
      "GET",
      undefined,
      headers,
    )
  ).json();
  assert.equal(
    history.statements.filter((x) => x.result?.completion === true).length,
    1,
  );
  await act("learner", "submit", {
    work: "Original solution",
    evidence: "script",
  });
  const marks = { marks: [2, 1, 1, 1], fullReview: true };
  await act("assessor", "mark", marks);
  assert.equal((await view("learner")).marks, undefined);
  await act("assessor", "confirm", {}, 409);
  await act("moderator", "confirm");
  await act("learner", "appeal");
  await act("director", "close", { board: "a" }, 409);
  await act("appealReviewer", "reassess");
  await act("assessor", "mark", { ...marks, marks: [2, 2, 2, 1] });
  await act("moderator", "confirm");
  await act("learner", "acknowledge");
  await act("director", "close", { board: "reviewed" });
  restart();
  assert.equal((await view("learner")).transcript.total, 7);
  assert.equal((await request("DELETE")).status, 409);
});

import { seriesRuntime } from "../portability/series-runtime.mjs";
import { attempt } from "../portability/attempt.mjs";
import { DatabaseSync } from "node:sqlite";
test("SCORM Commit and Terminate persist scoped progress and enforce ordering", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const record = attempt(
    db,
    {
      org: "skillfinch",
      tenant: randomUUID(),
      id: randomUUID(),
      mfa: true,
      role: "learner",
    },
    randomUUID(),
    [2, 2],
  );
  const first = seriesRuntime(record.get(), record.commit);
  const stale = seriesRuntime(record.get(), record.commit);
  for (const { api } of [first, stale]) {
    assert.equal(api.Initialize(""), "true");
    for (const [key, value] of Object.entries({
      location: "0.1",
      suspend_data: JSON.stringify({ i: 0, j: 1, done: [0] }),
      progress_measure: "1",
      completion_status: "completed",
      exit: "",
    }))
      assert.equal(api.SetValue("cmi." + key, value), "true");
  }
  assert.equal(first.api.Commit(""), "true");
  assert.equal(stale.api.Commit(""), "false");
  assert.throws(() => first.navigate("continue"));
  assert.equal(first.api.Terminate(""), "true");
  assert.equal(first.navigate("continue").current, 1);
  assert.equal(record.get().progress, 0.5);
});

test("a reviewed hold blocks only new lessons and stops when liability is withdrawn", async (t) => {
  const { config, staff, id, act, call, restart } = setup(t);
  config.runs[id].personalLiability = {
    learner: staff.learner,
    verified: true,
    evidence: "agreement",
    maxMinor: 500,
  };
  await act("author", "draft");
  await act("reviewer", "review", {
    rights: "R",
    accuracy: "A",
    assessment: "B",
    accessibility: "C",
    mapping: "D",
  });
  await act("registrar", "enrol", {
    route: "private",
    consent: "a",
    eligibility: "b",
    supportReview: "c",
    tutorCheck: "d",
  });
  await act("finance", "budget", {
    currency: "GBP",
    minor: 500,
    authority: "agreement",
  });
  await act("tutor", "session", {
    lesson: 1,
    start: 1700000000000,
    room: "one",
    mode: "live",
  });
  await act("tutor", "attend", { lesson: 1, evidence: "present" });
  const study = async () => await (await call("learner", "/study")).json();
  assert.equal((await study()).attempt.current, 0);
  const office = (role, action, revision, payload) =>
    call(role, "/office", "POST", {
      request: randomUUID(),
      action,
      revision,
      payload: { reference: "one", reason: "Verified review", ...payload },
    });
  assert.equal(
    (
      await office("finance", "invoice", 0, {
        minor: 500,
        payer: "learner",
        due: "2020-01-01",
        evidence: "agreement",
      })
    ).status,
    200,
  );
  assert.equal(
    (await office("director", "restrict", 1, { evidence: "review" })).status,
    200,
  );
  restart();
  assert.equal((await study()).attempt.current, 0);
  const next = () =>
    call("learner", "/sequence", "POST", {
      revision: 0,
      current: 0,
      move: "continue",
      values: {
        location: "0.5",
        completion_status: "completed",
        progress_measure: 1,
        suspend_data: JSON.stringify({ i: 0, j: 5, done: [0] }),
      },
    });
  assert.equal((await next()).status, 409);
  config.runs[id].personalLiability.verified = false;
  assert.equal((await next()).status, 200);
  assert.equal((await study()).attempt.current, 1);
});
test("lesson editing, restoration, review freeze, protected exports and atomic timetable", async (t) => {
  const { act, call, restart } = setup(t);
  await act("author", "draft");
  const curriculum = async () =>
    await (await call("reviewer", "/curriculum")).json();
  const c = await curriculum(),
    lesson = c.classes[0];
  const patch = {
    index: 0,
    ids: lesson.ids,
    content: {
      ...lesson.content,
      title: "New private seminar",
      slides: lesson.content.slides.map((s) => ({
        ...s,
        notes: "InstructorOnlyFixture",
      })),
    },
  };
  await act("learner", "editLesson", patch, 409);
  await act("author", "editLesson", { ...patch, ids: [] }, 409);
  await act("author", "editLesson", { ...patch, ids: [...patch.ids,patch.ids[0]] }, 409);
  await act("author", "editLesson", patch);
  restart();
  assert.equal(
    (await curriculum()).classes[0].content.title,
    patch.content.title,
  );
  const changes = async role => (await (await call(role)).json()).view.lessonChanges;
  for (const role of ["author","reviewer"]) {
    assert.deepEqual(await changes(role), [{lesson:1,fields:["title"],slides:lesson.content.slides.map((_,i)=>i+1)}]);
  }
  for (const role of ["learner","director","tutor"]) assert.equal(await changes(role),undefined);
  await act("author", "restoreEdition", { source: 0 });
  assert.deepEqual(await changes("reviewer"),[]);
  assert.equal(
    (await curriculum()).classes[0].content.title,
    lesson.content.title,
  );
  await act("author", "editLesson", patch);
  assert.equal((await call("author", "/series")).status, 409);
  await act("reviewer", "review", {
    rights: "R",
    accuracy: "A",
    assessment: "B",
    accessibility: "C",
    mapping: "D",
  });
  await act("author", "restoreEdition", { source: 0 }, 409);
  assert.equal((await call("learner", "/series")).status, 409);
  const { default: Zip } = await import("jszip");
  for (const type of ["series", "scorm12", "scorm2004"]) {
    const res = await call("reviewer", "/" + type);
    assert.equal(res.status, 200);
    const zip = await Zip.loadAsync(await res.arrayBuffer());
    assert.match(await zip.file("imsmanifest.xml").async("string"), /manifest/);
    for (const path of Object.keys(zip.files))
      assert.ok(
        !(await zip.file(path).async("string")).includes(
          "InstructorOnlyFixture",
        ),
      );
  }
  await act("registrar", "enrol", {
    route: "private",
    consent: "a",
    eligibility: "b",
    supportReview: "c",
    tutorCheck: "d",
  });
  await act("finance", "budget", {
    minor: 500,
    currency: "GBP",
    authority: "authority",
  });
  const start = 1700000000000;
  const session = { lesson: 1, start, mode: "live", room: "one" };
  await act(
    "tutor",
    "session",
    { ...session, dates: [start, start + 1000] },
    409,
  );
  await act("tutor", "session", {
    ...session,
    dates: [start, start + 604800000],
  });
  assert.equal((await (await call("learner")).json()).view.sessions.length, 2);
  assert.equal((await call("learner", "/payroll")).status, 409);
});


test("finance batch and activity history enforce separate grants and revocation", async (t) => {
  const { call, revoke } = setup(t);
  const timeline = role => call(role, "/assessment", "POST", { action: "timeline" });
  assert.equal((await timeline("assessor")).status, 200);
  assert.equal((await timeline("finance")).ok, false);
  assert.equal((await call("assessor", "/review-batch")).ok, false);
  assert.deepEqual(await (await call("finance", "/review-batch")).json(),
    { reviewOnly: true, tasks: [] });
  revoke();
  assert.equal((await call("finance", "/review-batch")).status, 403);
  assert.equal((await timeline("director")).status, 403);
});


test("review threads survive restart, block signoff and require a current author reply",async t=>{
 const {call,act,restart}=setup(t);
 await act("author","draft");
 let revision=0;
 const post=async(role,action,data,status=200)=>{
  const request=randomUUID();
  const res=await call(role,"/office","POST",{request,revision,action,payload:{edition:1,lesson:1,slide:1,reason:"Clarify worked example",evidence:"REF1",...data}});
  assert.equal(res.status,status,action);
  if(status===200)revision++;
  return request;
 };
 await post("reviewer","commentSlide",{slide:99},409);
 const item=await post("reviewer","commentSlide",{});
 restart();
 const evidence={rights:"R",accuracy:"A",assessment:"B",accessibility:"C",mapping:"D"};
 await act("reviewer","review",evidence,409);
 await post("reviewer","resolveSlide",{item},409);
 await post("author","replySlide",{item,edition:0},409);
 await post("author","replySlide",{item});
 await post("reviewer","resolveSlide",{item});
 await act("reviewer","review",evidence);
 await post("reviewer","commentSlide",{edition:2},409);
 const task={kind:"renewal",date:"2099-05-01"};
 await post("tutor","openAction",task,409);
 await post("registrar","openAction",{...task,date:"2099-02-29"},409);
 const ref=await post("registrar","openAction",task);
 const office=async role=>(await call(role,"/office")).json();
 assert.equal((await office("director")).centre.totals.open,1);
 assert.equal((await office("learner")).actions.length,0);
 assert.equal((await office("learner")).threads,undefined);
 await post("director","checkAction",{item:ref},409);
 await post("director","checkAction",{item:ref,evidence:"REF2"});
 assert.equal((await office("director")).centre.totals.open,0);
});

import { runtime } from "./runtime.mjs";
import { symlinkSync } from "node:fs";
test("Hosted startup requires a dedicated mount, explicit initialisation and safe public settings",t=>{
  const {config,service}=setup(t);
  const dir=mkdtempSync(tmpdir()+"/edu-volume-");
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const e={RENDER:"true",EDU_DATA_DIR:dir,EDU_DB:dir+"/desk.db",EDU_RUNS:JSON.stringify(config.runs),
    EDU_ORG:config.org,EDU_TENANT:config.tenant,SUPABASE_URL:config.auth,SUPABASE_PUBLISHABLE_KEY:"sb_publishable_test"};
  const mount=()=>"1 2 3 / "+dir+" rw - ext4 /dev/test rw";
  assert.throws(()=>runtime(e,()=>""),/not mounted/);
  assert.throws(()=>runtime(e,mount),/missing/);
  e.EDU_INITIALISE="true";
  assert.deepEqual(runtime(e,mount).planning,{});
  assert.deepEqual(runtime(e,mount).labOrigins,[]);
  assert.throws(()=>runtime({...e,EDU_LAB_ORIGINS:'["http://bad.invalid"]'},mount));
  assert.deepEqual(runtime({...e,EDU_LAB_ORIGINS:'["https://labs.invalid"]'},mount).labOrigins,["https://labs.invalid"]);
  assert.throws(()=>runtime({...e,SUPABASE_PUBLISHABLE_KEY:"sb_secret_test"},mount));
  assert.throws(()=>runtime({...e,EDU_DB:dir+"/../desk.db"},mount));
  assert.throws(()=>runtime({...e,EDU_RUNS:"broken"},mount),/Invalid JSON/);
  symlinkSync(config.path,dir+"/link.db");
  assert.throws(()=>runtime({...e,EDU_DB:dir+"/link.db"},mount));
  const first=delivery(runtime(e,mount));
  assert.ok(first.healthy());
  first.close();assert.equal(first.healthy(),false);
  delete e.EDU_INITIALISE;
  e.EDU_PLANNING=JSON.stringify({rooms:[]});
  assert.deepEqual(runtime(e,mount).planning,{rooms:[]});
  const reopened=delivery(runtime(e,mount));
  assert.ok(reopened.healthy());reopened.close();
  assert.ok(service.healthy());
});
test("load balancer health fails when the database becomes unavailable",async t=>{
  const {service}=setup(t);
  let up=true;
  const server=httpService({...service,healthy:()=>up&&service.healthy(),close(){}});
  server.listen(0,"127.0.0.1");await once(server,"listening");
  t.after(()=>server.close());
  const url="http://127.0.0.1:"+server.address().port+"/health";
  assert.equal((await fetch(url)).status,200);
  up=false;
  assert.equal((await fetch(url)).status,503);
});

import { writeFileSync, chmodSync, unlinkSync } from "node:fs";
import {createHash} from "node:crypto";
import {project} from "../education/connector.mjs";
import {releaseIssues} from "./release.mjs";

function evidence(t,fixture){
  const {id,staff,config,registration}=fixture;
  const {org,tenant}=config,run=config.runs[id];
  const origin="https://campus.invalid",service="https://desk.invalid",studioTenant=randomUUID();
  const releaseDir=mkdtempSync(tmpdir()+"/evidence-");
  t.after(()=>rmSync(releaseDir,{recursive:true,force:true}));
  Object.assign(config,{requireRelease:true,releaseDir,studioTenant,origin,service});
  run.exchange={course:randomUUID(),revision:1};
  const course=pack(run.plan,org),payloadText=JSON.stringify(project(course,org));
  const fingerprint=createHash("sha256").update(payloadText).digest("hex");
  const event=randomUUID(),reviewer=randomUUID();
  const common={institution:org,...run.exchange,event_id:event,fingerprint};
  const expires=new Date(Date.now()+3600000).toISOString();
  const e={org,tenant,origin,service,studioTenant,registration,run:id,payloadText,revoked:false,
    issued:new Date(Date.now()-1000).toISOString(),expires,
    bindings:[{org,tenant,origin,service,expires}],
    reviewers:[{subject:reviewer,tenant_id:studioTenant,institution:org,mfa:true}],
    grants:Object.entries(staff).map(([role,user_id])=>({org,tenant,role,user_id,active:true,mfa:true})),
    central:[{...common,tenant_id:studioTenant,independent:true,acknowledged:true,author:randomUUID(),reviewer}],
    inbox:[{...common,state:"pending_local_review"}],
    local:{reviewer:staff.reviewer,registration,decision:randomUUID(),approved:true,event}};
  const file=releaseDir+"/"+id+".json";
  const save=obj=>writeFileSync(file,JSON.stringify(obj),{mode:0o600});
  return {e,course,save,file};
}
for(const org of institutions)test(org+" rejects stale, ambiguous or re-used evidence",t=>{
  const f=setup(t,org),{e,course,save,file}=evidence(t,f);
  const issues=()=>releaseIssues(f.config,f.id,course);
  assert.ok(issues().length);
  save(e);assert.deepEqual(issues(),[]);
  for(const change of [
    x=>x.org="other",x=>x.registration=randomUUID(),x=>x.local.registration=randomUUID(),
    x=>x.expires=x.issued,x=>x.revoked=true,x=>x.central[0].acknowledged=false,
    x=>x.central[0].reviewer=x.central[0].author,x=>x.central[0].reviewer=randomUUID(),
    x=>x.grants[0].mfa=false,x=>x.grants[0].active=false,x=>x.local.approved=false,
    x=>x.local.reviewer=f.staff.author,x=>x.inbox.push(x.inbox[0]),
    x=>x.inbox[0].event_id=randomUUID(),x=>x.bindings[0].service="https://other.invalid",
    x=>x.payloadText+=" ",x=>x.central[0].course=randomUUID()
  ]){
    const changed=structuredClone(e);change(changed);save(changed);assert.ok(issues().length,String(change));
  }
  save(e);assert.ok(releaseIssues(f.config,f.id,{...course,title:"New content"}).length);
  chmodSync(file,0o644);assert.ok(issues().length);
});
test("Hosted service blocks enrolment and removes revoked access immediately",async t=>{
  const f=setup(t),{act,call,service,token,id}=f,{e,save,file}=evidence(t,f);
  const list=async()=> (await (await service.handle({method:"GET",path:"/runs",headers:{authorization:token("learner")}})).json()).runs;
  await act("author","draft");
  await act("reviewer","review",{rights:"R",accuracy:"A",assessment:"B",accessibility:"C",mapping:"D"});
  const details={route:"private",consent:"Yes",eligibility:"Yes",supportReview:"Yes",tutorCheck:"Yes"};
  await act("registrar","enrol",details,409);
  const check=await (await call("director","/office")).json();
  assert.ok(check.checks.includes("Private approval file unavailable"));
  save(e);assert.deepEqual(await list(),[]);
  await act("registrar","enrol",details);
  assert.equal((await list())[0].id,id);
  assert.equal((await call("learner","/office")).status,200);
  save({...e,revoked:true});
  assert.deepEqual(await list(),[]);
  for(const path of ["","/office","/study","/exchange","/assessment"])
    assert.equal((await call("learner",path)).status,403);
  save(e);assert.equal((await list()).length,1);
  unlinkSync(file);assert.equal((await list()).length,0);
});

for(const org of institutions)test(org+" synchronises approval, outage, replay and withdrawal without files",async t=>{
  const f=setup(t,org),{e,save}=evidence(t,f);
  const {config,act,call,id,staff}=f;
  config.sync={studio:"studio",receiver:"receiver",bindings:e.bindings};
  config.connection={enabled:true,expires:e.expires,key:randomUUID().replaceAll("-","").repeat(2)};
  save(e); // Even a complete manual file must not override failed synchronisation.
  let offline=false;
  const read=async (name,sql)=>{
    if(offline)throw Error("Disconnected");
    if(sql.includes("json_build_object('absent'"))return {absent:true};
    return structuredClone(name==="studio"?{central:e.central}:
      {inbox:[{...e.inbox[0],payloadText:e.payloadText}],grants:e.grants});
  };
  f.restart(read);
  await act("author","draft");
  const decision={action:"review",revision:1,request:randomUUID(),payload:{reason:"Reviewed against independent evidence",rights:"R",accuracy:"A",assessment:"B",accessibility:"C",mapping:"D"}};
  const review=()=>call("reviewer","/decisions","POST",decision);
  offline=true;assert.equal((await review()).status,409);
  offline=false;assert.equal((await review()).status,200);assert.equal((await review()).status,200);
  const register=()=>call("registrar","/decisions","POST",{action:"enrol",revision:2,request:randomUUID(),payload:{reason:"Synthetic registration",route:"private",consent:"Yes",eligibility:"Yes",supportReview:"Yes",tutorCheck:"Yes"}});
  e.central[0].acknowledged=false;assert.equal((await register()).status,409);
  e.central[0].acknowledged=true;assert.equal((await register()).status,200);
  f.restart(read);
  const learner=async status=>assert.equal((await call("learner","/office")).status,status);
  assert.equal((await call("director","/exchange","POST",{})).status,200);
  const pending=async()=>f.current().handle({method:"POST",path:"/api/education/v2",
    headers:{authorization:"Bearer "+config.connection.key},
    body:JSON.stringify({org,tenant:config.tenant,action:"pending"})});
  assert.equal((await pending()).status,200);
  await learner(200);offline=true;await learner(403);
  const held=await (await call("tutor","/office")).json();
  assert.equal(held.deliveryHeld,true);
  assert.deepEqual(held.classroom,[]);
  assert.equal(held.poll,undefined);
  assert.equal((await call("author","/series")).status,409);
  offline=false;await learner(200);
  assert.equal((await (await call("tutor","/office")).json()).deliveryHeld,undefined);
  e.grants.find(x=>x.user_id===staff.tutor).mfa=false;await learner(403);
  e.grants.find(x=>x.user_id===staff.tutor).mfa=true;
  const old=e.central[0].event_id;
  e.central[0].event_id=e.inbox[0].event_id=randomUUID();await learner(403);
  e.central[0].event_id=e.inbox[0].event_id=old;await learner(200);
  const withdrawal={action:"withdrawReview",revision:3,request:randomUUID(),payload:{reason:"Withdrawing the local decision"}};
  assert.equal((await call("author","/decisions","POST",withdrawal)).status,409);
  assert.equal((await call("reviewer","/decisions","POST",withdrawal)).status,200);
  f.restart(read);await learner(403);
  assert.equal((await pending()).status,403);
  assert.throws(()=>delivery({...config,sync:undefined,requireRelease:false}));
});

import {intake,roles as setupRoles} from "./intake.mjs";
import {sample} from "./staff-server.mjs";
import {tasks} from "./first-class.mjs";
for(const org of institutions)test(org+" first lesson handover, pause and independent recovery",async t=>{
 const f=setup(t,org),{e,save,course}=evidence(t,f);
 const {config,id,staff,call,act,registration}=f,run=config.runs[id];
 const c=Object.assign(sample(org),{tenant:config.tenant,studioTenant:config.studioTenant,
  registration,run:id,auth:config.auth,course:run.exchange.course,author:staff.author,plan:run.plan,market:run.market});
 for(const p of c.people)p.id=staff[p.role];
 const fingerprint=e.central[0].fingerprint;
 Object.assign(c.mapping.central[0],{tenant_id:c.studioTenant,author:c.author,course:c.course,fingerprint});
 c.mapping.inbox[0].fingerprint=fingerprint;
 e.central[0].author=staff.author;
 config.staffConfig=config.releaseDir+"/staff.json";config.staffBuild=c.build;
 writeFileSync(config.staffConfig,JSON.stringify([c]),{mode:0o600});
 const path=config.staffConfig+".sqlite";
 const ledger=intake(path);chmodSync(path,0o600);
 let version=0;
 const record=(actor,action,role=actor,reason="EVID-"+version)=>{
  const view=ledger.visit(c,staff[actor],{version,action,role,reason,request:randomUUID(),fingerprint});
  version=view.version;return view;
 };
 try{
  f.restart();
  assert.equal((await call("tutor","/office")).status,403);
  record("director","accept");
  for(const role of setupRoles.filter(x=>!["learner","director"].includes(x))){
   record(role,"accept");record("director","assign",role);
  }
  assert.throws(()=>record("tutor","test/room/report"));
  record("reviewer","match");
  const director=()=>ledger.visit(c,staff.director);
  e.inbox[0].mappingDecision=director().packet.mapping.decision;save(e);
  await act("author","draft");
  await act("reviewer","review",{rights:"R",accuracy:"A",assessment:"B",accessibility:"C",mapping:"D"});
  const details={route:"private",consent:"Yes",eligibility:"Yes",supportReview:"Yes",tutorCheck:"Yes"};
  await act("registrar","enrol",details,409);
  assert.throws(()=>record("director","seal"));
  assert.throws(()=>record("author","test/room/report"));
  record("tutor","test/room/report","tutor","ROOM-1");
  assert.throws(()=>record("director","test/room/confirm","director","ROOM-1"));
  record("director","test/room/reject");
  const finish=()=>{
   for(const [key,owner] of tasks){
    record(owner,"test/"+key+"/report");
    assert.throws(()=>record(owner,"test/"+key+"/confirm"));
    record("director","test/"+key+"/confirm");
   }
   assert.equal(record("director","seal").launch.sealed,true);
  };
  finish();
  const gate=()=>releaseIssues(config,id,course);
  assert.deepEqual(gate(),[]);
  save({...e,inbox:[{...e.inbox[0],mappingDecision:randomUUID()}]});assert.ok(gate().length);
  save(e);await act("registrar","enrol",details);
  const access=async status=>assert.equal((await call("learner","/office")).status,status);
  await access(200);
  record("tutor","pause");await access(403);
  assert.throws(()=>record("tutor","resume"));
  assert.equal(record("director","resume").launch.passed,0);await access(403);
  finish();f.restart();await access(200);
  record("moderator","test/pwa/fail");await access(403);
  record("moderator","test/pwa/report");record("director","test/pwa/confirm");
  await access(403);record("director","seal");await access(200);
  record("reviewer","withdraw");await access(403);
  assert.equal((await call("reviewer","/office")).status,403);
  assert.equal(director().launch.passed,0);
  assert.throws(()=>delivery({...config,staffConfig:undefined}));
 }finally{ledger.close()}
});

import {randomBytes} from "node:crypto";
test("SkillFinch timed moves and cancellation use fresh release evidence, dedicated scope and durable revision receipts",async t=>{
 const {id,config,act,staff,registration,restart,current,call}=setup(t);
 const org="skillfinch",tenant=config.tenant,run=config.runs[id],trainer=staff.tutor;
 const session=randomUUID(),organisation=randomUUID(),course=randomUUID();
 const now=Date.now(),expires=new Date(now+86400000).toISOString(),start=now+3600000;
 const window={from:now,until:now+86400000,verified:true};
 config.planning={rooms:[{...window,id:"one",capacity:15,modes:["classroom"]}],availability:{[trainer]:[window]}};
 run.seats=10;
 run.exchange={course,revision:1};
 run.skillfinch=[{lesson:1,session,organisation,course,room:"one",mode:"classroom",active:true,expires}];
 config.connection={key:randomBytes(32).toString("hex"),skillfinchKey:randomBytes(32).toString("hex"),enabled:true,expires};
 restart();
 await act("author","draft");
 await act("reviewer","review",{rights:"R",accuracy:"A",assessment:"B",accessibility:"C",mapping:"D"});
 await act("registrar","enrol",{route:"private",consent:"a",eligibility:"b",supportReview:"c",tutorCheck:"d"});
 await act("finance","budget",{minor:100,currency:"GBP",authority:"reviewed"});
 await act("tutor","session",{lesson:1,room:"one",mode:"classroom",start});
 const send=async (payload,key=config.connection.skillfinchKey)=>current().handle({method:"POST",path:"/api/education/skillfinch-schedule",headers:{authorization:"Bearer "+key},body:JSON.stringify(payload)});
 const read={tenant,run:id,registration,session,lesson:1,trainer,organisation,course,action:"read"};
 assert.equal((await send(read)).status,403);
 const {e,save}=evidence(t,{id,config,registration,staff});
 save(e);restart();
 assert.equal((await send(read,config.connection.key)).status,403);
 for(const patch of [{tenant:randomUUID()},{session:randomUUID()},{trainer:randomUUID()},{lesson:2},{course:randomUUID()}])
   assert.equal((await send({...read,...patch})).status,403);
 const snapshot=await send(read);
 assert.equal(snapshot.status,200);
 const {revision}=await snapshot.json();
 const move={...read,action:"move",previous:start,start:start+3*3600000,request:randomUUID(),revision};
 assert.equal((await send({...move,start:now+90000000})).status,403);
 assert.equal((await send(move)).status,200);
 restart();
 assert.equal((await (await send(move)).json()).revision,revision+1);
 assert.equal((await send({...move,start:start+1000})).status,403);
 assert.equal((await send({...move,request:randomUUID()})).status,403);
 const cancel={action:"cancelSkillFinchClass",request:randomUUID(),revision:revision+1,payload:{lesson:1,previous:move.start,reason:"Classroom closed for repairs"}};
 assert.notEqual((await call("tutor","/decisions","POST",cancel)).status,200);
 assert.equal((await call("director","/decisions","POST",cancel)).status,200);
 assert.equal((await (await send(read)).json()).cancelled,true);
 const learner=(await (await call("learner")).json()).view;
 assert.equal(learner.sessions.length,0);assert.equal(learner.cancelledLessons[0].lesson,1);
 const replacement={action:"session",request:randomUUID(),revision:revision+2,payload:{lesson:1,room:"one",mode:"classroom",start:start+5*3600000,reason:"Approved replacement class"}};
 assert.notEqual((await call("tutor","/decisions","POST",replacement)).status,200);
 const next=randomUUID();
 run.skillfinch=[{...run.skillfinch[0],session:next,replaces:session}];
 restart();
 assert.equal((await send(read)).status,403);
 assert.equal((await call("tutor","/decisions","POST",replacement)).status,200);
 const replaced=(await (await call("learner")).json()).view;
 assert.equal(replaced.sessions[0].moveRevision,revision+3);
 assert.equal(replaced.cancelledLessons.length,0);
 assert.equal((await send({...read,session:next})).status,200);
 e.revoked=true;save(e);
 assert.equal((await send({...read,session:next})).status,403);
});

for (const org of ["traindirekt", "unipathway"]) {
  test(org + " keeps bound timetable decisions on the institutional path", async t => {
    const f = setup(t, org);
    const { id, config, staff, act, call, restart } = f;
    const run = config.runs[id];
    const { e, save } = evidence(t, f);
    save(e);
    const start = Date.now() + 3600000;
    const window = { from: start, until: start + 86400000, verified: true };
    config.planning = {
      availability: { [staff.tutor]: [window] },
      rooms: [{ ...window, id: "A", capacity: 15, modes: ["live"] }],
    };
    run.seats = 10;
    if (org === "unipathway") {
      run.scheduleLecture = randomUUID();
      config.timetableKey = randomBytes(32).toString("hex");
    } else {
      run.trainDirektReview = true;
      config.tdPlanKey = randomBytes(32).toString("hex");
    }
    restart();
    await act("author", "draft");
    await act("reviewer", "review", {
      rights: "R", accuracy: "A", assessment: "B", accessibility: "C", mapping: "D",
    });
    await act("registrar", "enrol", {
      route: "private", consent: "a", eligibility: "b", supportReview: "c", tutorCheck: "d",
    });
    await act("finance", "budget", {
      minor: 100, currency: org === "traindirekt" ? "EUR" : "PKR", authority: "verified",
    });
    const slot = { lesson: 1, room: "A", mode: "live", start };
    await act("tutor", "session", slot, org === "traindirekt" ? 200 : 409);
    const before = (await (await call("tutor")).json()).view;
    await act("tutor", "moveSession", { ...slot, previous: start, start: start + 7200000 }, 409);
    const command = {
      request: randomUUID(), revision: before.revision, action: "tdCancel",
      payload: { lesson: 1, previous: start, previousRoom: "A", reason: "Reviewed cancellation" },
    };
    const send = proof => call("tutor", "/decisions", "POST", command, { "x-td-plan": proof });
    assert.equal((await send(config.timetableKey ?? "0".repeat(64))).status, 409);
    if (org === "unipathway") {
      assert.deepEqual(before.sessions, []);
      return;
    }
    assert.equal(before.canMove, false);
    assert.equal((await send(config.tdPlanKey)).status, 200);
    restart();
    assert.equal((await (await send(config.tdPlanKey)).json()).applied, before.revision + 1);
    save({ ...e, revoked: true });
    assert.equal((await send(config.tdPlanKey)).status, 409);
  });
}
