import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { canonical, align, draft, parseTrack } from "../web/evidence.js";
import { labs, workshopLesson } from "../web/ai-workshop.js";
import { handout } from "../curriculum/player.mjs";
import { schools } from "../web/course.js";
import { institutions, project } from "../education/connector.mjs";
import { deliver } from "../education/service.mjs";
import { captionRoute } from "./captions.mjs";
import { library } from "./library.mjs";
const meta = {
  title: "Technical exercises",
  board: "Independent",
  version: "1",
  reference: "synthetic goals",
  level: "Introductory",
  rights: "Synthetic",
  authorised: true,
  minutes: 90,
};
const rows = Object.entries(labs).map(([lab, v]) => ({
  lab,
  lesson: workshopLesson(lab),
  goal: v[1],
  refs: [{ source: 0, at: 45 }],
  decision: "private-998",
}));
const sample =
  "WEBVTT\n\n00:02:40.000 --> 00:02:43.000\nRate 15% on sales\n\n02:12:13.123 --> 02:12:14.234\nTest recall";
test("three tracks, long timestamps, OCR, differing claims, missing topic", () => {
  const s = [
    sample,
    sample.replace("15%", "not 20%"),
    '[{"kind":"ocr","text":"sales rate 15%","at":7}]',
  ].map((t, i) => ({ label: String(i), cues: parseTrack(t) }));
  const [first, later, missing] = align(
    ["Sales rate", "Test recall", "No coverage"],
    s,
  );
  assert.deepEqual(first.flags, ["Compare figures", "Check wording"]);
  assert.equal(later.matches[0].at, 7933.123);
  assert.equal(first.matches[2].kind, "ocr");
  assert.deepEqual(missing.flags, ["No match"]);
  assert.throws(() => parseTrack("no timestamps"));
  assert.throws(() => parseTrack('[{"at":-1,"kind":"speech","text":"x"}]'));
  assert.throws(() => align(["x", "x"], s));
  assert.equal(
    parseTrack("1\n00:00:02,010 --> 00:00:03,000\nHello")[0].at,
    2.01,
  );
});
test("caption endpoint accepts only one permitted video and drops query tracking", async () => {
  const url = "https://m.youtube.com/watch?v=Jzps8q2es7c&list=x";
  for (const x of [
    "http://youtube.com/watch?v=Jzps8q2es7c",
    "https://youtube.com.invalid/watch?v=Jzps8q2es7c",
    "https://youtu.be/short",
  ])
    assert.throws(() => canonical(x));
  const send = (x, status = 200) => status;
  const read = captionRoute({ OQ_CAPTIONS_ENABLED: "1" }, async (_, args) => {
    assert.equal(args[2], "https://www.youtube.com/watch?v=Jzps8q2es7c");
    return { stdout: sample };
  });
  assert.equal(await captionRoute({})({}, send), 503);
  assert.equal(await read({ url, lang: "en" }, send), 400);
  assert.equal(await read({ url, lang: "en", authorised: true }, send), 200);
});
test("persistent private tracks are scoped and deduplicated", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "video-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const file = join(dir, "db");
  const q = library(file),
    v = {
      action: "put",
      rights: "permitted",
      label: "A",
      cues: parseTrack(sample),
    };
  const { digest } = q("skillfinch", "a", v);
  assert.equal(q("skillfinch", "a", v).digest, digest);
  const read = library(file);
  for (const [org, id] of [
    ["skillfinch", "b"],
    ["stemcoach", "a"],
  ]) {
    assert.throws(() => read(org, id, { action: "get", digest }));
    assert.equal(read(org, id, { action: "remove", digest }).removed, false);
  }
  assert.equal(
    read("skillfinch", "a", { action: "list", term: "recall" }).length,
    1,
  );
  assert.equal(
    read("skillfinch", "a", { action: "get", digest }).cues.length,
    2,
  );
  assert.equal(
    q("skillfinch", "a", { action: "remove", digest }).removed,
    true,
  );
});
test("no incomplete draft or missing rights", () => {
  assert.throws(() =>
    draft("skillfinch", { ...meta, authorised: false }, rows),
  );
  assert.throws(() =>
    draft("skillfinch", meta, [{ ...rows[0], decision: "" }]),
  );
});
for (const org of institutions)
  test(
    org + " | course, private projection, stage and acknowledge",
    async () => {
      const c = draft(org, meta, rows);
      assert.equal(c.school, schools[org]);
      const body = project(c, org);
      assert.equal(body.classes.length, 3);
      assert.ok(body.classes[1].lab.startsWith("[AI:threshold]"));
      for (const data of [JSON.stringify(body), handout(c)])
        assert.ok(
          !data.includes("private-998") &&
            !data.includes(rows[1].lesson.answer),
        );
      assert.throws(() =>
        project(c, org === "skillfinch" ? "ilmvero" : "skillfinch"),
      );
      const id = randomUUID(),
        event = {
          id,
          course: randomUUID(),
          institution: org,
          revision: 1,
          content: body,
        },
        receiver = randomUUID(),
        space = randomUUID();
      let ack = 0;
      const rpc = async (name, x) => {
        assert.equal(x.p_space, space);
        if (name === "omni_delivery_v1")
          return { institution: org, subject: receiver, token: "a".repeat(64) };
        if (x.p_action === "pending") return [event];
        assert.equal(x.p_action, "ack");
        ack++;
        return { id };
      };
      const targets = {
        [org]: { url: "https://receiver.invalid", key: "synthetic" },
      };
      assert.equal(await deliver(org, space, rpc, {}), "unbound");
      await assert.rejects(
        deliver(org, space, rpc, targets, async () =>
          Response.json({ id, durable: false }),
        ),
      );
      assert.equal(ack, 0);
      assert.equal(
        await deliver(
          org,
          space,
          rpc,
          targets,
          async (url, x) => {
            assert.ok(
              url.endsWith(
                org === "aviation" ? "/oq_aviation_stage_v1" : "/oq_stage_v1",
              ),
            );
            assert.deepEqual(JSON.parse(x.body).p_event, event);
            return Response.json({ id, durable: true });
          },
          id,
        ),
        "staged",
      );
      assert.equal(ack, 1);
    },
  );
