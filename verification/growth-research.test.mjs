import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { tick, research, qualify } from "../services/growth/research.mjs";

const job = { source: "CH", area: "Luton", sic: "45200", page: 1 };
const match = {
  company_number: "AB123456",
  company_name: "Test Works",
  company_status: "active",
  company_type: "ltd",
  sic_codes: ["45200"],
  registered_office_address: { locality: "Luton" },
};
test("CH filters, pagination, minimal fields and deduplication", async () => {
  const result = await research(job, "fixture", async (url, init) => {
    assert.equal(url.searchParams.get("start_index"), "25");
    assert.equal(url.hostname, "api.company-information.service.gov.uk");
    assert.equal(init.redirect, "error");
    return Response.json({
      items: [
        match,
        match,
        { ...match, company_number: "AA000000", company_status: "dissolved" },
        { ...match, company_number: "AA000001", sic_codes: ["55100"] },
      ],
    });
  });
  assert.deepEqual(result, {
    rows: [
      {
        ref: "AB123456",
        company: "Test Works",
        reason: "Active LTD · SIC 45200 · exact locality or postcode",
        score: 90,
      },
    ],
    more: false,
  });
  for (const sic of ["49410", "55100", "56210", "56101"])
    assert.equal(
      qualify({ ...job, sic }, { items: [{ ...match, sic_codes: [sic] }] }).rows
        .length,
      1,
    );
});
test("FSA receives no company key or private address output", async () => {
  const result = await research(
    { ...job, source: "FSA" },
    "never-send",
    async (url, init) => {
      assert.equal(url.searchParams.get("pageNumber"), "2");
      assert.equal(init.headers.Authorization, undefined);
      return Response.json({
        establishments: [
          {
            FHRSID: 42,
            BusinessName: "Test",
            BusinessType: "Restaurant",
            AddressLine1: "private",
          },
          { FHRSID: 43, BusinessName: "School", BusinessType: "School" },
        ],
      });
    },
  );
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].score, 55);
  assert.ok(!JSON.stringify(result).includes("private"));
});
test("missing setup, idle and redacted errors", async () => {
  assert.deepEqual(await research(job, ""), { fault: "configuration" });
  assert.equal(await tick(async () => null), "idle");
  assert.deepEqual(
    await tick(
      async (t, b) => (t ? b : { ...job, ticket: "test" }),
      "secret",
      () => {
        throw Error("secret");
      },
    ),
    { fault: "provider" },
  );
});
test("real migration with isolated Growth dependencies", async () => {
  const db = new PGlite();
  try {
    const [tenant, actor, brand, campaign, other] = Array.from(
      { length: 5 },
      () => randomUUID(),
    );
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;
 create function auth.uid() returns uuid language sql as $$select current_setting('test.actor')::uuid$$;
 create table tenant_members(tenant_id uuid,user_id uuid,role text);
 create table growth_studio_brands(id uuid primary key, tenant_id uuid, product_key text,revision int);
 create table growth_studio_campaigns(id uuid primary key, tenant_id uuid, product_key text,brand_id uuid,revision int);
 create function growth_studio_access(uuid,text) returns jsonb language sql as $$
 select jsonb_build_object('allowed',exists(select from tenant_members where tenant_id=$1 and user_id=auth.uid()),'canReview',exists(select from tenant_members where tenant_id=$1 and user_id=auth.uid() and role='owner'))$$;
 insert into tenant_members values('${tenant}','${actor}','owner'),('${tenant}','${other}','agent');
 insert into growth_studio_brands values('${brand}','${tenant}','omniqora',1);
 insert into growth_studio_campaigns values('${campaign}','${tenant}','omniqora','${brand}',1);
 set test.actor='${actor}';`);
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/20261231121000_growth_prospecting.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    const run = async (action, data = {}, scope = tenant) =>
      (
        await db.query("select growth_research($1,$2,$3,$4,$5) as r", [
          scope,
          brand,
          campaign,
          action,
          { brandRev: 1, campaignRev: 1, ...data },
        ])
      ).rows[0].r;
    const worker = async (ticket = null, batch = null) =>
      (
        await db.query("select growth_research_worker($1,$2,$3) as r", [
          tenant,
          ticket,
          batch,
        ])
      ).rows[0].r;
    await db.exec("set role authenticated");
    await assert.rejects(worker());
    await assert.rejects(db.query("select * from growth_candidates"));
    await assert.rejects(run("list", {}, other));
    const [draft] = await run("draft", {
      ...job,
      site: "https://test.invalid",
      segment: "garages",
    });
    const id = draft.id;
    const retry = await run("draft", {
      ...job,
      site: "https://test.invalid",
      segment: "garages",
    });
    assert.equal(retry.length, 1);
    assert.equal(retry[0].id, id);
    await db.exec(`set test.actor='${other}'`);
    await assert.rejects(run("approve", { id }));
    await db.exec(`set test.actor='${actor}';set role service_role`);
    assert.equal(await worker(), null);
    await db.exec("set role authenticated");
    await run("approve", { id });
    await db.exec("set role service_role");
    const first = await worker();
    assert.equal(await worker(), null);
    await db.exec("set role authenticated");
    await run("pause", { id });
    await db.exec("set role service_role");
    assert.equal(await worker(first.ticket, { rows: [] }), null);
    await db.exec("set role authenticated");
    await run("approve", { id });
    await db.exec("reset role");
    await db.exec("update tenant_members set role='agent'");
    assert.equal(await worker(), null);
    await db.query("update tenant_members set role='owner' where user_id=$1", [
      actor,
    ]);
    const live = await worker();
    const batch = qualify(live, { items: [match] });
    batch.more = true;
    assert.equal(await worker(live.ticket, batch), "active");
    assert.equal(await worker(live.ticket, batch), null);
    const saved = await run("shortlist", { id, ref: match.company_number });
    assert.equal(saved[0].results[0].stage, "shortlist");
    assert.ok(!("ticket" in saved[0]));
    await db.exec("update growth_searches set due=now()");
    const late = await worker();
    await db.exec("update growth_studio_campaigns set revision=2");
    assert.equal(await worker(late.ticket, batch), null);
    assert.equal((await run("list"))[0].stale, true);
    await assert.rejects(run("approve", { id, campaignRev: 2 }));
  } finally {
    await db.close();
  }
});

test("tenant-pinned website, local model and metadata fallback", async () => {
  const { analyse } = await import("../src/modules/growth/audience.server.ts");
  const env = {
    GROWTH_SITES_AB: "https://test.invalid",
    GROWTH_LOCAL_MODEL_AB: "local",
  };
  const mock = async (url, opt) => {
    assert.equal(opt.redirect, "error");
    if (url === "https://test.invalid")
      return new Response("<title>Fleet maintenance</title>", {
        headers: { "content-type": "text/html" },
      });
    assert.equal(url, "http://127.0.0.1:11434/api/chat");
    return Response.json({ message: { content: '{"sic":"49410"}' } });
  };
  await assert.rejects(analyse("test.invalid", "xy", env, mock));
  await assert.rejects(analyse("test.invalid.example", "ab", env, mock));
  assert.equal((await analyse("test.invalid", "ab", env, mock)).code, "49410");
  assert.deepEqual(
    await analyse(
      "test.invalid",
      "ab",
      { GROWTH_SITES_AB: env.GROWTH_SITES_AB },
      mock,
    ),
    { summary: "Fleet maintenance", code: "" },
  );
});
