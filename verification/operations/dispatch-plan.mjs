import assert from "node:assert/strict";
import {
  planAssignments,
  applyAssignments,
} from "../../src/modules/dispatch/operations.ts";
const scope = { tenant_id: "tenant", product_key: "pilot" };
const base = {
  ...scope,
  assigned_agent_id: null,
  assigned_vehicle_id: null,
  status: "unassigned",
  required_skills: ["trained"],
  required_vehicle_types: ["van"],
  capacity_demand: 1,
  stops: [{}],
  priority: "normal",
};
const driver = {
  ...scope,
  id: "d",
  name: "Driver",
  linked: true,
  capacity: 2,
  status: "available",
  skills: ["trained"],
};
const van = {
  ...scope,
  id: "v",
  vehicle_type: "van",
  capacity: 2,
  status: "available",
};
const jobs = [
  { ...base, id: "a", scheduled_at: "2027-01-04" },
  { ...base, id: "b", scheduled_at: "2027-01-03" },
  { ...base, id: "c", priority: "urgent" },
  { ...base, id: "e", stops: null },
  { ...base, id: "x", tenant_id: "other", priority: "urgent" },
];
const plan = (d = [driver], v = [van]) => planAssignments(scope, jobs, d, v);
for (const diff of [
  { status: "busy" },
  { capacity: 0 },
  { linked: false },
  { skills: [] },
  { tenant_id: "other" },
  { product_key: "wrong" },
])
  assert.equal(plan([{ ...driver, ...diff }]).picks.length, 0);
assert.equal(plan([driver, driver], [van, van]).picks.length, 1);
assert.equal(plan([driver, { ...driver, id: "z" }]).picks.length, 1);
const { picks, missingStops, unmatched } = plan(
  [driver, { ...driver, id: "z" }],
  [van, { ...van, id: "w" }],
);
assert.deepEqual(
  picks.map((p) => p.jobId),
  ["c", "b"],
);
assert.equal(missingStops, 1);
assert.equal(unmatched, 1);
assert.equal(jobs[0].id, "a");
let attempts = 0;
const assign = async () => {
  attempts++;
};
assert.equal(
  (
    await applyAssignments(
      picks,
      [{ ...picks[0], agentId: "changed" }, picks[1]],
      assign,
    )
  ).status,
  "changed",
);
assert.equal(attempts, 0);
assert.deepEqual(
  await applyAssignments(picks, picks, async () => {
    if (++attempts === 2) throw Error("lost");
  }),
  { status: "interrupted", confirmed: 1 },
);
assert.deepEqual(await applyAssignments(picks, picks, assign), {
  status: "complete",
  confirmed: 2,
});
console.log(
  "Dispatch allocation priority, scope, unique resources, stale review and partial recovery passed",
);
