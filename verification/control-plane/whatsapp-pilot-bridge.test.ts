import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { rehearsalResponse } from "../../src/modules/connect/service/rehearsal.server";
import { update } from "../../src/modules/connect/service/hub/update";
import { brands, empty, expectedPhases } from "../../src/modules/connect/service/hub/whatsapp";
const url = "https://omniqora.itechlounge.co.uk/api/integrations/connect/events?wa-test=";
for (const b of brands) {
  test(b.name + " service simulation, CORS and redaction", async () => {
    const origin = b.url ? new URL(b.url).origin : new URL(url).origin;
    const res = await rehearsalResponse(new Request(url + b.id, { headers: { origin } }));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("Access-Control-Allow-Origin"), origin);
    const data = await res.json();
    assert.deepEqual(Object.keys(data).sort(), ["live", "mode", "phases", "product", "protocol"]);
    assert.equal(data.live, false);
    assert.equal(data.product, b.id);
    assert.deepEqual(data.phases, expectedPhases(b.id));
    assert.equal(data.phases.at(-1), "opt-out");
    assert.equal(
      data.phases.includes("checkout-preview"),
      ["mealdeck", "epos", "motoresq"].includes(b.id),
    );
    assert.equal(
      (
        await rehearsalResponse(
          new Request(url + b.id, { headers: { origin: "https://other.invalid" } }),
        )
      ).status,
      404,
    );
    assert.equal((await rehearsalResponse(new Request(url + b.id + "&tenant=other"))).status, 404);
    assert.equal(
      (await rehearsalResponse(new Request(url + b.id, { method: "POST" }))).status,
      404,
    );
  });
}
test("104 cases and no live capability, unrecognised values or viewer edits", () => {
  const input = { action: "test", brand: "all", item: "all", value: "run:11111" };
  const { state } = update(empty(), "owner", input);
  assert.equal(Object.keys(state.results).filter((key) => !key.endsWith(".service")).length, 104);
  assert.equal(state.failures.length, 0);
  assert.throws(() => update(state, "viewer", input));
  for (const action of ["activate", "send", "charge", "book", "vault"]) {
    assert.throws(() =>
      update(state, "admin", {
        action,
        item: "Meta app secret",
        value: "untrusted",
        brand: "epos",
      }),
    );
  }
});
test("shared storage migration preserves workspace boundaries and revision checks", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role;create table tenants(id uuid primary key);",
    );
    await db.exec(
      await readFile("supabase/migrations/20261226183000_whatsapp_pilot_state.sql", "utf8"),
    );
    const tenant = crypto.randomUUID(),
      actor = crypto.randomUUID();
    await db.query("insert into tenants values($1)", [tenant]);
    await db.query("insert into whatsapp_pilot_state values($1,1,'{}',$2)", [tenant, actor]);
    await db.exec("set role authenticated");
    await assert.rejects(db.exec("select * from whatsapp_pilot_state"));
    await assert.rejects(db.exec("update whatsapp_pilot_state set revision=2"));
    await db.exec("reset role");
    const changed = await db.query(
      "update whatsapp_pilot_state set revision=revision+1 where tenant_id=$1 and revision=1 returning revision",
      [tenant],
    );
    assert.equal(changed.rows.length, 1);
    assert.equal(
      (
        await db.query(
          "update whatsapp_pilot_state set revision=4 where revision=1 returning revision",
        )
      ).rows.length,
      0,
    );
  } finally {
    await db.close();
  }
});

