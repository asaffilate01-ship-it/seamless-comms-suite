import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import {
  captions,
  replySuggestion,
} from "../src/modules/creative/social-copy.ts";
const draft = {
  objective: "Who checks?",
  message: "Pick a team member.",
  call_to_action: "Save it.",
};
test("all six destinations, disclosures and conservative replies", () => {
  const items = captions(draft, "2026-12-31", ["Disclosure"]);
  assert.equal(new Set(items.map((x) => x.caption)).size, 6);
  assert.ok(items.every((x) => x.caption.endsWith("Disclosure")));
  assert.ok(replySuggestion("Thanks!"));
  assert.equal(replySuggestion("thanks but need a refund"), "");
});
test("moderation with actual migration and isolated creative fixtures", async () => {
  const db = new PGlite();
  const [tenant, kit, brief, author, admin, other] = Array.from(
    { length: 6 },
    () => randomUUID(),
  );
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
 create schema auth;
 create function auth.uid() returns uuid language sql as $$select current_setting('test.actor')::uuid$$;
 create table tenant_members(tenant_id uuid,user_id uuid,role text);
 create function has_tenant_entitlement(uuid,text) returns boolean language sql as $$select current_setting('test.access')='yes' and $2='omniqora.creative'$$;
 create table creative_brand_kits(id uuid primary key,tenant_id uuid,product_key text,name text,banned_terms text[],required_disclaimers text[],status text);
 create table creative_briefs(id uuid primary key,tenant_id uuid,product_key text,brand_kit_id uuid,channels text[],status text,message text);
 insert into creative_brand_kits values('${kit}','${tenant}','voxentri','Demo','{banned}','{Disclosure}','approved');
 insert into creative_briefs values('${brief}','${tenant}','voxentri','${kit}','{social}','ready','Example');
 insert into tenant_members values('${tenant}','${author}','owner'),('${tenant}','${admin}','admin'),('${tenant}','${other}','agent');
 set test.access='yes';`);
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/20261231130500_creative_social_review.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/20261231142000_social_operations.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    const ops = async (action = "list", input = {}, t = tenant) =>
      (await db.query("select social_ops($1,$2,$3) as x", [t, action, input]))
        .rows[0].x;
    const as = (id) => db.exec(`set role authenticated;set test.actor='${id}'`);
    const run = async (action = "list", data = {}, t = tenant) =>
      (
        await db.query(
          "select social_desk($1,(now() at time zone 'Europe/London')::date,$2,$3) as x",
          [t, action, data],
        )
      ).rows[0].x;
    await as(author);
    await assert.rejects(db.query("select * from creative_social_review"));
    await assert.rejects(run("list", {}, other));
    await db.exec("set test.access='no'");
    await assert.rejects(run());
    await db.exec("set test.access='yes'");
    const pin = { kit, channel: "Facebook", remote: "1234" };
    await as(other);
    await assert.rejects(ops("register", pin));
    await as(author);
    const profile = (await ops("register", pin)).profiles[0].id;
    await assert.rejects(ops("list", {}, other));
    await assert.rejects(ops("register", pin));
    const events = [{ ref: "test_ref", topic: "hello" }];
    await ops("ingest", { profile, events });
    assert.equal((await ops("ingest", { profile, events })).threads.length, 1);
    assert.equal(
      (
        await ops("ingest", {
          profile,
          events: [{ ref: "test_ref", topic: "thanks" }],
        })
      ).threads[0].topic,
      "escalate",
    );
    const post = {
      brief,
      kind: "post",
      cover: "1".repeat(64),
      video: "2".repeat(64),
      items: captions(draft, "2026-12-31", ["Disclosure"]),
    };
    for (const caption of [
      "bANNed Disclosure",
      "No required copy",
      "Disclosure guaranteed",
      "Disclosure " + "z".repeat(281),
    ]) {
      await assert.rejects(
        run("submit", {
          ...post,
          items: [post.items[0], { channel: "X", caption }],
        }),
      );
      assert.equal((await run()).items.length, 0);
    }
    const saved = await run("submit", post);
    assert.equal(saved.items.length, 6);
    await assert.rejects(run("submit", post));
    const decide = {
      ...post,
      rightsChecked: true,
      ids: saved.items.map((x) => x.id),
    };
    await assert.rejects(run("approve", decide));
    await as(other);
    await assert.rejects(run("approve", decide));
    await as(admin);
    assert.equal((await run()).alerts[0].waiting, 6);
    await assert.rejects(run("approve", { ...decide, cover: "0".repeat(64) }));
    await assert.rejects(run("approve", { ...decide, rightsChecked: false }));
    assert.ok(
      (await run("approve", decide)).items.every((i) => i.state === "approved"),
    );
    await assert.rejects(run("approve", decide));
    const postId = saved.items.find((x) => x.channel === "Facebook").id;
    const claim = {
      ...pin,
      id: postId,
      caption: post.items[0].caption,
      kind: "post",
      cover: post.cover,
      video: post.video,
    };
    await assert.rejects(ops("reserve", { ...claim, remote: "9999" }));
    await assert.rejects(ops("reserve", { ...claim, caption: "changed" }));
    await as(author);
    await assert.rejects(ops("reserve", claim));
    await as(admin);
    assert.equal((await ops("reserve", claim)).reserved, postId);
    await assert.rejects(ops("reserve", claim));
    await assert.rejects(run("withdraw", { id: postId }));
    await ops("receipt", { id: postId, receipt: "abc123" });
    await assert.rejects(ops("receipt", { id: postId, receipt: "other" }));
    for (const ref of ["one", "two", "three"]) {
      await as(author);
      await ops("ingest", { profile, events: [{ ref, topic: "thanks" }] });
      const sent = await run("submit", {
        brief,
        kind: "reply",
        ref,
        items: [
          {
            channel: "Facebook",
            caption: replySuggestion("thanks") + " Disclosure",
          },
        ],
      });
      await as(admin);
      await run("approve", {
        ids: [sent.items.find((i) => i.thread_ref === ref).id],
        rightsChecked: true,
      });
    }
    // A mandatory disclosure means raw boilerplate is never a valid shortcut.
    assert.equal((await ops()).suggestions.length, 0);
    await db.exec(
      "reset role;update creative_brand_kits set required_disclaimers='{}'",
    );
    for (const ref of ["first", "second", "third"]) {
      await as(author);
      await ops("ingest", { profile, events: [{ ref, topic: "thanks" }] });
      const sent = await run("submit", {
        brief,
        kind: "reply",
        ref,
        items: [{ channel: "Facebook", caption: replySuggestion("thanks") }],
      });
      await as(admin);
      await run("approve", {
        ids: [sent.items.find((i) => i.thread_ref === ref).id],
        rightsChecked: true,
      });
      assert.equal((await ops()).suggestions.length, ref === "third" ? 1 : 0);
    }
    await db.exec(
      "reset role;update creative_brand_kits set required_disclaimers='{Disclosure}'",
    );
    await as(admin);
    assert.equal((await ops()).suggestions.length, 0);
    const reply = {
      brief,
      kind: "reply",
      ref: "comment_41",
      items: [{ channel: "X", caption: "Thank you! Disclosure" }],
    };
    await assert.rejects(
      run("submit", {
        ...reply,
        items: [{ channel: "X", caption: "We promise a refund. Disclosure" }],
      }),
    );
    const result = await run("submit", reply);
    await assert.rejects(run("submit", reply));
    await as(author);
    const ids = [result.items.find((x) => x.thread_ref === "comment_41").id];
    await run("return", { ids, reason: "Different response needed" });
    await db.exec(
      "reset role;update creative_brand_kits set banned_terms='{changed}'",
    );
    await as(admin);
    assert.ok((await run()).items.every((x) => x.stale));
  } finally {
    await db.close();
  }
});

test("daily offline handoff verifies media before requesting review", async () => {
  const { daily } = await import("../services/growth/social-day.ts");
  const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { createHash } = await import("node:crypto");
  const dir = await mkdtemp(tmpdir() + "/social-");
  const sha = createHash("sha256").update("fixture").digest("hex");
  try {
    await writeFile(
      dir + "/brief.json",
      JSON.stringify({
        format: "voxentri.connect-brief.v1",
        source: "omniqora.ads",
        requestId: 1,
        title: "Check?",
        objective: "Check?\nReview this tip.",
        cta: "Save it.",
      }),
    );
    await writeFile(
      dir + "/proof.json",
      JSON.stringify({
        format: "voxentri.social-proof.v1",
        status: "review",
        brief: 1,
        video: sha,
        cover: sha,
      }),
    );
    for (const f of ["cover.png", "proof.mp4"])
      await writeFile(dir + "/" + f, "fixture");
    const date = "2027-01-01";
    assert.equal((await daily(dir, date)).length, 6);
    let count = 0;
    await daily(dir, date, async () => {
      count++;
    });
    await writeFile(dir + "/proof.mp4", "changed");
    await assert.rejects(
      daily(dir, date, async () => {
        count++;
      }),
    );
    assert.equal(count, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
