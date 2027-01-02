import { ReviewDesk } from "./ReviewDesk";
import { BusinessPanel } from "./BusinessPanel";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { recordTemplates, choices, statuses } from "./record-templates";
import { PlanningPanel, type PlanSummary } from "./PlanningPanel";
import { AIHubPanel } from "./AIHubPanel";
import "./transformation.css";
import "./transaction-review.css";

type Data = Record<string, unknown>;
type Api = (command: string, projectId?: string, data?: Data) => Promise<unknown>;
type Row = { id: string; kind: string; revision: number; data: Data };
type Project = { id: string; name: string; currency: string; mode: string; paused: number; project_role: string; data_version: number };
type Action = { id: string; kind: string; status: string; proposer: string; reviewer: string | null; stale: boolean; payload: Data; result: unknown };
type Snapshot = {
  business: Record<string, any>; project: Project; objects: Row[]; actions: Action[]; members: { user: string; role: string }[];
  plans: PlanSummary[];
  workstreams: { streams: { id: string; name: string; platforms: string; owner: string | null; status: string; blockers: string[] }[]; reconciliations: Data[]; benefits: Data[]; finance_reviewed_benefits: Data; overall_status: string };
  runtime: { generation_enabled: boolean; embeddings_enabled: boolean; knowledge_storage: string };
  technical: { status: string; passed_checks: number; total_checks: number; checks: { id: string; passed: boolean; detail: string; evidence_ids: string[] }[]; dependencies: { migration_waves: string[][]; blocked_by_cycles: string[] }; tsa_exposure: { id: string; days_to_exit: number; monthly_cost: string; currency: string }[] };
  financial: { currency: string; actual_cost: string; budget_cost: string; estimate_at_completion: string; budget_variance_at_completion: string; actual_revenue: string; periods: Data[]; basis: string };
  product: { priorities: { groups: Record<string, Data[]>; notes: string[] }; releases: { release_id: string; status: string; blockers: { id: string; reason: string }[] }[]; adoption: Data[]; competitors: Data[]; sprints: Data[]; research_count: number; story_count: number };
};
const label = (s: string) => s.replaceAll("_", " ");
const day = () => new Date().toISOString().slice(0, 10);
const view = (v: unknown) => typeof v === "object" ? JSON.stringify(v) : String(v ?? "—");
const cash = (v: string, c: string) => new Intl.NumberFormat("en-GB", { style: "currency", currency: c, maximumFractionDigits: 0 }).format(Number(v));

function Card({ title, children, hint }: { title: string; children: ReactNode; hint?: string }) {
  return <section className="oqt-card"><h2>{title}</h2>{hint && <p className="oqt-muted">{hint}</p>}{children}</section>;
}
function JsonResult({ value }: { value: unknown }) {
  return value == null ? null : <pre className="oqt-result">{JSON.stringify(value, null, 2)}</pre>;
}
function MiniTable({ rows, keys }: { rows: Data[]; keys: string[] }) {
  return rows.length ? <div className="oqt-table"><table><thead><tr>{keys.map(k => <th key={k}>{label(k)}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={String(r.id ?? i)}>{keys.map(k => <td key={k}>{view(r[k])}</td>)}</tr>)}</tbody></table></div> : <p className="oqt-empty">No records yet. Add evidence and records to begin.</p>;
}
function Fields({ value, onChange, kind = "", objects = [] }: { value: Data; onChange: (v: Data) => void; kind?: string; objects?: Row[] }) {
  return <div className="oqt-fields">{Object.entries(value).map(([key, v]) => {
    const options = kind === "improvement" && key === "frequency" ? ["monthly", "one_off"] : key === "status" ? statuses[kind] : choices[key];
    const linkedKind: Record<string,string> = { company_id: "company", target_company_id:"company", provider_company_id:"company", recipient_company_id:"company", tsa_id:"tsa", department_id: "department", person_id: "person", reports_to: "person" };
    const linked = linkedKind[key] ? objects.filter(o => o.kind === linkedKind[key] && (linkedKind[key] === "company" || key === "tsa_id" || o.data.company_id === value.company_id) && !(key === "reports_to" && o.id === value.id)) : null;
    const change = (next: unknown) => {
      const updated = { ...value, [key]: next };
      if (key === "company_id" && next !== value.company_id) for (const child of ["department_id", "person_id", "reports_to"]) if (child in updated) updated[child] = "";
      onChange(updated);
    };
    return <label key={key} className={typeof v === "boolean" ? "oqt-check" : ""}><span>{label(key)}</span>{typeof v === "boolean"
      ? <input type="checkbox" checked={v} onChange={e => change(e.target.checked)} />
      : linked ? <select value={String(v)} onChange={e => change(e.target.value)}><option value="">{key === "reports_to" ? "No manager recorded" : "Choose a record"}</option>{linked.map(o => <option key={o.id} value={o.id}>{String(o.data.name ?? o.id)}</option>)}</select>
        : options ? <select value={String(v)} onChange={e => change(e.target.value)}>{options.map(o => <option key={o} value={o}>{label(o)}</option>)}</select>
        : Array.isArray(v) ? <textarea value={v.join("\n")} onChange={e => change(e.target.value.split("\n"))} placeholder="One item per line" />
          : ["requirements", "acceptance_criteria", "problem", "finding", "jtbd", "rollback", "scope", "exit_conditions", "mitigation", "positioning", "quote"].includes(key) ? <textarea value={String(v)} onChange={e => change(e.target.value)} />
            : <input type={typeof v === "number" ? "number" : /(_date|_on|period_start|period_end)$/.test(key) ? "date" : "text"} value={String(v)} onChange={e => change(typeof v === "number" ? Number(e.target.value) : e.target.value)} />}</label>;
  })}</div>;
}

