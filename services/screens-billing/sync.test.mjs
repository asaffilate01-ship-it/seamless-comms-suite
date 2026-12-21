import test from "node:test";
import assert from "node:assert/strict";
import { evaluate } from "./sync.mjs";
const row = { customer_ref: "c", subscription_ref: "s", price_ref: "p" };
const sub = {
  customer: "c",
  id: "s",
  livemode: false,
  status: "active",
  items: {
    data: [{ price: { id: "p" }, quantity: 1, current_period_end: 9999 }],
  },
};
test("renewal is short lived and respects cancellation", () => {
  assert.equal(
    evaluate(row, sub, false, 0).valid_until,
    "1970-01-01T01:00:00.000Z",
  );
  assert.equal(
    evaluate(row, { ...sub, cancel_at: 120 }, false, 0).valid_until,
    "1970-01-01T00:02:00.000Z",
  );
});
test("no grant on stale, disputed mapping, wrong price, quantity, mode or inactive status", () => {
  for (const change of [
    { status: "canceled" },
    { status: "past_due" },
    { pause_collection: {} },
    { items: { data: [] } },
    { items: { ...sub.items, has_more: true } },
    { items: { data: [{ ...sub.items.data[0], quantity: 2 }] } },
  ])
    assert.equal(evaluate(row, { ...sub, ...change }, false, 0).enabled, false);
  assert.equal(
    evaluate({ ...row, price_ref: "other" }, sub, false, 0).enabled,
    false,
  );
  assert.equal(evaluate(row, sub, false, 10000000).enabled, false);
  assert.throws(() => evaluate(row, sub, true));
  assert.throws(() => evaluate(row, { ...sub, customer: "wrong" }, false));
});
