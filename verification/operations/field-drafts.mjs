import assert from "node:assert/strict";
import {
  readProgress,
  reviewProgress,
  saveProgress,
  canSaveProgress,
} from "../../src/modules/dispatch/next-step.ts";
const now = 10000000;
const job = {
  id: "12345678-1234-4123-9123-123456789000",
  assigned_agent_id: "12345678-1234-4123-9123-123456789001",
  status: "accepted",
  address: "private",
  stops: [{ stop_kind: "pickup", latitude: 42 }],
};
for (const [from, to] of [
  ["accepted", "en_route"],
  ["en_route", "arrived"],
  ["arrived", "in_progress"],
  ["collected", "en_route_dropoff"],
  ["en_route_dropoff", "arrived_dropoff"],
]) {
  const d = saveProgress({ ...job, status: from }, to, now);
  assert.equal(reviewProgress(d, { ...job, status: from }, now), "ready");
  assert.equal(reviewProgress(d, { ...job, status: to }, now), "confirmed");
}
for (const status of [
  "completed",
  "collected",
  "failed",
  "attest",
  "position",
  "accepted",
  "constructor",
  "__proto__",
])
  assert.equal(canSaveProgress(status), false);
const d = saveProgress(job, "en_route", now);
assert.deepEqual(Object.keys(d).sort(), [
  "driverId",
  "jobId",
  "savedAt",
  "status",
]);
assert.equal(saveProgress(job, "arrived", now), null);
assert.equal(
  saveProgress({ ...job, assigned_agent_id: null }, "en_route", now),
  null,
);
for (const other of [
  undefined,
  { ...job, id: job.assigned_agent_id },
  { ...job, assigned_agent_id: job.id },
  { ...job, status: "cancelled" },
])
  assert.equal(reviewProgress(d, other, now), "conflict");
assert.equal(reviewProgress(d, job, now + 7200000), "conflict");
assert.equal(reviewProgress(d, job, now - 1), "conflict");
assert.deepEqual(
  readProgress(
    JSON.stringify([
      { ...d, note: "secret" },
      d,
      { ...d, status: "completed" },
    ]),
    now,
  ),
  [d],
);
for (const raw of [
  "bad",
  null,
  "{}",
  JSON.stringify([{ ...d, status: "completed" }]),
  JSON.stringify([{ ...d, driverId: "" }]),
])
  assert.deepEqual(readProgress(raw, now), []);
console.log(
  "Field drafts passed transition, privacy, stale assignment, expiry and duplicate checks",
);
