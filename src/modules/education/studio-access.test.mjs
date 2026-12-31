import { test } from "node:test";
import assert from "node:assert/strict";
import { studioAccess, studioNames } from "./studio-access.ts";
import { institutions } from "../../../services/content-creator-lab/education/connector.mjs";

test("Course Studio checks only the signed-in staff grants without listing or dispatching", async (t) => {
  assert.deepEqual(Object.keys(studioNames).sort(), [...institutions].sort());
  const signal = new AbortController().signal;
  const request = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "/api/education/v1");
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.equal(init.signal, signal);
    assert.equal(init.headers.Authorization, "Bearer synthetic");
    assert.deepEqual(JSON.parse(init.body), { action: "access" });
    return Response.json({ subject: "staff", institutions: ["skillfinch", "skillfinch"] });
  });
  await assert.rejects(studioAccess("staff", "", signal));
  assert.deepEqual(await studioAccess("staff", "synthetic", signal), ["skillfinch"]);
  assert.equal(request.mock.callCount(), 1);
});
for (const [name, data] of Object.entries({
  wrongSubject: { subject: "someone", institutions: ["skillfinch"] },
  invalid: { subject: "staff", institutions: ["constructor"] },
  malformed: { subject: "staff" },
  denied: null,
}))
  test("Course Studio rejects " + name, async (t) => {
    t.mock.method(globalThis, "fetch", async () =>
      Response.json(data, { status: data ? 200 : 403 }),
    );
    await assert.rejects(studioAccess("staff", "synthetic", new AbortController().signal));
  });
