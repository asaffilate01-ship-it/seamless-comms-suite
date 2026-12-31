import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { submitOne, reconcile } from "../services/growth/listings.mjs";
const [tenant, actor, other, brand, foreign] = Array.from({ length: 5 }, () =>
  randomUUID(),
);
const db = new PGlite(),
  sql = (q) => db.exec(q);
const host = "directory.example",
  mailbox = "marketing@business.example";
const profile = {
  name: "Fixture",
  domain: "business.example",
  town: "London",
  category: "Software",
  phone: "+441234567890",
  whatsapp: "",
  description: "Independent business software for UK organisations.",
};
const draft = { host, profile, mailbox };
const one = async (q, params) => (await db.query(q, params)).rows[0].r;
const cmd = (op, data = {}, scope = tenant) =>
  one("select growth_directory($1,$2,1,$3,$4) r", [
    scope,
    brand,
    op,
    JSON.stringify(data),
  ]);
const rpc = (_, a) =>
  one("select growth_directory_gateway($1,$2,$3,$4,$5) r", [
    a._tenant,
    a._host,
    a._op,
    a._job,
    a._version,
  ]);
const grant = async (h) =>
  sql(
    `insert into growth_listings.permits values('${tenant}','${brand}','business.example','${h}','${mailbox}',now()+interval '2 days')`,
  );
