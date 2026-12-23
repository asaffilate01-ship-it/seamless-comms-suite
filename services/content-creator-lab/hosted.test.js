import test from "node:test";
import assert from "node:assert/strict";
import { hosted } from "./hosted.js";
import { catalog } from "./catalog.js";
import { schools } from "./web/course.js";
test("All eight drafts + Compass MFA, role and scope", async (t) => {
  assert.deepEqual(Object.keys(catalog), Object.keys(schools));
  let admin = true,
    verified = true;
  const app = hosted(
    {
      COMPASS_URL: "https://example.invalid",
      COMPASS_PUBLIC_KEY: "sb_publishable_mock",
      STUDIO_GRANTS: JSON.stringify({ staff: ["skillfinch"] }),
    },
    async (path) =>
      Response.json(
        path.includes("/user_roles")
          ? admin
            ? [{ role: "admin" }]
            : []
          : {
              id: "staff",
              factors: verified
                ? [{ status: "verified", factor_type: "totp" }]
                : [],
            },
      ),
  );
  await new Promise((done) => app.listen(0, "127.0.0.1", done));
  t.after(() => app.close());
  const url = "http://127.0.0.1:" + app.address().port;
  const go = (org, aal = "aal2", action = "template", more = {}) =>
    fetch(url + "/" + action, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization:
          "Bearer a." +
          Buffer.from(
            JSON.stringify({ sub: "staff", aal, exp: Date.now() / 1000 + 100 }),
          ).toString("base64url") +
          ".c",
      },
      body: JSON.stringify({ org, ...more }),
    });
  assert.equal((await fetch(url + "/syllabus.txt")).status, 404);
  assert.equal((await go("skillfinch", "aal1")).status, 403);
  assert.equal((await go("aviation")).status, 403);
  assert.equal((await go("skillfinch")).status, 200);
  assert.equal(
    (
      await go("skillfinch", "aal2", "file", {
        format: "pptx",
        course: catalog.skillfinch,
        i: 0,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await go("skillfinch", "aal2", "file", {
        format: "pptx",
        course: catalog.aviation,
        i: 0,
      })
    ).status,
    403,
  );
  verified = false;
  assert.equal((await go("skillfinch")).status, 403);
  verified = true;
  admin = false;
  assert.equal((await go("skillfinch")).status, 403);
});
