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
  const restart = () => {
    s.close();
    s = delivery(config, auth);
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
