import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { gateway } from "./gateway.mjs";
import { project, synchronise, institutions } from "./connector.mjs";
const origin = "https://education.invalid",
  receiver = randomUUID(),
  token = randomUUID(),
  author = randomUUID(),
  space = randomUUID(),
  id = randomUUID(),
  course = randomUUID();
const settings = {
  STUDIO_GRANTS: JSON.stringify({ [author]: ["skillfinch"] }),
  OQ_EDUCATION_SPACES: JSON.stringify({
    skillfinch: {
      space,
      enabled: true,
      expires: "2099-01-01",
      receiver,
      staff: [author],
      secretEnv: "OQ_EDU_RECEIVER_TEST",
    },
  }),
  OQ_EDU_RECEIVER_TEST: token,
  COMPASS_URL: "https://compass.invalid",
  COMPASS_PUBLIC_KEY: "public",
  SUPABASE_URL: "https://db.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "server-only",
};
let last,
  ack = 0;
const mock = async (url, opts) => {
  if (String(url).endsWith("/auth/v1/user"))
    return Response.json({
      id: author,
      factors: [{ factor_type: "totp", status: "verified" }],
    });
  if (String(url).includes("user_roles"))
    return Response.json([{ role: "admin" }]);
  last = JSON.parse(opts.body);
  if (last.p_action === "moderated_ack") ack++;
  return Response.json(
    last.p_action === "moderated_pending"
      ? [
          {
            id,
            course,
            revision: 1,
            institution: "skillfinch",
            content: { title: "class" },
          },
        ]
      : { id },
  );
};
const request = async (url, opts) =>
  gateway(new Request(url, opts), settings, mock);
const input = {
  origin,
  token,
  request,
  institution: "skillfinch",
  stage: async (x) => ({ id: x.eventId, durable: true }),
};
await assert.rejects(synchronise({ ...input, stage: async () => null }));
assert.equal(ack, 0);
await assert.rejects(synchronise({ ...input, institution: "aviation" }));
assert.equal((await synchronise(input)).status, "staged");
assert.equal(ack, 1);
const draft = {
  title: "Test",
  version: "1",
  outcomes: ["Goal"],
  classes: [
    {
      ids: [0],
      content: {
        title: "Lesson",
        explanation: "x",
        workedExample: "x",
        activity: "x",
        lab: "x",
        quiz: "x",
        answer: "SECRET",
        homework: "x",
        revision: "x",
        reading: "x",
        slides: Array(6).fill({
          title: "x",
          body: "x",
          support: "x",
          notes: "SECRET",
        }),
      },
    },
  ],
};
for (const org of institutions)
  assert(
    !JSON.stringify(project({ ...draft, code: org + "-01" }, org)).includes(
      "SECRET",
    ),
  );
const save = (aal) =>
  request(origin, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization:
        "Bearer h." +
        Buffer.from(
          JSON.stringify({ sub: author, aal, exp: Date.now() / 1000 + 300 }),
        ).toString("base64url") +
        ".sig",
    },
    body: JSON.stringify({
      action: "save",
      institution: "skillfinch",
      data: {
        draft: { ...draft, code: "skillfinch-01" },
        learner: { answer: "SECRET" },
        subject: receiver,
      },
    }),
  });
assert.equal((await save("aal1")).status, 403);
assert.equal((await save("aal2")).status, 200);
assert.equal(last.p_subject, author);
assert.equal(last.p_space, space);
assert(!JSON.stringify(last.p_data.learner).includes("SECRET"));
console.log(
  "Institution projections, access, revision handoff and durable receipt checks passed",
);
