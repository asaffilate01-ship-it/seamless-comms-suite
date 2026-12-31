import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { connector, run, classify } from "../services/growth/social-bridge.mjs";
import { digest } from "../services/growth/social-alerts.mjs";
import { plan } from "../services/growth/social-plan.ts";
async function folder(fn) {
  const path = await mkdtemp(join(tmpdir(), "social-"));
  try {
    await fn(path);
  } finally {
    await rm(path, { recursive: true, force: true });
  }
}
test("calendar separates kits, preserves existing dates and avoids duplicate copy", () =>
  folder(async (dir) => {
    const source = Array.from({ length: 9 }, (_, i) => ({
      id: randomUUID(),
      tenant_id: "tenant",
      brand_kit_id: "kit",
      status: "ready",
      channels: ["social"],
      objective: "Question " + i + "?",
      message: "Test tip.",
      call_to_action: "Save it.",
      offer: null,
      audience: "Team",
    }));
    const rows = [
      { ...source[0], tenant_id: "other" },
      source[0],
      { ...source[0], id: randomUUID() },
      ...source.slice(1),
    ];
    assert.deepEqual(await plan(dir, "2027-01-01", "tenant", "kit", rows), {
      scheduled: 7,
      missing: 0,
      skipped: 1,
    });
    assert.equal(
      (await plan(dir, "2027-01-01", "tenant", "kit", rows)).scheduled,
      0,
    );
    assert.equal(
      (await plan(dir, "2027-01-08", "tenant", "kit", rows)).scheduled,
      2,
    );
  }));
test("alerts coalesce, exclude author and never expose comment text", () =>
  folder(async (dir) => {
    let count = 0;
    const desk = async (day) => ({
      reviewer: true,
      alerts: [{ day }],
      items: [
        { id: "one", mine: false, state: "pending", caption: "SENSITIVE_FIXTURE_123" },
        { id: "two", mine: true, state: "pending" },
      ],
    });
    const send = async (body) => {
      assert.ok(!body.includes("SENSITIVE_FIXTURE_123"));
      assert.ok(body.includes("1 moderation"));
      count++;
    };
    await digest(desk, "2027-01-01", dir, send);
    await digest(desk, "2027-01-01", dir, send);
    assert.equal(count, 1);
  }));
const yt = { id: "id", remote: "channel123", channel: "YouTube" };
const row = {
  id: "item",
  profile: "id",
  kind: "reply",
  caption: "Thank you!",
  thread_ref: "ref1",
  channel: "YouTube",
  state: "approved",
};
const db = async (action, input) =>
  action === "reserve" ? { reserved: input.id } : { recorded: input.id };
test("only exact greetings, top-level channel match and approved response", async () => {
  for (const text of [
    "thanks, refund",
    "Thanks! call me",
    "hello, address?",
    "hi\ncomplaint",
  ])
    assert.equal(classify(text), "escalate");
  const requests = [];
  const mock = async (url, init) => {
    requests.push(url.pathname);
    assert.equal(init.redirect, "error");
    assert.equal(url.hostname, "www.googleapis.com");
    if (url.pathname.endsWith("/channels"))
      return Response.json({ items: [{ id: yt.remote }] });
    if (url.pathname.endsWith("/commentThreads"))
      return Response.json({
        items: [
          {
            snippet: {
              channelId: yt.remote,
              topLevelComment: {
                id: "ref1",
                snippet: { textDisplay: "Thanks!" },
              },
            },
          },
        ],
      });
    assert.equal(JSON.parse(init.body).snippet.parentId, "ref1");
    return Response.json({ id: "abc" });
  };
  const c = connector(yt, "fixture", null, mock);
  await assert.rejects(c.deliver({ ...row, state: "pending" }, null, db));
  assert.equal(requests.length, 0);
  await assert.rejects(c.deliver(row, null, async () => null));
  assert.equal(requests.length, 2);
  assert.equal(await c.deliver(row, null, db), "receipt recorded");
  await assert.rejects(
    connector({ ...yt, remote: "wrong" }, "fixture", null, mock).verify(),
  );
  assert.throws(() =>
    connector({ ...yt, channel: "X" }, "fixture", null, mock),
  );
});
test("Instagram uses the linked business identity and retains no message body", async () => {
  const mock = async (url) =>
    Response.json(
      url.pathname.endsWith("/me")
        ? { instagram_business_account: { id: "456" } }
        : url.pathname.endsWith("/media")
          ? { data: [{ id: "123" }] }
          : { data: [{ id: "789", text: "private issue" }] },
    );
  assert.deepEqual(
    await connector(
      { ...yt, channel: "Instagram", remote: "456" },
      "fixture",
      "v23.0",
      mock,
    ).scan(),
    [{ ref: "789", topic: "escalate" }],
  );
});
test("Facebook media mismatch and lost acknowledgement cannot retry", () =>
  folder(async (dir) => {
    const profile = { ...yt, channel: "Facebook", remote: "12345" };
    let requests = 0,
      reserved = false;
    const mock = async (url, init) => {
      if (init.method === "GET") return Response.json({ id: "12345" });
      assert.equal(url.pathname, "/v23.0/12345/photos");
      requests++;
      throw Error("timeout");
    };
    const c = connector(profile, "fixture", "v23.0", mock);
    const ops = async () => {
      if (reserved) throw Error("already reserved");
      reserved = true;
      return { reserved: row.id };
    };
    for (const f of ["cover.png", "proof.mp4"])
      await writeFile(join(dir, f), "sample");
    const sha = createHash("sha256").update("sample").digest("hex");
    const item = {
      ...row,
      kind: "post",
      channel: "Facebook",
      cover: sha,
      video: sha,
    };
    await assert.rejects(c.deliver({ ...item, cover: "bad" }, dir, ops));
    assert.equal(reserved, false);
    await assert.rejects(c.deliver(item, dir, ops));
    await assert.rejects(c.deliver(item, dir, ops));
    assert.equal(requests, 1);
  }));
test("operator must deliberately select an exact review ID", async () => {
  const env = {
    SOCIAL_PROFILE_ID: "id",
    SOCIAL_ACCOUNT_ID: yt.remote,
    SOCIAL_PROVIDER_TOKEN: "mock",
    SOCIAL_TENANT: "tenant",
    SOCIAL_USER_JWT: "fixture",
    SUPABASE_URL: "https://fixture.supabase.co",
    SUPABASE_ANON_KEY: "test",
  };
  await assert.rejects(
    run(env, ["deliver", "different"], async () =>
      Response.json({ profiles: [yt] }),
    ),
    /disabled/,
  );
});
