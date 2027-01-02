export type Item = {
  id: string;
  kind: string;
  revision: number;
  data: Record<string, unknown>;
};
export const areas: Record<string, string> = {
  planning_scope: "Deal scope",
  tdd_finding: "Technical diligence",
  asset: "Carve-out assets",
  business_service: "Day One services",
  workforce: "Workforce",
  tsa: "Transition agreements",
  tsa_obligation: "Service obligations",
  control: "Audit controls",
  checkpoint: "Delivery checkpoints",
  risk: "Risks",
  runbook: "Cutover plans",
  decision: "Decisions",
  business_financials: "Management accounts",
  receivable: "Receivables",
  cost_item: "Cost assumptions",
};
export function value(v: unknown) {
  return typeof v === "string" ? v.trim() : "";
}
function date(v: unknown) {
  const s = value(v);
  return /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
    ? s
    : "";
}
export function review(rows: Item[], today: string, shared = new Set<string>()) {
  const keys = new Set(rows.map((r) => r.kind + "|" + r.id));
  const linked = (k: string, v: unknown) =>
    !!value(v) && keys.has(k + "|" + value(v));
  const totals = new Map<string, bigint>();
  const entries = rows
    .filter((r) => Object.hasOwn(areas, r.kind))
    .map((row) => {
      const { kind: k, data: d } = row;
      const reasons: string[] = [];
      const owner = value(d.owner);
      const evidence = value(
        k === "planning_scope" ? d.requirements_ref : d.evidence_ref,
      );
      const status = value(
        d.finding_status ||
          d.consent_status ||
          d.decision_status ||
          d.status ||
          d.disposition ||
          d.basis,
      );
      let priority = 2;
      function flag(reason: string, block = false) {
        priority = Math.min(priority, block ? 0 : 1);
        reasons.push(reason);
      }
      if (!owner) flag("Assign an owner");
      if (!evidence) flag("Attach an evidence reference");
      if (k === "planning_scope") {
        if (!date(d.day_one_date)) flag("Set the Day One date", true);
        if (!linked("company", d.target_company_id))
          flag("Identify the target company", true);
        for (const [field, topic] of [
          ["inventory_complete", "asset inventory"],
          ["workforce_complete", "workforce scope"],
          ["costs_complete", "cost baseline"],
        ])
          if (d[field] !== true) flag("Confirm " + topic);
      }
      if (k === "asset" && status !== "retire") {
        if (!status || status === "unassessed")
          flag("Decide how to treat this asset", !!d.day_one_required);
        if (!linked("company", d.target_company_id))
          flag("Link the receiving company", !!d.day_one_required);
        if (
          d.transferability !== "confirmed" &&
          (d.target_company_id !== d.company_id ||
            ["shared", "migrate", "consolidate", "separate"].includes(status))
        )
          flag("Resolve transfer rights", !!d.day_one_required);
      }
      if (
        k === "business_service" &&
        d.day_one_required &&
        !value(d.acceptance_criteria)
      )
        flag("Define the Day One acceptance test", true);
      if (
        k === "workforce" &&
        (!linked("company", d.target_company_id) ||
          !value(d.transition_approach))
      )
        flag("Document the workforce transition and destination");
      if (k === "tsa_obligation") {
        if (shared.has(value(d.tsa_id))) flag("Confirm allocation of shared agreement",true);
        else if (!linked("tsa", d.tsa_id))
          flag("Link the transition agreement", true);
        if (
          !linked("company", d.provider_company_id) ||
          !linked("company", d.recipient_company_id) ||
          d.provider_company_id === d.recipient_company_id
        )
          flag("Check both parties", true);
        if (status !== "confirmed") flag("Obtain service consent", true);
        if (!value(d.exit_roadmap)) flag("Define an exit plan");
      }
      if (k === "tsa" && status !== "exited") {
        const exit = date(d.exit_date);
        if (!exit) flag("Verify the exit date", true);
        else if (exit < today) flag("Exit date passed", true);
        else if (Date.parse(exit) - Date.parse(today) <= 30 * 86400000)
          flag("Exit within 30 days");
        const amount = String(d.monthly_cost ?? "").trim(),
          c = value(d.currency);
        if (!/^\d{1,16}(\.\d{1,2})?$/.test(amount) || !/^[A-Z]{3}$/.test(c))
          flag("Check monthly charge and currency");
        else {
          const [units, part = ""] = amount.split(".");
          totals.set(
            c,
            (totals.get(c) ?? 0n) +
              BigInt(units) * 100n +
              BigInt(part.padEnd(2, "0")),
          );
        }
      }
      if (["tdd_finding", "risk"].includes(k) && status !== "closed")
        flag(
          "Resolve the " +
            (value(d.severity) || "unrated") +
            " " +
            (k === "risk" ? "risk" : "finding"),
          ["high", "critical"].includes(value(d.severity)),
        );
      if (k === "control" && status !== "passed")
        flag(
          status === "failed" ? "Retest failed control" : "Test this control",
          status === "failed",
        );
      if (
        k === "checkpoint" &&
        status !== "passed" &&
        !(status === "not_applicable" && value(d.exception_reason))
      )
        flag("Resolve checkpoint or justify exception", d.blocking === true);
      if (k === "runbook" && (!value(d.rollback) || status !== "approved"))
        flag("Check rollback and approval");
      if (k === "decision" && status === "proposed") flag("Obtain a decision");
      if (k === "cost_item" && status !== "confirmed")
        flag("Validate cost assumptions");
      if (
        k === "business_financials" &&
        (!date(d.period_start) ||
          !date(d.period_end) ||
          date(d.period_start) > date(d.period_end))
      )
        flag("Check the reporting period");
      if (k === "receivable") {
        if (d.disputed || d.collection_hold)
          flag("Review dispute or collection hold");
        if (!date(d.due_date)) flag("Verify due date");
        else if (date(d.due_date) < today && Number(d.outstanding) > 0)
          flag("Review overdue balance");
      }
      const name =
        value(d.name || d.title || d.invoice_ref || d.period_start) || row.id;
      const deadline = date(
        d.day_one_date ||
          d.exit_date ||
          d.due_date ||
          d.period_end ||
          d.decision_date,
      );
      return {
        row,
        owner,
        evidence,
        status,
        priority,
        reasons,
        name,
        deadline,
      };
    })
    .sort(
      (a, b) =>
        a.priority - b.priority ||
        (a.deadline || "9999").localeCompare(b.deadline || "9999") ||
        a.name.localeCompare(b.name),
    );
  const charges = [...totals]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([c, n]) =>
        c +
        " " +
        (n / 100n).toLocaleString("en-GB") +
        "." +
        String(n % 100n).padStart(2, "0"),
    );
  return { entries, charges };
}