export function TransformationWorkspace({ api, standalone = false }: { api: Api; standalone?: boolean }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [tab, setTab] = useState("Business360");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [newName, setNewName] = useState("");
  const [newOwner, setNewOwner] = useState("");
  const [newSector, setNewSector] = useState("");
  const [newCurrency, setNewCurrency] = useState("GBP");
  const [recordKind, setRecordKind] = useState("system");
  const [record, setRecord] = useState<Data>({ ...recordTemplates.system });
  const [revision, setRevision] = useState(0);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<Data | null>(null);
  const [knowledgeMode, setKnowledgeMode] = useState("hybrid");
  const [doc, setDoc] = useState<Data>({ id: "", title: "", source_uri: "", expected_revision: 0 });
  const [docText, setDocText] = useState("");
  const [edge, setEdge] = useState<Data>({ id: "", source: "", relation: "DEPENDS_ON", target: "", document_id: "", document_revision: 1, quote: "" });
  const [financeJson, setFinanceJson] = useState("[]");
  const [scenarioInput, setScenarioInput] = useState<Data>({ initial_cost: "100000", monthly_saving: "15000", monthly_running_cost: "2000", monthly_tsa_cost: "10000", delay_months: 2, months: 24, annual_discount_rate: "0.10", currency: "GBP" });
  const [scenarioResult, setScenarioResult] = useState<Data | null>(null);
  const [member, setMember] = useState({ user_id: "", role: "viewer" });
  const [briefType, setBriefType] = useState("prd");
  const [briefTopic, setBriefTopic] = useState("");
  const [detail, setDetail] = useState<unknown>(null);
  const [reconJson, setReconJson] = useState('{"expected_revision":0,"record":{}}');
  const [benefit, setBenefit] = useState<Data>({ id: "", baseline_id: "", actual_id: "", title: "", attribution_note: "" });
  const [benefitReview, setBenefitReview] = useState<Data>({ id: "", evidence_ref: "" });
  const generation = useRef(0);
  const loadProjects = useCallback(async () => { setProjects(await api("projects.list") as Project[]); }, [api]);
  useEffect(() => { void loadProjects().catch(e => setError(String(e.message ?? e))); }, [loadProjects]);
  useEffect(() => {
    const current = ++generation.current;
    setSnapshot(null); setAnswer(null); setDetail(null); setScenarioResult(null); setError(""); setNotice("");
    if (projectId) void api("snapshot", projectId).then(r => { if (current === generation.current) setSnapshot((r as Snapshot).project.id===projectId?r as Snapshot:null); }).catch(e => { if (current === generation.current) setError(String(e.message ?? e)); });
  }, [api, projectId]);
  async function run(command: string, data: Data = {}, refresh = true): Promise<unknown> {
    setBusy(true); setError(""); setNotice("");
    const current = generation.current;
    try {
      const result = await api(command, projectId || undefined, data);
      if (current !== generation.current) return undefined;
      if (refresh && projectId) {
        const updated = await api("snapshot", projectId) as Snapshot;
        if (current !== generation.current || updated.project.id !== projectId) return undefined;
        setSnapshot(updated);
      }
      setNotice(command === "business.report" ? "Business report prepared using your current project permissions." : "Saved and checked against your current project permissions.");
      return result;
    } catch (e) { setError(e instanceof Error ? e.message : "Request failed"); return undefined; }
    finally { setBusy(false); }
  }
  function selectKind(kind: string, companyId?: string) { setRecordKind(kind); setRecord({ ...recordTemplates[kind], id: crypto.randomUUID(), ...("company_id" in recordTemplates[kind] ? { company_id: companyId ?? snapshot?.objects.find(o => o.kind === "company")?.id ?? "" } : {}), ...("currency" in recordTemplates[kind] ? { currency: snapshot?.project.currency ?? "GBP" } : {}) }); setRevision(0); }
  function edit(row: Row) { setRecordKind(row.kind); setRecord({ ...recordTemplates[row.kind], ...row.data, id: row.id }); setRevision(row.revision); setTab("Registers"); }
  function switchProject(next:string){
    if(next===projectId)return;
    generation.current++;
    setSnapshot(null);
    setTab("Business360");
    setRecordKind("system");
    setRecord({ ...recordTemplates.system });
    setRevision(0);
    setQuestion("");
    setAnswer(null);
    setKnowledgeMode("hybrid");
    setDoc({ id: "", title: "", source_uri: "", expected_revision: 0 });
    setDocText("");
    setEdge({ id: "", source: "", relation: "DEPENDS_ON", target: "", document_id: "", document_revision: 1, quote: "" });
    setFinanceJson("[]");
    setScenarioInput({ initial_cost: "100000", monthly_saving: "15000", monthly_running_cost: "2000", monthly_tsa_cost: "10000", delay_months: 2, months: 24, annual_discount_rate: "0.10", currency: "GBP" });
    setScenarioResult(null);
    setMember({ user_id: "", role: "viewer" });
    setBriefType("prd");
    setBriefTopic("");
    setDetail(null);
    setReconJson('{"expected_revision":0,"record":{}}');
    setBenefit({ id: "", baseline_id: "", actual_id: "", title: "", attribution_note: "" });
    setBenefitReview({ id: "", evidence_ref: "" });
    setProjectId(next);
  }
  async function create(e: FormEvent) {
    e.preventDefault();
    const result = await run("projects.create", { name: newName, currency: newCurrency }, false) as { id: string } | undefined;
    if (result) { try { await api("records.save", result.id, { kind:"company", expected_revision:0, record:{id:"business", name:newName, company_role:"operating", sector:newSector, countries:["Unassessed"], owner:newOwner} }); } catch (e) { setError("Workspace created. Complete the business record under Registers: " + String(e)); } await loadProjects(); switchProject(result.id); setNewName(""); }
  }
  async function saveRecord(e: FormEvent) {
    e.preventDefault();
    const cleaned = Object.fromEntries(Object.entries(record).map(([k, v]) => [k, Array.isArray(v) ? v.filter(x => x !== "") : v]).filter(([, v]) => v !== "" && !(Array.isArray(v) && v.length === 0)));
    const r = await run("records.save", { kind: recordKind, record: cleaned, expected_revision: revision }) as { revision: number } | undefined;
    if (r) setRevision(r.revision);
  }
  const role = snapshot?.project.project_role;
  const writable = ["owner", "analyst", "reviewer"].includes(role ?? "");
  const financial = ["owner", "finance"].includes(role ?? "");
  const engagement = snapshot?.objects.find(o => o.kind === "delivery_mandate")?.data ?? snapshot?.objects.find(o => o.kind === "engagement")?.data;
  const brand = engagement?.branding === "white_label" && engagement.display_brand ? String(engagement.display_brand) : engagement?.branding === "co_branded" && engagement.display_brand ? `Omniqora × ${engagement.display_brand}` : "Omniqora";
  async function download() {
    const result = await run("export", {}, false);
    if (!result) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = `transformation-${projectId}.json`; a.click(); URL.revokeObjectURL(url);
  }

  return <div className="oqt"><div className="oqt-top"><div><div className="oqt-eyebrow">{standalone ? "BUSINESS360" : brand.toUpperCase()} / BUSINESS & TRANSACTION INTELLIGENCE</div><h1>Business360</h1><p>Discovery, performance improvement and transaction planning.</p></div><span className="oqt-brandmark" aria-hidden="true">{brand === "Omniqora" ? "OQ" : brand.slice(0, 2).toUpperCase()}</span></div>
    <div className="oqt-toolbar"><label>Business workspace<select aria-label="Project" value={projectId} onChange={e => switchProject(e.target.value)} disabled={busy}><option value="">Choose a business workspace</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><details><summary>Add a business</summary><form className="oqt-inline" onSubmit={create}><input required aria-label="Project name" placeholder="Business name" value={newName} onChange={e => setNewName(e.target.value)} /><input required aria-label="Business owner" placeholder="Accountable owner" value={newOwner} onChange={e => setNewOwner(e.target.value)} /><input required aria-label="Business sector" placeholder="Sector" value={newSector} onChange={e => setNewSector(e.target.value)} /><select aria-label="Base currency" value={newCurrency} onChange={e => setNewCurrency(e.target.value)}>{choices.currency.map(c => <option key={c}>{c}</option>)}</select><button disabled={busy}>Create</button></form></details>{snapshot && <button className="oqt-secondary" disabled={busy} onClick={() => void download()}>Export project</button>}</div>
    {error && <div className="oqt-alert" role="alert">{error}</div>}{notice && <div className="oqt-notice" role="status">{notice}</div>}{busy && <p role="status" className="oqt-muted">Working…</p>}
    {!projectId ? <Card title="A clear starting point"><p>Add a business using the form above. Then define departments, people and stakeholders before recording discovery evidence and building its improvement or transaction plan.</p><div className="oqt-onboard"><div><b>01</b><h3>Understand</h3><p>Research, systems and source evidence.</p></div><div><b>02</b><h3>Decide</h3><p>Priorities, costs, dependencies and risks.</p></div><div><b>03</b><h3>Deliver</h3><p>Approvals, releases and measured outcomes.</p></div></div></Card> : !snapshot ? (error?null:<p role="status">Loading project…</p>) : <>
      <div className="oqt-context"><span className="oqt-pill">{label(snapshot.project.mode)}</span><span>{snapshot.project.paused ? "Agents paused" : "Agents available"}</span><span>{snapshot.runtime.generation_enabled ? "Generation enabled" : "Evidence retrieval · no model configured"}</span><span>Role: {role}</span></div>
      <nav className="oqt-tabs" aria-label="Transformation sections">{["Business360", "M&A and audit", "Overview", "Company planning", "AI & connectors", "Workstreams", "Registers", "Financial", "Evidence", "Product", "Agents", "Access"].map(t => <button key={t} aria-current={tab === t ? "page" : undefined} className={tab === t ? "active" : ""} onClick={() => { setTab(t); setDetail(null); }}>{t}</button>)}</nav>
      {tab === "M&A and audit" && <ReviewDesk costs={!busy && ["owner","finance","reviewer"].includes(role ?? "")} key={projectId} rows={snapshot.objects} edit={edit} write={writable && !busy} finance={financial && !busy} open={kind=>{selectKind(kind);setTab("Registers");}}/>}
      {tab === "Business360" && <BusinessPanel key={projectId} report={snapshot.business} objects={snapshot.objects} role={role ?? "viewer"} busy={busy} run={run} openRegister={(kind, companyId?: string) => { selectKind(kind, companyId); setTab("Registers"); }} />}
      {tab === "Company planning" && <PlanningPanel key={projectId} objects={snapshot.objects} plans={snapshot.plans} dataVersion={snapshot.project.data_version} role={role ?? "viewer"} busy={busy} run={run} openRegister={(kind, companyId?: string) => { selectKind(kind, companyId); setTab("Registers"); }} />}
      {tab === "AI & connectors" && <AIHubPanel key={projectId} api={api} projectId={projectId} role={role ?? "viewer"} dataVersion={snapshot.project.data_version} busy={busy} run={run} />}
      {tab === "Overview" && <><div className="oqt-kpis"><div><span>Readiness checks</span><strong>{snapshot.technical.passed_checks}<small> / {snapshot.technical.total_checks}</small></strong><em>{label(snapshot.technical.status)}</em></div><div><span>Actual cost</span><strong>{cash(snapshot.financial.actual_cost, snapshot.project.currency)}</strong><em>From imported records</em></div><div><span>Estimated completion cost</span><strong>{cash(snapshot.financial.estimate_at_completion, snapshot.project.currency)}</strong><em>Actual plus remaining forecast</em></div><div><span>Pending decisions</span><strong>{snapshot.actions.filter(a => a.status === "pending").length}</strong><em>Every action has an owner</em></div></div><div className="oqt-columns"><Card title="What needs attention" hint="Readiness reflects the supplied records; final cutover remains an accountable human decision.">{snapshot.technical.checks.map(c => <div className="oqt-checkrow" key={c.id}><span className={c.passed ? "oqt-dot good" : "oqt-dot"} /><div><b>{c.detail}</b>{c.evidence_ids.length > 0 && <p>{c.evidence_ids.join(", ")}</p>}</div><span>{c.passed ? "Passed" : "Review"}</span></div>)}</Card><Card title="Delivery sequence"><p className="oqt-muted">Prerequisites first, based on reviewed dependencies.</p>{snapshot.technical.dependencies.migration_waves.map((wave, i) => <div className="oqt-wave" key={i}><span>Wave {i + 1}</span><b>{wave.join(" · ")}</b></div>)}{!snapshot.technical.dependencies.migration_waves.length && <p className="oqt-empty">Add systems and dependencies to calculate a sequence.</p>}{snapshot.technical.dependencies.blocked_by_cycles.length > 0 && <p className="oqt-alert">Cycle blocks: {snapshot.technical.dependencies.blocked_by_cycles.join(", ")}</p>}<h3>Transition services</h3>{snapshot.technical.tsa_exposure.map(t => <div className="oqt-wave" key={t.id}><b>{t.id}</b><span>{t.days_to_exit} days · {cash(t.monthly_cost, t.currency)}/month</span></div>)}<button disabled={!writable || busy} onClick={() => void run("diagnostic.create", { start_date: day() })}>Start a 14-day diagnostic</button></Card></div><Card title="Engagements and delivery partners"><MiniTable rows={snapshot.objects.filter(o => o.kind === "engagement").map(o => o.data)} keys={["name", "client", "adviser", "branding", "deal_type"]} /></Card></>}
      {tab === "Workstreams" && <><div className="oqt-inline"><p className="oqt-muted">Specialist delivery gates for every technical domain.</p><button disabled={busy || !writable} onClick={() => void run("workstreams.initialise")}>Initialise six workstreams</button></div><div className="oqt-columns">{snapshot.workstreams.streams.map(w => <Card key={w.id} title={w.name} hint={w.platforms}><span className="oqt-pill">{label(w.status)}</span><p className="oqt-muted">Owner: {w.owner ?? "Assign an owner"}</p>{w.blockers.map((b, i) => <div key={i} className="oqt-checkrow"><span className="oqt-dot" /><span>{b}</span></div>)}<button className="oqt-secondary" onClick={() => { selectKind("checkpoint"); setTab("Registers"); }}>Review checkpoints</button></Card>)}</div><Card title="Finance and data reconciliations" hint="Match each account or dataset line. Aggregate totals alone can hide offsetting errors."><MiniTable rows={snapshot.workstreams.reconciliations} keys={["id", "workstream_id", "period", "status", "exception_count"]} /><details><summary>Import reconciliation results</summary><p className="oqt-muted">Use the reconciliation example in the source package. Source and target manifest hashes identify the extracts; the service does not authenticate their contents.</p><textarea className="oqt-codeinput" aria-label="Reconciliation JSON" value={reconJson} onChange={e => setReconJson(e.target.value)} /><button disabled={busy || !financial} onClick={() => { try { void run("records.save", { ...JSON.parse(reconJson), kind: "reconciliation" }); } catch { setError("Enter a valid reconciliation JSON object"); } }}>Validate reconciliation</button></details></Card><Card title="Transaction-linked benefits ledger" hint="Savings comparisons link to immutable baseline and actual entries. An independent finance reviewer must accept attribution; this does not imply an external audit opinion."><MiniTable rows={snapshot.workstreams.benefits} keys={["title", "baseline_id", "actual_id", "difference", "currency", "status", "reviewer"]} /><div className="oqt-columns"><form onSubmit={e => { e.preventDefault(); void run("benefits.propose", benefit); }}><h3>Propose a benefit</h3><Fields value={benefit} onChange={setBenefit} /><button disabled={busy || !financial}>Propose for finance review</button></form><form onSubmit={e => { e.preventDefault(); void run("benefits.verify", benefitReview); }}><h3>Independent finance review</h3><Fields value={benefitReview} onChange={setBenefitReview} /><button disabled={busy || !financial}>Verify attribution</button></form></div></Card></>}
      {tab === "Registers" && <div className="oqt-columns"><Card title={revision ? "Update record" : "Add a record"} hint="Use stable IDs to link systems, opportunities, stories and evidence."><label>Record type<select value={recordKind} onChange={e => selectKind(e.target.value)}>{Object.keys(recordTemplates).map(k => <option key={k}>{k}</option>)}</select></label><form onSubmit={saveRecord}><Fields value={record} onChange={setRecord} kind={recordKind} objects={snapshot.objects} /><div className="oqt-inline"><button disabled={busy || !(["business_financials", "receivable", "person_private"].includes(recordKind) ? financial : recordKind === "cost_item" ? ["owner", "finance", "reviewer"].includes(role ?? "") : writable)}>Save {recordKind}</button><button type="button" className="oqt-secondary" onClick={() => selectKind(recordKind)}>New record</button></div></form></Card><Card title={`${label(recordKind)} register`}><div className="oqt-records">{snapshot.objects.filter(o => o.kind === recordKind).map(o => <button className="oqt-record" key={o.id} onClick={() => edit(o)}><b>{view(o.data.title ?? o.data.name ?? o.id)}</b><span>{o.id} · {view(o.data.status ?? o.data.moscow ?? "recorded")}</span><small>Revision {o.revision}</small></button>)}</div></Card></div>}
      {tab === "Financial" && <><div className="oqt-kpis"><div><span>Budget</span><strong>{cash(snapshot.financial.budget_cost, snapshot.project.currency)}</strong></div><div><span>Actual</span><strong>{cash(snapshot.financial.actual_cost, snapshot.project.currency)}</strong></div><div><span>Completion estimate</span><strong>{cash(snapshot.financial.estimate_at_completion, snapshot.project.currency)}</strong></div><div><span>Budget less completion</span><strong>{cash(snapshot.financial.budget_variance_at_completion, snapshot.project.currency)}</strong></div></div><Card title="Recorded cash movement" hint={snapshot.financial.basis}><MiniTable rows={snapshot.financial.periods} keys={["period", "revenue", "opex", "capex", "net_cash"]} /></Card><div className="oqt-columns"><Card title="Compare a financial scenario" hint="Editable assumptions. These example inputs are not a forecast for your project."><Fields value={scenarioInput} onChange={setScenarioInput} /><button disabled={busy} onClick={async () => { const r = await run("finance.scenario", scenarioInput, false); if (r) setScenarioResult(r as Data); }}>Calculate scenario</button>{scenarioResult && <><MiniTable rows={[scenarioResult]} keys={["net_benefit", "npv", "payback_month", "roi_percent", "tsa_delay_cost"]} /><details><summary>Monthly cashflows and assumptions</summary><JsonResult value={scenarioResult} /></details></>}</Card><Card title="Import financial records" hint="JSON array of baseline, budget, actual or remaining forecast entries. Every entry needs an ID and source reference; amounts are decimal strings."><textarea className="oqt-codeinput" aria-label="Financial import JSON" value={financeJson} onChange={e => setFinanceJson(e.target.value)} /><button disabled={busy || !financial} onClick={() => { try { void run("finance.import", { entries: JSON.parse(financeJson) }); } catch { setError("Enter a valid JSON array"); } }}>Validate and import</button><details><summary>Entry format</summary><JsonResult value={{ id: "invoice-001-line-1", kind: "actual", category: "opex", amount: "100.00", currency: snapshot.project.currency, period: "2026-09-01", source_ref: "urn:invoice:001", description: "Hosting" }} /></details></Card></div></>}
      {tab === "Evidence" && <><Card title="Ask across your evidence" hint="Answers use authorised project sources. GraphRAG adds reviewed relationships to the retrieved context."><form onSubmit={async e => { e.preventDefault(); const r = await run("knowledge.ask", { question, mode: knowledgeMode }, false); if (r) setAnswer(r as Data); }}><textarea aria-label="Evidence question" required value={question} onChange={e => setQuestion(e.target.value)} placeholder="Which services depend on the seller's identity platform, and what prevents exit?" /><div className="oqt-inline"><select aria-label="Retrieval mode" value={knowledgeMode} onChange={e => setKnowledgeMode(e.target.value)}><option value="hybrid">GraphRAG + documents</option><option value="rag">Document RAG</option><option value="graph">Graph relationships</option></select><button disabled={busy}>Find evidence</button></div></form>{answer && <div className="oqt-answer"><span className="oqt-pill">{label(String(answer.status))}</span><p>{String(answer.answer)}</p>{Array.isArray(answer.evidence) && (answer.evidence as Data[]).map((e, i) => <details key={i}><summary>[{String(e.citation_id)}] {String(e.title)} · revision {String(e.revision)}</summary><blockquote>{String(e.quote)}</blockquote><p>{String(e.source_uri)}</p></details>)}<details><summary>Graph paths and retrieval trace</summary><JsonResult value={{ paths: answer.graph_paths, trace: answer.trace }} /></details></div>}</Card><div className="oqt-columns"><Card title="Add or revise source evidence"><Fields value={doc} onChange={setDoc} /><label>Source text<textarea value={docText} onChange={e => setDocText(e.target.value)} /></label><button disabled={busy || !writable} onClick={() => void run("knowledge.ingest", { ...doc, text: docText })}>Save source</button></Card><Card title="Add a reviewed relationship" hint="The quote must occur in the stated document revision. Review the meaning before saving."><Fields value={edge} onChange={setEdge} /><button disabled={busy || !writable} onClick={() => void run("knowledge.edge", edge)}>Save reviewed relationship</button></Card></div></>}
      {tab === "Product" && <><div className="oqt-kpis"><div><span>Research findings</span><strong>{snapshot.product.research_count}</strong></div><div><span>User stories</span><strong>{snapshot.product.story_count}</strong></div><div><span>Releases</span><strong>{snapshot.product.releases.length}</strong></div><div><span>Adoption cohorts</span><strong>{snapshot.product.adoption.length}</strong></div></div><Card title="Evidence to priorities" hint="RICE compares opportunities within the same reach period and population. MoSCoW remains a separate commitment decision.">{Object.entries(snapshot.product.priorities.groups).map(([group, rows]) => <div key={group}><h3>{group}</h3><MiniTable rows={rows} keys={["rank", "title", "rice_score", "moscow", "status", "target_release"]} /></div>)}<button className="oqt-secondary" onClick={() => { selectKind("opportunity"); setTab("Registers"); }}>Add opportunity</button></Card><div className="oqt-columns"><Card title="Draft a product brief" hint="Add research, specifications and market source text under Evidence first. Generated content remains a draft with source references."><label>Brief type<select value={briefType} onChange={e => setBriefType(e.target.value)}><option value="prd">PRD and requirements</option><option value="market">Market and competitive brief</option><option value="sprint">Sprint refinement</option><option value="gtm">Go-to-market plan</option></select></label><label>Topic<input value={briefTopic} onChange={e => setBriefTopic(e.target.value)} /></label><button disabled={busy || !briefTopic} onClick={async () => { const r = await run("product.brief", { type: briefType, topic: briefTopic }, false); if (r) setDetail(r); }}>Prepare evidence-backed brief</button><JsonResult value={detail} /></Card><Card title="UAT and release gates">{snapshot.product.releases.map(r => <div key={r.release_id} className="oqt-release"><h3>{r.release_id}</h3><span className="oqt-pill">{label(r.status)}</span>{r.blockers.map((b, i) => <p key={i}>{b.id}: {b.reason}</p>)}</div>)}<p className="oqt-muted">A release needs finished stories, passed UAT and change, rollback and GTM references. This workspace records readiness; deployment remains separate.</p></Card></div><Card title="Adoption and activation" hint="Imported aggregate data for the same eligible cohort. A blank percentage means there is no valid denominator."><MiniTable rows={snapshot.product.adoption} keys={["cohort", "period_end", "eligible_users", "activation_percent", "retention_percent_of_activated", "feature_adoption_percent"]} /></Card><Card title="Sprint planning and capacity"><MiniTable rows={snapshot.product.sprints} keys={["title", "goal", "capacity_points", "planned_points", "completed_points", "over_capacity"]} /></Card><Card title="Market and competitive evidence" hint="Source dates are shown so market assumptions can be reviewed before a decision."><MiniTable rows={snapshot.product.competitors} keys={["name", "proposition", "strengths", "gaps", "checked_on", "age_days"]} /></Card></>}
      {tab === "Agents" && <><div className="oqt-columns"><Card title="Agent controls" hint="Only registered internal tasks and reports can run. Production migration actions are not enabled.">{role === "owner" ? <><label>Operating mode<select value={snapshot.project.mode} disabled={busy} onChange={e => void run("policy.update", { mode: e.target.value, paused: Boolean(snapshot.project.paused) })}><option value="observe">Observe and propose</option><option value="approval">Require independent approval</option><option value="auto_low_risk">Automatically create internal tasks and reports</option></select></label><button className={snapshot.project.paused ? "" : "oqt-danger"} disabled={busy} onClick={() => void run("policy.update", { mode: snapshot.project.mode, paused: !snapshot.project.paused })}>{snapshot.project.paused ? "Resume agents" : "Pause all agents"}</button></> : <p>Only the project owner can change the operating policy.</p>}</Card><Card title="Run the readiness agent"><p>Inspect readiness, identify unresolved checks and propose up to eight remediation tasks. Existing remediation tasks are reused.</p><button disabled={busy || !writable || Boolean(snapshot.project.paused)} onClick={async () => { const r = await run("agents.run", { as_of: day() }); if (r) setDetail(r); }}>Run readiness agent</button><button className="oqt-secondary" disabled={busy || !writable} onClick={() => void run("actions.propose", { kind: "cutover_plan", payload: { as_of: day() } })}>Propose a cutover plan</button><JsonResult value={detail} /></Card></div><Card title="Decisions and action history">{snapshot.actions.map(a => <div className="oqt-action" key={a.id}><div><h3>{label(a.kind)}</h3><p>{label(a.status)}{a.stale ? " · project changed; fresh proposal required" : ""}</p><small>Proposed by {a.proposer}</small><details><summary>Review proposed payload and result</summary><JsonResult value={{ payload: a.payload, result: a.result }} /></details></div><div className="oqt-inline">{a.status === "pending" && ["owner", "reviewer"].includes(role ?? "") && <><button disabled={busy || a.stale} onClick={() => void run("actions.review", { id: a.id, decision: "approved" })}>Approve</button><button className="oqt-secondary" disabled={busy} onClick={() => void run("actions.review", { id: a.id, decision: "rejected" })}>Reject</button></>}{a.status === "approved" && <button disabled={busy || a.stale || !writable} onClick={() => void run("actions.execute", { id: a.id })}>Execute approved action</button>}</div></div>)}</Card></>}
      {tab === "Access" && <div className="oqt-columns"><Card title="Restricted project membership" hint="All project members can read its records, finances and evidence. Create separate projects for different confidentiality boundaries."><MiniTable rows={snapshot.members} keys={["user", "role"]} />{role === "owner" && <><label>Existing tenant user ID<input value={member.user_id} onChange={e => setMember({ ...member, user_id: e.target.value })} /></label><label>Project role<select value={member.role} onChange={e => setMember({ ...member, role: e.target.value })}>{["viewer", "analyst", "finance", "reviewer"].map(r => <option key={r}>{r}</option>)}</select></label><div className="oqt-inline"><button disabled={busy || !member.user_id} onClick={() => void run("members.add", member)}>Grant access</button><button className="oqt-danger" disabled={busy || !member.user_id} onClick={() => void run("members.remove", { user_id: member.user_id })}>Remove access</button></div></>}</Card><Card title="Accountability record"><p>Review recorded changes, evidence operations and agent decisions. Each audit entry is linked to the preceding entry.</p><button disabled={busy} onClick={async () => { const r = await run("audit", {}, false); if (r) setDetail(r); }}>Inspect audit trail</button><JsonResult value={detail} /></Card></div>}
    </>}
  </div>;
}
