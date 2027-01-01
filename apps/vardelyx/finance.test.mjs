import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { exportCsv, reviewStage } from "./finance.js";
const s = {
  id: randomUUID(),
  operation_id: randomUUID(),
  tenant_id: randomUUID(),
  site: randomUUID(),
  officer: randomUUID(),
  clock_in: "2027-01-01T23:10Z",
  clock_out: "2027-01-02T00:10Z",
  net_seconds: 3000,
  break_minutes: 10,
  labour_total: 1271,
  client_total: 2000,
  decision: "approved",
  reason: "=untrusted",
};
const batch = { tenant_id: s.tenant_id, id: randomUUID(), sheets: [s.id], stream: "billing" };
test("Purpose-specific CSV, penny precision and stable sheet keys", () => {
  const bill = exportCsv(batch, [s]),
    pay = exportCsv({ ...batch, stream: "payroll" }, [s]);
  for (const file of [pay, bill]) {
    assert(file.includes(s.id));
    assert(!file.includes("untrusted"));
    assert(file.includes("2027-01-02T00:10:00.000Z"));
  }
  assert(
    bill.includes(s.site) &&
      !bill.includes(s.officer) &&
      bill.endsWith("20.00\r\n") &&
      !bill.includes("12.71"),
  );
  assert(
    pay.includes(s.officer) &&
      !pay.includes(s.site) &&
      pay.endsWith("12.71\r\n") &&
      !pay.includes("20.00"),
  );
});
test("Missing, duplicated, wrong-tenant, unapproved or malformed rows fail closed", () => {
  for (const change of [
    { site: "=SUM()" },
    { tenant_id: randomUUID() },
    { decision: null },
    { decision: "returned" },
    { client_total: -1 },
  ])
    assert.throws(() => exportCsv(batch, [{ ...s, ...change }]));
  assert.throws(() => exportCsv(batch, []));
  assert.throws(() => exportCsv({ ...batch, sheets: [s.id, s.id] }, [s, s]));
});
test("Review distinguishes an incomplete roster, missing rate, pending and returned sheets", () => {
  const row = { op: { status: "completed" }, rate: {} };
  assert.equal(reviewStage({ ...row, op: { status: "active" } }), "Complete roster");
  assert.equal(reviewStage({ ...row, rate: null }), "Needs rates");
  assert.equal(reviewStage(row, null), "Ready to submit");
  assert.equal(reviewStage(row, { decision: null }), "In review");
  assert.equal(reviewStage(row, { decision: "returned" }), "Returned");
});
