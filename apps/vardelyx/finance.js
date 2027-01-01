// Deliberate allowlist. Never include notes, names, locations or the opposite side's figures.
export function exportCsv(batch, sheets) {
  if (
    !["payroll", "billing"].includes(batch.stream) ||
    !batch.sheets.length ||
    batch.sheets.length !== sheets.length ||
    new Set(batch.sheets).size !== sheets.length
  )
    throw Error("Incomplete batch");
  const payroll = batch.stream === "payroll";
  const uuid = (v) => {
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(v)) throw Error("Invalid reference");
    return v;
  };
  const number = (v) => {
    if (!Number.isSafeInteger(v) || v < 0) throw Error("Invalid amount");
    return v;
  };
  const header = [
    "batch_id",
    "timesheet_id",
    "shift_id",
    payroll ? "officer_id" : "site_id",
    "start_utc",
    "end_utc",
    "unpaid_minutes",
    "net_seconds",
    payroll ? "labour_gbp" : "client_gbp",
  ];
  const rows = batch.sheets.map((id) => {
    const s = sheets.find((x) => x.id === id);
    if (!s || s.tenant_id !== batch.tenant_id || s.decision !== "approved")
      throw Error("Recheck batch access");
    return [
      uuid(batch.id),
      uuid(id),
      uuid(s.operation_id),
      uuid(payroll ? s.officer : s.site),
      new Date(s.clock_in).toISOString(),
      new Date(s.clock_out).toISOString(),
      number(s.break_minutes),
      number(s.net_seconds),
      (number(payroll ? s.labour_total : s.client_total) / 100).toFixed(2),
    ];
  });
  return [header, ...rows].map((row) => row.join(",") + "\r\n").join("");
}
export function reviewStage(row, sheet) {
  if (row.op.status !== "completed") return "Complete roster";
  if (!row.rate) return "Needs rates";
  if (!sheet) return "Ready to submit";
  return sheet.decision === "approved"
    ? "Approved"
    : sheet.decision === "returned"
      ? "Returned"
      : "In review";
}
