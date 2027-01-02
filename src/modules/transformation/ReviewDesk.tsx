import { useMemo, useState } from "react";
import {
  areas,
  dealView,
  actionQueue,
  value,
  type Item,
} from "./transaction-review";
const label = (s: string) => s.replaceAll("_", " ");
const levels = ["Blockers", "Follow-up", "No flags"];
export function ReviewDesk({
  rows,
  open,
  edit,
  write,
  finance,
  costs,
}: {
  rows: Item[];
  open: (kind: string) => void;
  edit: (row: Item) => void;
  write: boolean;
  finance: boolean;
  costs: boolean;
}) {
  const [kind, setKind] = useState("");
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState(-1);
  const [limit, setLimit] = useState(25);
  const today = new Date().toISOString().slice(0, 10);
  const [scope, setScope] = useState("");
  const [owner, setOwner] = useState<string | null>(null);
  const scopes = rows.filter((r) => r.kind === "planning_scope");
  const { entries, charges, warnings, dayOne, outside } = useMemo(
    () => dealView(rows, scope, today),
    [rows, scope, today],
  );
  const queue = useMemo(() => actionQueue(entries), [entries]);
  function reset() {
    setOwner(null);
    setKind("");
    setQuery("");
    setLevel(-1);
    setLimit(25);
  }
  const permitted = (key: string) =>
    key === "cost_item"
      ? costs
      : ["business_financials", "receivable"].includes(key)
        ? finance
        : write;
  const matches = entries.filter(
    (e) =>
      (owner === null || (e.priority !== 2 && e.owner === owner)) &&
      (!kind || e.row.kind === kind) &&
      (level === -1 || level === e.priority) &&
      [
        e.name,
        e.owner,
        e.row.id,
        e.evidence,
        e.status,
        areas[e.row.kind],
        ...e.reasons,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const missing = [
    "planning_scope",
    "asset",
    "tdd_finding",
    "control",
    "business_financials",
    "tsa",
  ]
    .filter((k) => !scope || !["control", "business_financials"].includes(k))
    .filter((k) => !entries.some((e) => e.row.kind === k));
  return (
    <section className="oqt-card oq-review">
      <div className="oq-review-head">
        <div>
          <h2>M&A, carve-outs and audit</h2>
          <p>Project review · {today} UTC</p>
        </div>
        <div>
          {typeof window !== "undefined" &&
            window.location.pathname.startsWith("/app/") && (
              <>
                <a href="/app/finance-connectors">Accounts connections</a>
                <a href="/app/practice">Client requests</a>
              </>
            )}
        </div>
      </div>
      <div className="oq-perimeter">
        <label>
          Transaction scope
          <select
            value={scope}
            onChange={(e) => {
              setScope(e.target.value);
              reset();
            }}
          >
            <option value="">Whole project</option>
            {scopes.map((r) => (
              <option value={r.id} key={r.id}>
                {value(r.data.name) || r.id}
              </option>
            ))}
          </select>
        </label>
        {scope ? (
          <p role="status">
            {dayOne ? "Day One · " + dayOne : "Day One date needed"}
            <br />
            {outside} records outside this view. Review project-wide controls
            separately.
          </p>
        ) : (
          <button
            className="oqt-secondary"
            disabled={!write}
            onClick={() => open("planning_scope")}
          >
            New transaction scope
          </button>
        )}
      </div>
      {warnings.length > 0 && (
        <div className="oq-exceptions" role="status">
          <strong>Scope checks</strong>
          <ul>
            {warnings.map((warning, i) => (
              <li key={i}>{warning}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="oq-counts">
        {["All records", ...levels].map((name, i) => (
          <button
            key={name}
            aria-pressed={level === i - 1}
            onClick={() => {
              setOwner(null);
              setLevel(i - 1);
              setLimit(25);
            }}
          >
            <span>{name}</span>
            <strong>
              {i === 0
                ? entries.length
                : entries.filter((e) => e.priority === i - 1).length}
            </strong>
          </button>
        ))}
      </div>
      {charges.length > 0 && (
        <p className="oq-charges">
          <strong>Monthly transition charges</strong> · {charges.join(" / ")}
          <br />
          Open agreements with valid charges, grouped by currency{" "}
          {scope ? "within the selected scope" : "across the project"}.
        </p>
      )}
      <p className="oqt-muted">
        These checks flag records for review. Confirm evidence independently
        before signing off a deal or audit.
      </p>
      {queue.length > 0 && (
        <details className="oq-actions">
          <summary>Outstanding actions by owner ({queue.length})</summary>
          {queue.map((item) => (
            <button
              key={item.owner}
              aria-pressed={owner === item.owner}
              onClick={() => {
                reset();
                setOwner(owner === item.owner ? null : item.owner);
              }}
            >
              <strong>{item.owner || "Unassigned"}</strong>
              <span>
                {item.blockers} blockers · {item.followUp} follow-up
              </span>
              <span>
                {item.first ? "First date · " + item.first : "No date"}
              </span>
            </button>
          ))}
        </details>
      )}
      {owner !== null && (
        <p role="status">
          Showing outstanding records for {owner || "Unassigned"}
        </p>
      )}
      {missing.length > 0 && (
        <details>
          <summary>Registers without records ({missing.length})</summary>
          <p>Check which areas apply to this project.</p>
          {missing.map((k) => (
            <button
              key={k}
              className="oqt-secondary"
              disabled={!permitted(k)}
              onClick={() => open(k)}
            >
              Add {areas[k].toLowerCase()}
            </button>
          ))}
        </details>
      )}
      <div className="oq-filters">
        <label>
          Register
          <select
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setLimit(25);
            }}
          >
            <option value="">All registers</option>
            {Object.entries(areas).map(([key, title]) => (
              <option key={key} value={key}>
                {title} ({entries.filter((e) => e.row.kind === key).length})
              </option>
            ))}
          </select>
        </label>
        <label>
          Search records
          <input
            type="search"
            placeholder="Owner, reference or issue"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(25);
            }}
          />
        </label>
        <button disabled={!kind || !permitted(kind)} onClick={() => open(kind)}>
          Add record
        </button>
      </div>
      <div className="oq-results">
        <span role="status">{matches.length} matching records</span>
        <button
          className="oqt-secondary"
          onClick={() => {
            setOwner(null);
            setLevel(-1);
            setKind("");
            setQuery("");
            setLimit(25);
          }}
        >
          Clear filters
        </button>
      </div>
      {!matches.length && (
        <p>
          {entries.length
            ? "No matching records. Clear filters to review this scope."
            : "Select a register to begin. Empty registers have not been assessed."}
        </p>
      )}
      {matches
        .slice(0, limit)
        .map(
          ({
            row,
            owner,
            name,
            evidence,
            status,
            deadline,
            reasons,
            priority,
          }) => {
            const d = row.data;
            return (
              <article key={row.kind + ":" + row.id}>
                <div>
                  <small>
                    {areas[row.kind]}{" "}
                    {d.day_one_required === true ? " · Day One" : ""}
                  </small>
                  <h3>{name}</h3>
                  <p>
                    {owner || "Owner needed"}
                    {status ? " · " + label(status) : ""}
                    {deadline ? " · " + deadline : ""}
                  </p>
                  {row.kind === "receivable" && (
                    <p>
                      {value(d.currency)} {String(d.outstanding ?? "")}{" "}
                      {d.disputed ? " · Disputed" : ""}{" "}
                      {d.collection_hold ? " · On hold" : ""}
                    </p>
                  )}
                  {row.kind === "tdd_finding" && (
                    <p>
                      {value(d.severity)} · {value(d.recommendation)}
                    </p>
                  )}
                  {row.kind === "tsa" && (
                    <p>
                      {value(d.supplier)} · {value(d.currency)}{" "}
                      {String(d.monthly_cost ?? "")} per month
                    </p>
                  )}
                  {row.kind === "tsa_obligation" && (
                    <p>
                      {value(d.service_scope)} · {value(d.exit_roadmap)}
                    </p>
                  )}
                  <p className="oqt-muted">{evidence || "Evidence needed"}</p>
                </div>
                <div>
                  <b data-level={priority}>{levels[priority]}</b>
                  {!!reasons.length && (
                    <ul>
                      {reasons.map((issue) => (
                        <li key={issue}>{issue}</li>
                      ))}
                    </ul>
                  )}
                </div>
                {permitted(row.kind) && (
                  <button
                    className="oqt-secondary"
                    aria-label={"Edit " + name}
                    onClick={() => edit(row)}
                  >
                    Edit
                  </button>
                )}
              </article>
            );
          },
        )}
      {matches.length > limit && (
        <button onClick={() => setLimit(limit + 25)}>Show more records</button>
      )}
    </section>
  );
}