import { educationTools } from "../delivery/education-mcp.mjs";
test("optional MCP report is pinned to one institution and strips source and lesson text", () => {
  const report = { org: "skillfinch", sources: [{ label: "private" }], rows };
  const handle = educationTools("skillfinch", undefined, () => report);
  const call = (method, params) =>
    handle({ jsonrpc: "2.0", method, id: 1, params });
  call("initialize");
  handle({ jsonrpc: "2.0", method: "notifications/initialized" });
  const args = { name: "review_video_coverage", arguments: {} };
  const res = call("tools/call", args).result;
  assert.equal(res.structuredContent.rows[0].evidence[0].seconds, 45);
  assert.doesNotMatch(JSON.stringify(res), /private|urgent/);
  report.org = "unipathway";
  assert.equal(call("tools/call", args).result.isError, true);
});
import { writeFileSync, chmodSync } from "node:fs";
import { runCourse } from "./run-course.mjs";
test("delivery requires a protected course file, approved release mode and correct school", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "run-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const org = "skillfinch",
    id = randomUUID(),
    file = join(dir, id + ".json");
  const c = draft(org, meta, rows);
  writeFileSync(file, JSON.stringify(c), { mode: 0o600 });
  const cfg = {
    org,
    requireRelease: true,
    videoDir: dir,
    runs: { [id]: { plan: "video", exchange: { course: randomUUID() } } },
  };
  assert.deepEqual(runCourse(cfg, id), c);
  assert.throws(() => runCourse({ ...cfg, org: "ilmvero" }, id));
  assert.throws(() => runCourse({ ...cfg, requireRelease: false }, id));
  chmodSync(file, 0o644);
  assert.throws(() => runCourse(cfg, id));
});
import { hosted } from "../hosted.js";
test("the hosted routes check authentication, MFA and grants before storage", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "host-"));
  const server = hosted(
    {
      OQ_VIDEO_DB: join(dir, "tracks.db"),
      COMPASS_URL: "https://example.invalid",
      COMPASS_PUBLIC_KEY: "sb_publishable_test",
      STUDIO_GRANTS: JSON.stringify({ author: ["skillfinch"] }),
    },
    async (url) =>
      Response.json(
        url.includes("user_roles")
          ? [{ role: "admin" }]
          : {
              id: "author",
              factors: [{ status: "verified", factor_type: "totp" }],
            },
      ),
  );
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  t.after(() => {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const call = (org, aal, route = "video-library") =>
    fetch("http://127.0.0.1:" + server.address().port + "/" + route, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: aal
          ? "Bearer a." +
            Buffer.from(
              JSON.stringify({
                sub: "author",
                aal,
                exp: Date.now() / 1000 + 100,
              }),
            ).toString("base64url") +
            ".b"
          : "",
      },
      body: JSON.stringify({ org, action: "list", term: "" }),
    });
  assert.equal((await call("skillfinch")).status, 401);
  assert.equal((await call("skillfinch", "aal1")).status, 403);
  assert.equal((await call("stemcoach", "aal2")).status, 403);
  assert.equal((await call("stemcoach", "aal2", "video-captions")).status, 403);
  assert.equal(
    (await call("skillfinch", "aal2", "video-captions")).status,
    503,
  );
  assert.deepEqual(await (await call("skillfinch", "aal2")).json(), []);
});
