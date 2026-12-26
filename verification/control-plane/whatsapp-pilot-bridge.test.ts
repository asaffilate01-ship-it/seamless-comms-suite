import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { rehearsalResponse } from "../../src/modules/connect/service/rehearsal.server";
import { update } from "../../src/modules/connect/service/hub/update";
import { brands, empty } from "../../src/modules/connect/service/hub/whatsapp";
const url = "https://omniqora.itechlounge.co.uk/api/integrations/connect/events?wa-test=";
for (const b of brands) {
  test(b.name + " service simulation, CORS and redaction", async () => {
    const origin = b.url ? new URL(b.url).origin : "https://moneybridge.co.uk";
    const res = await rehearsalResponse(new Request(url + b.id, { headers: { origin } }));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("Access-Control-Allow-Origin"), origin);
    const data = await res.json();
    assert.deepEqual(Object.keys(data).sort(), ["live", "mode", "phases", "product", "protocol"]);
    assert.equal(data.live, false);
    assert.equal(data.product, b.id);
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
  const input = { action: "test", brand: "all", item: "all", value: "run" };
  const { state } = update(empty(), "owner", input);
  assert.equal(Object.keys(state.results).length, 104);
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
