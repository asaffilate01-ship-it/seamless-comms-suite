import { test } from "node:test";
import assert from "node:assert/strict";
import {
  institutions,
  educationCounts,
  educationSummary,
} from "../../native/workspace/education.ts";
import { targets } from "../../src/modules/education/receivers.server.ts";

test("education directory covers every receiver and strips unrelated data", () => {
  assert.deepEqual(institutions.map((s) => s.toLowerCase()).sort(), Object.keys(targets).sort());
  const counts = educationCounts({
    service: "Omniqora Education v1",
    storage: 10,
    receivers: 8,
    extra: "unused",
  });
  assert.deepEqual(counts, { storage: 10, receivers: 8 });
  assert.match(educationSummary(counts), /8\/10 receivers responding/);
  assert.match(educationSummary(counts, true), /8\/10 Empfangsstellen/);
});
test("clients reject unrelated, impossible or malformed health counts", () => {
  const service = "Omniqora Education v1";
  for (const value of [
    null,
    [],
    { storage: 10, receivers: 10 },
    { service: "other", storage: 10, receivers: 10 },
    ...[
      [11, 10],
      [1, 2],
      [3, -1],
      [2, 1.5],
      ["10", 1],
      [NaN, 0],
    ].map(([storage, receivers]) => ({ service, storage, receivers })),
  ])
    assert.throws(() => educationCounts(value));
});
