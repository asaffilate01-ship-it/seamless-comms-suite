export function costs(rows, rates) {
  const latest = new Map();
  for (const r of rates)
    if ((latest.get(r.operation_id)?.revision ?? 0) < r.revision) latest.set(r.operation_id, r);
  const items = rows
    .filter((r) => r.start && r.end)
    .map((r) => {
      const rate = latest.get(r.op.id);
      const hours = (Date.parse(r.end.recorded_at) - Date.parse(r.start.recorded_at)) / 3600000;
      return {
        ...r,
        rate,
        hours,
        labour: rate ? Math.round(rate.labour_pence * hours) : null,
        billed: rate ? Math.round(rate.client_pence * hours) : null,
      };
    });
  return {
    items,
    missing: items.filter((i) => !i.rate).length,
    labour: items.reduce((s, i) => s + (i.labour ?? 0), 0),
    billed: items.reduce((s, i) => s + (i.billed ?? 0), 0),
  };
}
export function filterJobs(jobs, user, filter, search, now) {
  return jobs
    .filter(
      (j) =>
        (filter === "All" ||
          (filter === "Mine" && j.assignee === user) ||
          (filter === "Overdue" && j.stage !== "Done" && Date.parse(j.due) < now) ||
          filter === j.stage) &&
        [j.title, j.category, j.priority, j.id, j.assignee]
          .join(" ")
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(a.stage === "Done") - Number(b.stage === "Done") ||
        Date.parse(a.due) - Date.parse(b.due),
    );
}
export function siteBrief(data, site) {
  const ids = new Set(
    data.ops.filter((o) => o.parent_id === site && o.kind === "engagement").map((o) => o.id),
  );
  const jobs = data.jobs.filter((j) => j.site === site && j.stage !== "Done");
  const issues = data.ops.filter(
    (o) =>
      o.kind === "incident" &&
      (ids.has(o.parent_id) || o.parent_id === site) &&
      ["open", "review"].includes(o.status),
  );
  const reviews = data.receipts.filter(
    (r) => ids.has(r.operation_id) && r.result === "review" && !r.decision,
  );
  const references = [
    ...jobs.map((j) => "Job " + j.id),
    ...issues.map((o) => "Incident " + o.id),
    ...reviews.map((r) => "Receipt " + r.request_id),
  ];
  return {
    summary: `At ${data.time.toISOString()} the visible site records show ${jobs.length} unfinished jobs, ${issues.length} unresolved incidents and ${reviews.length} patrol reviews. Confirm any offline records with the outgoing officer.`,
    outstanding:
      references.slice(0, 80).join("\n") +
      (references.length > 80 ? "\nAdditional records in the register." : ""),
  };
}