const adapter = { tenant, priceMinor: 0, townOnly: true, passwordless: true };
const opts = {
  tenant,
  host,
  rpc,
  entitled: async () => true,
  adapters: new Map([[host, adapter]]),
};
test("Install and enforce role, scope and data minimisation", async () => {
  await sql(`create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create function auth.uid() returns uuid language sql as $$select current_setting('test.actor')::uuid$$;
create table tenant_members(tenant_id uuid,user_id uuid,role text);
create table growth_studio_brands(id uuid primary key, tenant_id uuid, product_key text,revision int);
create function growth_studio_access(uuid,text) returns jsonb language sql as $$
 select jsonb_build_object('allowed',exists(select from public.tenant_members where tenant_id=$1 and user_id=auth.uid()),'canReview',exists(select from public.tenant_members where tenant_id=$1 and user_id=auth.uid() and role='owner'))$$;
insert into tenant_members values('${tenant}','${actor}','owner'),('${tenant}','${other}','agent');
insert into growth_studio_brands values('${brand}','${tenant}','omniqora',1);
set test.actor='${actor}';`);
  await sql(
    await readFile(
      new URL(
        "../supabase/migrations/20261231143000_growth_directories.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await sql("set role authenticated");
  await assert.rejects(cmd("list", {}, foreign));
  await assert.rejects(sql("select * from growth_listings.jobs"));
  await assert.rejects(rpc("", { _tenant: tenant, _host: host, _op: "claim" }));
  await sql(`set test.actor='${other}'`);
  await assert.rejects(cmd("list"));
  await sql(`set test.actor='${actor}'`);
  for (const bad of [
    { ...draft, mailbox: "a@wrong.test" },
    { ...draft, profile: { ...profile, postcode: "LU1" } },
    {
      ...draft,
      profile: { ...profile, description: profile.description + " LU1 1AA" },
    },
    { ...draft, host: "https://localhost" },
  ])
    await assert.rejects(cmd("draft", bad));
  assert.deepEqual(await cmd("list"), []);
});
let id;
test("Immutable draft, explicit approval and no automatic dispatch without permits", async () => {
  id = (await cmd("draft", draft)).id;
  await assert.rejects(cmd("draft", draft));
  await assert.rejects(cmd("approve", { id, version: 1 }));
  await assert.rejects(
    cmd("approve", { id, version: 1, confirmed: true, automatic: true }),
  );
  await sql("reset role");
  await grant(host);
  await sql("set role authenticated");
  await cmd("approve", { id, version: 1, confirmed: true, automatic: true });
  await assert.rejects(cmd("approve", { id, version: 1, confirmed: true }));
  await sql("reset role");

  assert.equal(
    await submitOne({ ...opts, entitled: async () => false }),
    "disabled",
  );
  assert.equal(
    await submitOne({
      ...opts,
      adapters: new Map([[host, { ...adapter, priceMinor: 1 }]]),
    }),
    "disabled",
  );
});
test("One submission, private email, verified status, replay and manual publication evidence", async () => {
  let sent;
  adapter.submit = async (p) => {
    sent = p;
    return {
      idempotencyKey: p.idempotencyKey,
      status: "verification",
      chargeMinor: 0,
      visibility: "town_only",
    };
  };
  assert.equal(await submitOne(opts), "verification");
  assert.equal(JSON.stringify(sent.publicListing).includes(mailbox), false);
  assert.equal(sent.privateOwnerEmail, mailbox);
  assert.equal(await submitOne(opts), "idle");
  const verify = async () => ({
    id,
    tenant,
    host,
    version: 4,
    type: "verification_complete",
  });
  assert.equal(
    await reconcile({ ...opts, verify: async () => null }),
    "ignored",
  );
  assert.equal(await reconcile({ ...opts, verify }), "review");
  assert.equal(await reconcile({ ...opts, verify }), "ignored");
  const evidence = { id, version: 5, confirmed: true };
  await assert.rejects(
    cmd("live", {
      ...evidence,
      url: "https://directory.example.evil.test/company",
    }),
  );
  await cmd("live", { ...evidence, url: "https://directory.example/company" });
  assert.equal((await cmd("list"))[0].history.length, 6);
});
test("Batch creation is atomic and never authorises a submission", async () => {
  const batch = (hosts) => cmd("batch", { hosts, mailbox, profile });
  const before = (await cmd("list")).length;
  await assert.rejects(batch(["one.example", host]));
  await assert.rejects(batch(["one.example", "ONE.example"]));
  await assert.rejects(batch(["one.example", "invalid"]));
  await assert.rejects(
    batch(Array.from({ length: 21 }, (_, i) => "d" + i + ".example")),
  );
  assert.equal((await cmd("list")).length, before);
  assert.equal((await batch(["one.example", "two.example"])).drafts, 2);
  assert.equal(
    (await cmd("list")).filter((j) => j.state === "draft" && !j.automatic)
      .length,
    2,
  );
});
test("Expiry, cancellation, removed permissions, stale brand and unknown receipt", async () => {
  for (const mode of [
    "expired",
    "stopped",
    "removed",
    "stale",
    "manual",
    "error",
  ]) {
    const h = mode + ".example",
      k = (await cmd("draft", { ...draft, host: h })).id;
    await grant(h);
    await cmd("approve", {
      id: k,
      version: 1,
      confirmed: true,
      automatic: mode !== "manual",
    });
    if (mode === "expired")
      await sql(
        `update growth_listings.jobs set expires=now() where id='${k}'`,
      );
    if (mode === "stopped") await cmd("stop", { id: k, version: 2 });
    if (mode === "removed") await sql("update tenant_members set role='agent'");
    if (mode === "stale")
      await sql("update growth_studio_brands set revision=2");
    const run = () =>
      submitOne({
        ...opts,
        host: h,
        adapters: new Map([
          [
            h,
            {
              ...adapter,
              submit: async () => {
                throw Error("ambiguous");
              },
            },
          ],
        ]),
      });
    assert.equal(await run(), mode === "error" ? "uncertain" : "idle");
    assert.equal(await run(), "idle");
    await sql(
      `update tenant_members set role='owner' where user_id='${actor}';update growth_studio_brands set revision=1`,
    );
  }
  await db.close();
});
import { createHmac, randomBytes } from "node:crypto";
import { directoryPartner } from "../services/growth/directory-partner.mjs";
test("Partner transport rejects redirects, wrong tenant, unsigned and expired receipts", async () => {
  const origin = "https://partner.example",
    apiToken = randomBytes(24).toString("hex"),
    eventKey = randomBytes(32).toString("hex");
  const config = {
    tenant,
    host,
    origin,
    apiToken,
    eventKey,
    allowedOrigins: [origin],
  };
  let calls = 0;
  const fake = {
    entitled: async () => true,
    rpc: async (_, a) => {
      calls++;
      if (a._op === "claim")
        return {
          state: "sending",
          expires: new Date(Date.now() + 60000),
          id,
          profile,
          mailbox,
        };
      return { state: a._op };
    },
    send: async (url, init) => {
      assert.equal(url, origin + "/v1/listings");
      assert.equal(init.redirect, "error");
      assert.equal(JSON.parse(init.body).maxCostMinor, 0);
      return Response.json({
        tenant,
        host,
        idempotencyKey: id,
        status: "verification",
        chargeMinor: 0,
        visibility: "town_only",
      });
    },
  };
  assert.throws(() =>
    directoryPartner({ ...config, origin: "https://unlisted.example" }, fake),
  );
  const connection = directoryPartner(config, fake);
  assert.equal(await connection.tick(), "verification");
  const e = { tenant, host, id, type: "verification_complete", version: 4 };
  const sign = (obj, ts = String(Date.now())) => {
    const body = JSON.stringify(obj);
    return [
      body,
      ts,
      createHmac("sha256", eventKey)
        .update(ts + "." + body)
        .digest("hex"),
    ];
  };
  for (const a of [
    sign({ ...e, tenant: other }),
    sign({ ...e, token: "discard" }),
    sign(e, String(Date.now() - 130000)),
    ["{}", String(Date.now()), "0".repeat(64)],
  ])
    assert.equal(await connection.receive(...a), "ignored");
  assert.equal(calls, 2);
  assert.equal(await connection.receive(...sign(e)), "review");
  assert.equal(calls, 3);
});
