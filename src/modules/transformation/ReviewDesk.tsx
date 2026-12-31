import { useState } from "react";
const areas = [
  ["tdd_finding", "Technical diligence", "finding_status"],
  ["tsa_obligation", "Transition services", "consent_status"],
  ["business_financials", "Management accounts", "period_end"],
  ["receivable", "Receivables", "due_date"],
  ["cost_item", "Cost assumptions", "basis"],
  ["control", "Audit controls", "status"],
  ["decision", "Decisions", "decision_status"],
] as const;
type Item = { id: string; kind: string; data: Record<string, unknown> };
export function ReviewDesk({
  rows,
  open,
  write,
  finance,
  costs,
}: {
  rows: Item[];
  open: (kind: string) => void;
  write: boolean;
  finance: boolean;
  costs: boolean;
}) {
  const [index, select] = useState(0),
    [gaps, filter] = useState(false);
  const [kind, title, status] = areas[index];
  const items = rows.filter((r) => r.kind === kind);
  const incomplete = (r: Item) =>
    !String(r.data.owner ?? "").trim() || !String(r.data.evidence_ref ?? "").trim();
  const visible = gaps ? items.filter(incomplete) : items;
  const permitted =
    kind === "cost_item"
      ? costs
      : ["business_financials", "receivable"].includes(kind)
        ? finance
        : write;
  return (
    <section className="oqt-card">
      <h2>M&A, audit and accounts</h2>
      <p className="oqt-muted">
        Project records for review. Evidence references still require independent verification.
      </p>
      <div className="oqt-inline">
        {areas.map(([key, label], i) => (
          <button key={key} aria-pressed={index === i} onClick={() => select(i)}>
            {label} ({rows.filter((r) => r.kind === key).length})
          </button>
        ))}
      </div>
      <h3>{title}</h3>
      <div className="oqt-inline">
        <label>
          <input type="checkbox" checked={gaps} onChange={(e) => filter(e.target.checked)} />{" "}
          Missing owner or evidence ({items.filter(incomplete).length})
        </label>
        <button disabled={!permitted} onClick={() => open(kind)}>
          Add record
        </button>
        {typeof window !== "undefined" && window.location.pathname.startsWith("/app/") && (
          <>
            <a href="/app/finance-connectors">Accounts connections</a>
            <a href="/app/practice">Client requests</a>
          </>
        )}
      </div>
      {!visible.length && (
        <p role="status">
          {items.length ? "No missing references in this list." : "No records for this project."}
        </p>
      )}
      {visible.map(({ data: d, id }) => (
        <article className="my-3 break-words rounded-xl border p-4" key={id}>
          <strong>{String(d.name || d.title || d.invoice_ref || d.period_start || id)}</strong>
          <p>
            {String(d[status] || "Pending")} · {String(d.owner || "Owner needed")}
          </p>
          {kind === "receivable" && (
            <p>
              {String(d.currency)} {String(d.outstanding)} {d.disputed ? "· Disputed" : ""}{" "}
              {d.collection_hold ? "· On hold" : ""}
            </p>
          )}
          {kind === "tdd_finding" && (
            <p>
              {String(d.severity)} · {String(d.recommendation ?? "")}
            </p>
          )}
          <p className="oqt-muted">{String(d.evidence_ref || "Evidence needed")}</p>
        </article>
      ))}
    </section>
  );
}