test("a failed API probe blocks QA even if all local policy tests passed", () => {
  const qa = { action: "task", brand: "mealdeck", item: "qa", value: "Done" };
  const probe = { action: "probe", brand: "mealdeck", item: "all", value: "run:0" };
  const passed = update(empty(), "owner", {
    action: "test",
    brand: "all",
    item: "all",
    value: "run:11111",
  }).state;
  const first = update(passed, "owner", qa).state;
  const next = update(first, "admin", probe).state;
  assert.equal(next.values["mealdeck.task.qa"], "Blocked");
  assert.equal(next.failures[0].brand, "mealdeck");
  assert.equal(next.results["epos.service"].pass, true);
  assert.throws(() => update(next, "owner", qa));
  assert.throws(() => update(next, "owner", { ...probe, value: "run:11" }));
  const restored = update(next, "admin", { ...probe, value: "run:1" }).state;
  assert.equal(restored.values["mealdeck.task.qa"], "Blocked");
  assert.equal(update(restored, "admin", qa).state.values["mealdeck.task.qa"], "Done");
  assert.equal(restored.failures.length, 1);
});

test("unverified MoneyBridge origins have no browser bridge access", async () => {
  for (const origin of [
    "https://moneybridge.co.uk",
    "https://www.moneybridge.co.uk",
    "https://www.fastremit.co.uk",
    "https://fastremit.co.uk.invalid",
    "http://fastremit.co.uk",
    "https://fastremit.co.uk:8443",
  ]) {
    const res = await rehearsalResponse(new Request(url + "fastremit", { headers: { origin } }));
    assert.equal(res.status, 404);
    assert.equal(res.headers.get("Access-Control-Allow-Origin"), null);
  }
});

test("FastRemit is confined to the support probe", async () => {
  const origin = "https://fastremit.co.uk";
  assert.equal(brands.find((b) => b.id === "fastremit")?.url, origin);
  for (const id of ["mealdeck", "epos", "motoresq", "unipathways", "fastremit"]) {
    const headers: Record<string, string> =
      id === "fastremit" ? { origin, authorization: "Bearer fixture" } : { origin };
    const res = await rehearsalResponse(new Request(url + id, { headers }));
    assert.equal(res.status, 404);
    assert.equal(res.headers.get("Access-Control-Allow-Origin"), null);
  }
});

test("tracked Lovable migration checks prerequisites and denies client access", async () => {
  const db = new PGlite();
  try {
    const sql = await readFile("drizzle/migrations/0035_whatsapp_rehearsal_storage.sql", "utf8");
    const run = () =>
      db.transaction(async (tx) => {
        for (const statement of sql.split("--> statement-breakpoint")) await tx.exec(statement);
      });
    await db.exec(
      "create role anon;create role authenticated;create role service_role;create table tenants(id uuid primary key);alter default privileges in schema public grant all on tables to service_role,anon,authenticated;",
    );
    await assert.rejects(run(), /Missing Connect authority/);
    await db.exec(
      "create function public.connect_authorised(uuid,text,text,text) returns boolean language sql as 'select false';",
    );
    await run();
    await assert.rejects(run(), /Existing WhatsApp storage/);
    for (const role of ["anon", "authenticated", "service_role"]) {
      for (const table of ["connect_service_journal", "whatsapp_pilot_state"]) {
        const access = await db.query(
          "select relrowsecurity as rls,has_table_privilege($1,oid,'select') as readable,has_table_privilege($1,oid,'insert') as writable,has_table_privilege($1,oid,'update') as editable,has_table_privilege($1,oid,'delete') as removable,has_function_privilege($1,'public.connect_service_append'::regproc::oid,'execute') as append from pg_class where oid=$2::regclass",
          [role, table],
        );
        const service = role === "service_role",
          pilot = service && table === "whatsapp_pilot_state";
        assert.deepEqual(access.rows, [
          {
            rls: true,
            readable: service,
            writable: pilot,
            editable: pilot,
            removable: false,
            append: service,
          },
        ]);
      }
    }
    await assert.rejects(
      db.exec(
        "select public.connect_service_append(gen_random_uuid(),'fastremit','test','test','test',repeat('a',64),gen_random_uuid(),0,gen_random_uuid(),repeat('b',64),'enquiry','{\"stage\":\"support\"}',10)",
      ),
      /Service denied/,
    );
    assert.equal(
      (await db.query("select count(*)::int as n from public.connect_service_journal")).rows[0].n,
      0,
    );
  } finally {
    await db.close();
  }
});
