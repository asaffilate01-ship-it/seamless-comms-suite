import test from "node:test";
import assert from "node:assert/strict";
import { sweep } from "../services/growth/directory-runner.mjs";
import { activeMailRoutes } from "../services/growth/directory-live.server.mjs";
const tenant = "test-tenant",
  brand = "test-brand",
  host = "directory.example",
  origin = "https://directory.example",
  mailbox = "marketing@brand.example";
const partner = {
  enabled: true,
  host,
  origin,
  apiToken: "a".repeat(32),
  eventKey: "b".repeat(32),
};
const config = { tenant, brand, pilot: true, partners: [partner] };
const env = {
  GROWTH_DIRECTORY_CONFIG: JSON.stringify([config]),
  GROWTH_WORKER_KEY: "c".repeat(32),
  GROWTH_DIRECTORY_ORIGINS: JSON.stringify([origin]),
  SUPABASE_URL: "https://db.example",
  SUPABASE_SERVICE_ROLE_KEY: "fixture",
};
test("No outbound calls for default mode, duplicate destinations, denied origins or disabled connectors", async () => {
  let calls = 0;
  const send = async () => {
    calls++;
    throw Error();
  };
  assert.equal((await sweep(env, send)).configured, 1);
  for (const overrides of [
    { GROWTH_DIRECTORY_ORIGINS: "[]" },
    { GROWTH_WORKER_KEY: "" },
    {
      GROWTH_DIRECTORY_CONFIG: JSON.stringify([
        { ...config, partners: [partner, partner] },
      ]),
    },
    { GROWTH_DIRECTORY_CONFIG: "[]" },
  ]) {
    await sweep({ ...env, ...overrides }, send, true);
  }
  await assert.rejects(
    sweep(
      { ...env, GROWTH_DIRECTORY_CONFIG: JSON.stringify([config, config]) },
      send,
      true,
    ),
  );
  assert.equal(calls, 0);
});
test("Approved synthetic job sends once through the protected route, then idles", async () => {
  const ops = [];
  let sent;
  const send = async (url, opts) => {
    const data = JSON.parse(opts.body);
    if (url === origin + "/v1/listings") {
      sent = data;
      return Response.json({
        tenant,
        host,
        chargeMinor: 0,
        visibility: "town_only",
        status: "review",
        idempotencyKey: data.idempotencyKey,
      });
    }
    assert.equal(
      url,
      "https://db.example/rest/v1/rpc/growth_directory_gateway",
    );
    ops.push(data._op);
    return Response.json(
      ops.length === 1
        ? {
            id: "fixture",
            version: 2,
            state: "sending",
            expires: new Date(Date.now() + 60000).toISOString(),
            mailbox,
            profile: {
              name: "Example",
              town: "London",
              domain: "brand.example",
              street: "omitted",
            },
          }
        : data._op === "claim"
          ? null
          : { state: data._op },
    );
  };
  const totals = await sweep(env, send, true);
  assert.equal(totals.dispatched, 1);
  assert.equal(sent.maxCostMinor, 0);
  assert.equal(sent.publicListing.street, undefined);
  assert.equal(sent.privateOwnerEmail, mailbox);
  assert.equal((await sweep(env, send, true)).idle, 1);
  assert.deepEqual(ops, ["claim", "review", "claim"]);
});
test("Tenant-safe temporary routing rejects shared aliases, expiry, stale grants and other inboxes", () => {
  const now = Date.now(),
    stamp = (d) => new Date(now + d).toISOString();
  const r = {
    tenant,
    brand,
    host,
    mailbox,
    sender: "alerts@directory.example",
    alias: "unique@inbound.example",
    startsAt: stamp(0),
    endsAt: stamp(86400000),
  };
  assert.deepEqual(activeMailRoutes([r], now), [r]);
  for (const dt of [-1, 86400000])
    assert.equal(activeMailRoutes([r], now + dt).length, 0);
  for (const change of [
    { endsAt: stamp(86400001) },
    { mailbox: "info@brand.example" },
    { startsAt: undefined },
    { sender: "" },
  ])
    assert.deepEqual(activeMailRoutes([{ ...r, ...change }], now), []);
  assert.deepEqual(
    activeMailRoutes(
      [r, { ...r, tenant: "different", alias: r.alias.toUpperCase() }],
      now,
    ),
    [],
  );
});
