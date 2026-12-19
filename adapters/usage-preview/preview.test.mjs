import { test } from "node:test";
import assert from "node:assert/strict";
import { previewUsage } from "./preview.mjs";
const scope = { tenant_id: "11111111-1111-4111-8111-111111111111", product_key: "pilot" };
const meter = { metric_key: "voice.minutes", unit: "minute", service_key: "voice" };
const start = "2026-12-01T00:00:00Z",
  end = "2027-01-01T00:00:00Z";
const rate = { ...meter, included: 1, unit_minor: 3, limit: "1.49" };
const subscription = {
  ...scope,
  status: "active",
  plan_key: "fixture",
  currency: "GBP",
  interval: "monthly",
  base_minor: 100,
  start,
  end,
  meters: [rate],
};
const row = {
  ...scope,
  ...meter,
  quantity: "1.5",
  occurred_at: start,
  idempotency_key: "usage-001",
};
const quote = (events, overrides = {}) =>
  previewUsage({ subscription: { ...subscription, ...overrides }, events });
test("deduplicate before charging and round once per line", () => {
  const q = quote([
    row,
    { ...row, quantity: 1.5 },
    { ...row, occurred_at: end, idempotency_key: "usage-002" },
  ]);
  assert.equal(q.total_minor, "102");
  assert.equal(q.duplicates, 1);
  assert.equal(q.outside, 1);
  assert.equal(q.lines[0].limit_exceeded, true);
  assert.equal(
    quote([
      { ...row, quantity: "0.750000" },
      { ...row, quantity: 0.75, idempotency_key: "usage-003" },
    ]).total_minor,
    "102",
  );
});
test("never mix scopes, replay variants, currencies, units or unknown rates", () => {
  for (const patch of [
    { product_key: "x" },
    { tenant_id: "22222222-2222-4222-8222-222222222222" },
    { unit: "second" },
    { service_key: null },
    { quantity: "-1" },
    { quantity: "0.0000001" },
  ])
    assert.throws(() => quote([{ ...row, ...patch }]));
  assert.throws(() => quote([row, { ...row, quantity: 8 }]));
  assert.throws(() => quote([row], { currency: "gbp" }));
  assert.throws(() => quote([], { meters: [rate, rate] }));
});
test("trial keeps consumption visible with zero price and requires a bounded period", () => {
  const q = quote([row], { status: "trialing", trial_end: end });
  assert.equal(q.total_minor, "0");
  assert.equal(q.lines[0].consumed, "1.500000");
  for (const patch of [
    { status: "trialing" },
    { status: "paused" },
    { status: "past_due" },
    { start: end },
    { trial_end: end },
  ])
    assert.throws(() => quote([], patch));
});
test("large annual usage stays exact above the safe integer range", () => {
  assert.equal(
    quote([{ ...row, quantity: "99999999999999.999999" }], {
      interval: "annual",
      meters: [{ ...rate, unit_minor: 1000000, included: 0 }],
    }).total_minor,
    "100000000000000000099",
  );
});