function ids(input: unknown) {
  return new Set(Array.isArray(input) ? input.map(value).filter(Boolean) : []);
}
// A planning perimeter narrows a project review. It never grants access to records.
export function dealView(rows: Item[], scopeId: string, today: string) {
  const scope = rows.find(
    (r) => r.kind === "planning_scope" && r.id === scopeId,
  );
  const warnings: string[] = [];
  const all = review(rows, today);
  if (!scopeId) return { ...all, warnings, dayOne: "", outside: 0 };
  if (!scope)
    return {
      ...review([], today),
      warnings: ["The selected scope is unavailable. Choose a current scope."],
      dayOne: "",
      outside: all.entries.length,
    };
  const d = scope.data;
  const companies = ids(d.company_ids);
  const core = rows.filter((r) => r.kind === "company" && companies.has(r.id));
  if (!companies.size || core.length !== companies.size)
    warnings.push("Check missing company links before relying on this review.");
  const members = new Set(core.map((r) => r.id));
  const keep = new Set<Item>([scope, ...core]);
  const kinds = ["asset", "business_service", "workforce", "cost_item"];
  const partial = kinds.some((k) => Object.hasOwn(d, k + "_ids"));
  for (const kind of kinds) {
    const field = kind + "_ids",
      selected = ids(d[field]);
    const subset = rows.filter(
      (r) =>
        r.kind === kind &&
        members.has(value(r.data.company_id)) &&
        (!Object.hasOwn(d, field) || selected.has(r.id)),
    );
    if (selected.size !== subset.length)
      warnings.push(
        "Review missing or reassigned records in " + areas[kind] + ".",
      );
    for (const r of subset) keep.add(r);
  }
  const selected = (kind: string) =>
    new Set([...keep].filter((r) => r.kind === kind).map((r) => r.id));
  const assets = selected("asset"),
    teams = selected("workforce");
  let excludedCosts = 0;
  for (const r of keep) {
    if (r.kind !== "cost_item") continue;
    const asset = value(r.data.asset_id),
      team = value(r.data.workforce_id);
    if (
      (asset && !assets.has(asset)) ||
      (team && !teams.has(team)) ||
      (partial && !asset && !team && !Object.hasOwn(d, "cost_item_ids"))
    ) {
      keep.delete(r);
      excludedCosts++;
    }
  }
  if (excludedCosts)
    warnings.push(excludedCosts + " costs need allocation before inclusion.");
  const included = new Set<string>(),
    other = new Set<string>();
  let uncertain = 0;
  for (const r of rows) {
    const inCompany = members.has(value(r.data.company_id));
    if (r.kind === "tsa_obligation") {
      const tsa = value(r.data.tsa_id),
        links = [...ids(r.data.asset_ids)];
      if (
        !inCompany ||
        (partial && !links.length) ||
        links.some((id) => !assets.has(id))
      ) {
        if (tsa) other.add(tsa);
        if (inCompany && (!links.length || links.some((id) => assets.has(id))))
          uncertain++;
        continue;
      }
      keep.add(r);
      if (tsa) included.add(tsa);
    } else if (inCompany && ["tdd_finding", "decision"].includes(r.kind))
      keep.add(r);
    else if (
      inCompany &&
      !partial &&
      ["business_financials", "receivable"].includes(r.kind)
    )
      keep.add(r);
  }
  if (uncertain)
    warnings.push(
      uncertain + " service obligations have mixed or unclear asset links.",
    );
  for (const r of rows)
    if (r.kind === "tsa" && included.has(r.id)) {
      if (other.has(r.id))
        warnings.push(
          "Shared agreement excluded from monthly charges. Confirm the split with finance.",
        );
      else keep.add(r);
    }
  if (partial)
    warnings.push(
      "Partial scope excludes company-wide accounts and receivables. Diligence findings and decisions cover participating companies.",
    );
  const dependencies = rows.filter(
    (r) =>
      r.kind === "asset_dependency" &&
      assets.has(value(r.data.source)) !== assets.has(value(r.data.target)),
  );
  if (dependencies.length)
    warnings.push(
      dependencies.length +
        " dependencies cross the deal boundary. Confirm continuity arrangements.",
    );
  const scoped = review([...keep], today, other);
  return {
    ...scoped,
    warnings,
    dayOne: date(d.day_one_date),
    outside: all.entries.length - scoped.entries.length,
  };
}
export function actionQueue(entries: ReturnType<typeof review>["entries"]) {
  const owners = new Map<
    string,
    { owner: string; blockers: number; followUp: number; first: string }
  >();
  for (const e of entries) {
    if (e.priority === 2) continue;
    const key = e.owner;
    const item = owners.get(key) ?? {
      owner: key,
      blockers: 0,
      followUp: 0,
      first: "",
    };
    if (e.priority === 0) item.blockers++;
    else item.followUp++;
    if (e.deadline && (!item.first || item.first > e.deadline))
      item.first = e.deadline;
    owners.set(key, item);
  }
  return [...owners.values()].sort(
    (a, b) =>
      b.blockers - a.blockers ||
      b.followUp - a.followUp ||
      a.owner.localeCompare(b.owner),
  );
}
