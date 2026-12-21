import assert from "node:assert/strict";
import test from "node:test";
import { publicSides } from "../../src/modules/screens/menu.ts";
const now = Date.now();
const item = {
  sku: "loadd-sides-fries",
  name: "Fries",
  pricePence: 200,
  options: {},
  replacementPricePence: null,
};
const feed = {
  available: true,
  checkedAt: new Date(now).toISOString(),
  items: [item],
};
test("Luton board uses only current fixed prices and discards extra fields", () => {
  assert.deepEqual(publicSides(feed, now), {
    at: now,
    lines: [{ name: "Fries", pence: 200 }],
  });
  for (const diff of [
    { sku: "other-sides-fries" },
    { available: false },
    { pricePence: -1 },
    { pricePence: 0.1 },
    { options: { sizes: [] } },
    { promotion: {} },
    { replacementPricePence: 150 },
  ]) {
    assert.equal(
      publicSides({ ...feed, items: [{ ...item, ...diff }] }, now),
      null,
    );
  }
});
test("stale, malformed, unavailable and future menus have no prices", () => {
  for (const data of [
    null,
    {},
    { ...feed, available: false },
    { ...feed, checkedAt: "?" },
  ])
    assert.equal(publicSides(data, now), null);
  for (const time of [now + 60000, now - 5001])
    assert.equal(publicSides(feed, time), null);
});
