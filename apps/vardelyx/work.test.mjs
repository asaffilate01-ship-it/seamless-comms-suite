import test from "node:test";
import assert from "node:assert/strict";
import { costs, filterJobs, siteBrief } from "./work.js";
test("GBP projections use the latest revision and exclude open and unpriced attendance from money totals", () => {
  const row = {
    op: { id: "one" },
    start: { recorded_at: "2027-01-01T23:00:00Z" },
    end: { recorded_at: "2027-01-02T00:30:00Z" },
  };
  const rates = [2, 1].map((revision) => ({
    operation_id: "one",
    revision,
    labour_pence: revision * 750,
    client_pence: revision * 1150,
  }));
  const result = costs([row, { ...row, op: { id: "other" } }, { ...row, end: null }], rates);
  assert.equal(result.items.length, 2);
  assert.equal(result.missing, 1);
  assert.equal(result.labour, 2250);
  assert.equal(result.billed, 3450);
});
test("Only unfinished jobs are late. Search and site brief restrict work to selected records", () => {
  const jobs = [
    { id: "A", site: "A", stage: "Open", title: "Gate", due: "2026-09-10", assignee: "u" },
    { id: "B", site: "B", stage: "Done", due: "2026-01-01" },
    { id: "C", site: "B", stage: "Open", due: "2027-01-02" },
  ];
  assert.deepEqual(filterJobs(jobs, "u", "Overdue", "", Date.parse("2027-01-01")), [jobs[0]]);
  assert.equal(filterJobs(jobs, "u", "Mine", "gate", 0).length, 1);
  const brief = siteBrief(
    {
      jobs,
      time: new Date(),
      ops: [{ kind: "engagement", id: "1", parent_id: "A" }],
      receipts: [
        { operation_id: "1", request_id: "ABC", result: "review" },
        { operation_id: "2", request_id: "DEF", result: "review" },
      ],
    },
    "A",
  );
  assert.equal(brief.outstanding, "Job A\nReceipt ABC");
});
