import { useServerFn } from "@tanstack/react-start";
import { pilot } from "./pilot.functions";
import { update } from "./update";
import "./whatsapp.css";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  LayoutDashboard,
  MessagesSquare,
  ClipboardCheck,
  Workflow,
  Files,
  Plug,
  FlaskConical,
  ShieldCheck,
  TriangleAlert,
  Orbit,
  ChevronDown,
  ChevronRight,
  Search,
  Building2,
  RefreshCw,
  BookOpen,
  LockKeyhole,
  Play,
  Check,
  ChevronsUpDown,
  X,
  Utensils,
  Coffee,
  GraduationCap,
  ArrowLeftRight,
  Truck,
  Layers,
  Clock3,
  Smartphone,
  Info,
  CircleCheck,
  Link2,
  PanelLeft,
  History,
  type LucideIcon,
} from "lucide-react";
import {
  brands,
  publicDestination,
  checklist,
  status,
  roles,
  templates,
  chats,
  locations,
  keys,
  approvals,
  suite,
  taskStates,
  empty,
  expectedPhases,
  type Brand,
  type State,
} from "./whatsapp";

const nav: [string, LucideIcon][] = [
  ["Overview", LayoutDashboard],
  ["Setup tasks", ClipboardCheck],
  ["Conversations", MessagesSquare],
  ["Flows & links", Workflow],
  ["Templates", Files],
  ["API connections", Plug],
  ["Test centre", FlaskConical],
  ["Failure logs", TriangleAlert],
  ["Credentials & approvals", ShieldCheck],
  ["Activity", History],
];
const desc = [
  "",
  "Review the setup checklist and assign each step to a responsible role.",
  "Triage sample inbound messages and rehearse staff handoffs.",
  "Follow each customer journey from a message to the brand’s secure destination.",
  "Record the status shown in WhatsApp Manager. Only mark an exact text and locale match as approved.",
  "Review the inbound owner and handoff contract for each brand.",
  "Run synthetic journeys and failure cases without contacting Meta or a brand system.",
  "Investigate failed checks and practise handling simulated incidents.",
  "Record storage locations only. Never enter keys, codes or token values.",
  "Review the last 150 changes in this workspace.",
];
const icons = [Utensils, Coffee, GraduationCap, ArrowLeftRight, Truck];
const all = "All brands";
const find = (id: string) => brands.find((x) => x.id === id)!;
const stamp = (v: string) =>
  new Date(v).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  });
type Data = {
  temporary: boolean;
  name: string;
  workspace: string;
  wid: string;
  role: string;
  paused: boolean;
  revision: number;
  state: State;
};
function WA({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 50 50" aria-hidden="true">
      <path
        d="M7 43l3-10A19 19 0 1 1 17 40Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.6"
        strokeLinejoin="round"
      />
      <path
        fill="currentColor"
        d="M16 14q-5 5 1 13t14 9q6 0 6-6l-6-3q-1-1-3 2c-2 2-10-6-8-8l2-2-3-6q-2-1-3 1"
      />
    </svg>
  );
}
function Illustration() {
  return (
    <svg className="wa-art" viewBox="0 0 435 190" aria-hidden="true">
      <defs>
        <linearGradient id="green" x2=".28" y2="1">
          <stop stopColor="#70fa9b" />
          <stop offset=".56" stopColor="#22da78" />
          <stop offset="1" stopColor="#06af59" />
        </linearGradient>
        <linearGradient id="gloss" x2=".3" y2="1">
          <stop stopColor="#fff" stopOpacity=".83" />
          <stop offset="1" stopColor="#c7fff0" stopOpacity=".16" />
        </linearGradient>
        <linearGradient id="bubble" x2=".4" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#cddeff" />
        </linearGradient>
        <filter id="shade" x="-60%" y="-60%" width="240%" height="260%">
          <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#10237a" floodOpacity=".42" />
        </filter>
      </defs>
      {[81, 110, 141, 178].map((r) => (
        <circle key={r} cx="250" cy="96" r={r} fill="none" stroke="#d5e5ff" strokeOpacity=".19" />
      ))}
      {[
        [96, 105, 4],
        [159, 38, 3],
        [345, 151, 4],
        [386, 59, 3],
        [220, 172, 3],
        [118, 156, 2],
        [309, 38, 2],
      ].map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} fill="#d5eaff" opacity=".85" />
      ))}
      <g transform="translate(250 91) rotate(-11)" filter="url(#shade)">
        <rect x="-55" y="-48" width="110" height="111" rx="30" fill="#009b5a" />
        <rect
          x="-55"
          y="-55"
          width="110"
          height="112"
          rx="30"
          fill="url(#green)"
          stroke="url(#gloss)"
          strokeWidth="2"
        />
        <g transform="translate(-44 -44)" color="white">
          <WA size={88} />
        </g>
      </g>
      <g transform="translate(122 48) rotate(-12)" filter="url(#shade)">
        <path
          fill="url(#bubble)"
          d="M12 0h30a11 11 0 0 1 11 11v14a11 11 0 0 1-11 11h-2v10L28 36H12A12 12 0 0 1 0 24V12A12 12 0 0 1 12 0"
        />
        {[15, 26, 37].map((x) => (
          <circle key={x} cx={x} cy="18" r="3.3" fill="#557df2" />
        ))}
      </g>
      <g transform="translate(342 88) rotate(12)" filter="url(#shade)">
        <path
          fill="url(#bubble)"
          d="M12 0h34a12 12 0 0 1 12 12v14a12 12 0 0 1-12 12H26L14 48V38h-2A12 12 0 0 1 0 26V12A12 12 0 0 1 12 0"
        />
        <path
          stroke="#386cf6"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="3"
          d="M12 20l6 6 14-15M24 20l6 6 14-15"
        />
      </g>
    </svg>
  );
}
function Logo({ b }: { b: Brand }) {
  const i = brands.indexOf(b),
    Icon = icons[i];
  return (
    <span className={"wa-logo tint" + i}>
      <Icon size={22} strokeWidth={2.1} />
    </span>
  );
}
function Badge({ children }: { children: string }) {
  const c = ["Done", "Passed", "Checked", "Approved", "Resolved"].includes(children)
    ? "ok"
    : ["Blocked", "Failed", "Rejected"].includes(children)
      ? "bad"
      : ["Pending", "Needs number", "Escalated", "In review"].includes(children)
        ? "warn"
        : ["In setup", "In progress", "New", "Test mode"].includes(children)
          ? "blue"
          : "neutral";
  return <span className={"wa-badge " + c}>{children}</span>;
}
function Pick({
  label,
  items,
  value,
  set,
  disabled = false,
}: {
  label: string;
  items: string[];
  value: string;
  set: (x: string) => void;
  disabled?: boolean;
}) {
  return (
    <span className="wa-pick">
      <select
        aria-label={label}
        disabled={disabled}
        value={value}
        onChange={(e) => set(e.target.value)}
      >
        {items.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      <ChevronDown size={15} />
    </span>
  );
}
function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="wa-notice">
      <Info size={18} />
      <div>{children}</div>
    </div>
  );
}

export default function Hub({ tenantId, initial }: { tenantId: string; initial: string }) {
  const save = useServerFn(pilot);
  const [report, display] = useState<Record<string, string>>({});
  async function probe(b: Brand) {
    display((old) => ({ ...old, [b.id]: "Checking…" }));
    try {
      const r = await fetch("/api/integrations/connect/events?wa-test=" + b.id, {
        credentials: "omit",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      const out = await r.json();
      if (
        !r.ok ||
        out.mode !== "synthetic" ||
        out.live !== false ||
        out.product !== b.id ||
        out.protocol !== "service-v1" ||
        JSON.stringify(out.phases) !== JSON.stringify(expectedPhases(b.id))
      )
        throw Error();
      display((old) => ({ ...old, [b.id]: "Synthetic check passed · " + out.phases.join(" · ") }));
      return "1";
    } catch {
      display((old) => ({
        ...old,
        [b.id]: "Connection test failed. Check the service deployment.",
      }));
      return "0";
    }
  }

  const [data, setData] = useState<Data>(),
    [err, error] = useState(""),
    [busy, setBusy] = useState(false),
    [note, notify] = useState("");
  const [view, page] = useState(0),
    [brand, scope] = useState(all),
    [q, search] = useState(""),
    [filter, choose] = useState(""),
    [role, assign] = useState("All roles"),
    [side, toggle] = useState(false),
    [compact, collapse] = useState(false);
  const [dialog, modal] = useState(""),
    [guide, guideBrand] = useState(brands[0].name),
    [step, next] = useState(0),
    [incident, issue] = useState("Webhook timeout");
  const pop = useRef<HTMLDialogElement>(null),
    drawer = useRef<HTMLDialogElement>(null);
  const s = data?.state || empty(),
    admin = !!data && ["owner", "admin"].includes(data.role),
    write = !!data && admin && !busy && !data.paused,
    can = !!data && data.role !== "viewer" && !busy && !data.paused;
  const selected = brands.filter((b) => brand === all || b.name === brand),
    current = brands.find((b) => b.name === guide)!;
  const active = checklist(current, s)[step];
  const checks = selected.flatMap((b) => suite(b).map((c) => ({ ...c, b })));
  const items = selected.flatMap((b) => checklist(b, s).map((t) => ({ ...t, b })));
  const flows = selected.flatMap((b) =>
    b.flows.map((f) => ({ f, b, destination: publicDestination(b) })),
  );
  const values = (b: Brand, a: string, k: string, fallback: string) =>
    s.values[b.id + "." + a + "." + k] || fallback;
  async function sync(action?: string, b?: Brand, item = "", value = "") {
    if (busy) return;
    error("");
    setBusy(true);
    try {
      if ((action === "test" && item === "all") || action === "probe") {
        const flags = await Promise.all((b ? [b] : brands).map(probe));
        value = "run:" + flags.join("");
      }
      const change = action ? { action, brand: b?.id || "all", item, value } : undefined;
      if (data?.temporary && change) {
        const changed = update(data.state, data.role, change);
        setData({ ...data, ...changed, revision: data.revision + 1 });
        notify(changed.detail);
        return true;
      }
      const d = await save({ data: { tenantId, revision: data?.revision ?? 0, change } });
      setData(d);
      if (action) notify(d.detail);
      return true;
    } catch (e) {
      error(e instanceof Error ? e.message : "Could not save. Refresh and try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const b = brands.find((x) => x.id === initial);
    if (b) go(5, b.name);
    void sync();
  }, []);
  useEffect(() => {
    if (note) {
      const t = setTimeout(() => notify(""), 3600);
      return () => clearTimeout(t);
    }
  }, [note]);
  useEffect(() => {
    if (dialog) pop.current?.showModal();
    else pop.current?.close();
  }, [dialog]);
  useEffect(() => {
    if (side) drawer.current?.showModal();
    else drawer.current?.close();
  }, [side]);
  function go(n: number, b = brand) {
    page(n);
    scope(b);
    choose("");
    search("");
    assign("All roles");
    modal("");
    toggle(false);
    window.scrollTo(0, 0);
  }
  function guideTo(b: Brand, index?: number) {
    guideBrand(b.name);
    next(
      index ??
        Math.max(
          0,
          checklist(b, s).findIndex((t) => t.status !== "Done"),
        ),
    );
    modal("Setup guide");
  }
  function test(b?: Brand, key = "all") {
    return sync("test", b, key, "run");
  }
  const apiReport = (b: Brand) => report[b.id] || s.results[b.id + ".service"]?.actual;
  const brandOptions = [all, ...brands.map((b) => b.name)];
  const brandSelect = (
    <Pick label="Filter by brand" items={brandOptions} value={brand} set={(x) => go(view, x)} />
  );
  const filters: Record<number, string[]> = {
    0: ["All statuses", "In setup", "Needs number", "On hold", "Blocked", "In review"],
    1: ["All statuses", "Open tasks", ...taskStates],
    2: ["All statuses", ...chats],
    4: ["All statuses", ...templates],
    6: ["All results", "Not run", "Passed", "Failed"],
  };
  const fits = (v: string) => !filter || filter.startsWith("All ") || filter === v;
  const match = (...args: string[]) =>
    args.join(" ").toLowerCase().includes(q.trim().toLowerCase());
  const result = (key: string) =>
    s.results[key] ? (s.results[key].pass ? "Passed" : "Failed") : "Not run";
  const tools = (
    <div className="wa-tools">
      {view === 0 ? (
        <label className="wa-search">
          <Search size={17} />
          <input
            aria-label="Search brands"
            placeholder="Search brands"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      ) : (
        brandSelect
      )}
      {view === 1 && (
        <Pick label="Responsible role" items={["All roles", ...roles]} value={role} set={assign} />
      )}
      {filters[view] && (
        <Pick
          label="Filter by status"
          items={filters[view]}
          value={filter || filters[view][0]}
          set={choose}
        />
      )}
    </div>
  );
  const sidebar = (
    <>
      <a href="/app/whatsapp" className="wa-word">
        <span>
          <Orbit size={25} />
        </span>
        Omniqora
      </a>
      <button
        className="wa-channel"
        onClick={() => {
          toggle(false);
          modal("Channels");
        }}
      >
        <span>
          <WA size={24} />
        </span>
        WhatsApp
        <ChevronsUpDown size={16} />
      </button>
      <nav>
        {nav.map(([name, I], i) => (
          <div key={name}>
            {[0, 5, 8].includes(i) && (
              <small>{i === 0 ? "Workspace" : i === 5 ? "Developer" : "Governance"}</small>
            )}
            <button
              aria-current={view === i ? "page" : undefined}
              onClick={() => go(i, i === 0 ? all : brand)}
            >
              <I size={18} />
              {name}
              {i === 1 && data && <span>{items.filter((t) => t.status !== "Done").length}</span>}
            </button>
          </div>
        ))}
      </nav>
      <div className="wa-foot">
        <button
          onClick={() => {
            toggle(false);
            modal("Test mode");
          }}
        >
          <LockKeyhole size={17} />
          Live mode locked
        </button>
        <a href="/app/whatsapp">
          <Layers size={17} />
          WhatsApp Connect
        </a>
      </div>
    </>
  );
  const issueBar = err && (
    <div role="alert" className="wa-error">
      {err} <button onClick={() => sync()}>Refresh</button> ·{" "}
      <a href="/app/whatsapp">Open Omniqora</a>
    </div>
  );
  const actions = (
    <div className="wa-actions">
      {[0, 1].includes(view) && (
        <button className="wa-btn secondary" onClick={() => guideTo(selected[0])}>
          <BookOpen />
          Setup guide
        </button>
      )}
      {[0, 6].includes(view) && (
        <button className="wa-btn" disabled={!can} onClick={() => modal("Run tests")}>
          <Play />
          Run tests
        </button>
      )}
      {view === 7 && (
        <button
          className="wa-btn"
          disabled={!can}
          onClick={() => {
            guideBrand(selected[0].name);
            modal("Simulate failure");
          }}
        >
          <FlaskConical />
          Simulate failure
        </button>
      )}
    </div>
  );
  const rows = selected.filter((b) => match(b.name, b.scope) && fits(status(b, s).label));
  const metrics: [string, string | number, LucideIcon, number, string][] = [
    ["Brands", selected.length, Building2, 0, "blue"],
    ["Open tasks", items.filter((t) => t.status !== "Done").length, ClipboardCheck, 1, "amber"],
    ["Message flows", flows.length, Workflow, 3, "violet"],
    [
      "Tests passed",
      Object.values(s.results).length ? checks.filter((c) => s.results[c.key]?.pass).length : 0,
      CircleCheck,
      6,
      "green",
    ],
  ];
  const taskRows = items.filter(
    (t) =>
      (filter === "Open tasks" ? t.status !== "Done" : fits(t.status)) &&
      (role === "All roles" || role === t.assignee),
  );
  const flowRows = flows.filter(
    ({ b, f }) =>
      view === 3 ||
      (view === 2 && fits(values(b, "chat", f[0], "New"))) ||
      (view === 4 && f[0] !== "Transfer request" && fits(values(b, "template", f[0], "Draft"))),
  );
  const log = (view === 7 ? s.failures : s.history).filter(
    (x) => brand === all || x.brand === "all" || x.brand === selected[0]?.id,
  );
  function taskPermission(id: string) {
    return write || (can && ["link", "qa"].includes(id));
  }
  const taskControls = (b: Brand, t: typeof active) => (
    <div className="wa-actions">
      <Pick
        label={"Role for " + t.name}
        items={roles}
        disabled={!write}
        value={t.assignee}
        set={(v) => sync("role", b, t.id, v)}
      />
      <Pick
        label={"Status for " + t.name}
        items={taskStates}
        disabled={!taskPermission(t.id)}
        value={t.status}
        set={(v) => sync("task", b, t.id, v)}
      />
    </div>
  );
  const blank = <p className="wa-empty">No matching records. Change the filters to see more.</p>;
  const heading = (b: Brand) => (
    <div className="wa-brand">
      <Logo b={b} />
      <div>
        <h3>{b.name}</h3>
        <p>{b.scope}</p>
      </div>
    </div>
  );
  return (
    <div className={"wa-shell" + (compact ? " wa-compact" : "")}>
      <aside>{sidebar}</aside>
      <dialog className="wa-drawer" ref={drawer} onCancel={() => toggle(false)}>
        <button aria-label="Close navigation" className="wa-close" onClick={() => toggle(false)}>
          <X />
        </button>
        {sidebar}
      </dialog>
      <div className="wa-body">
        <header>
          <button
            aria-label="Toggle navigation"
            onClick={() =>
              window.matchMedia("(max-width: 940px)").matches ? toggle(true) : collapse(!compact)
            }
          >
            <PanelLeft size={20} />
          </button>
          <span className="wa-crumb">
            <a href="/app/whatsapp">Omniqora</a>
            <ChevronRight size={14} />
          </span>
          <button onClick={() => go(0, all)}>WhatsApp</button>
          <ChevronRight size={14} />
          <strong>{nav[view][0]}</strong>
          <button
            className="wa-test"
            onClick={() => {
              toggle(false);
              modal("Test mode");
            }}
          >
            <FlaskConical size={16} />
            Test mode
          </button>
          <button
            hidden={data?.temporary}
            className="wa-refresh"
            title="Refresh workspace"
            aria-label="Refresh workspace"
            disabled={busy}
            onClick={() => sync()}
          >
            <RefreshCw size={18} className={busy ? "spin" : ""} />
          </button>
          <button
            className="wa-user"
            aria-label="Workspace details"
            onClick={() => modal("Workspace")}
          >
            {data?.name
              .split(" ")
              .map((n) => n[0])
              .join("")
              .slice(0, 2)
              .toUpperCase() || "O"}
          </button>
        </header>
        <main>
          {issueBar}
          {data?.temporary && (
            <Notice>
              Practice session · Changes last until you leave this page. Shared storage is pending.{" "}
              <a
                href="https://omniqora-ai.amersaleem.chatgpt.site/whatsapp"
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                Open the owner’s saved tracker
              </a>
            </Notice>
          )}
          {data?.paused && <Notice>Workspace paused. Your records are read-only.</Notice>}
          {view === 0 ? (
            <>
              <section className="wa-hero">
                <Illustration />
                <div>
                  <h1>WhatsApp hub</h1>
                  <p>Manage Meta setup, messaging and tests across your brands.</p>
                  {actions}
                </div>
              </section>
              <div className="wa-metrics">
                {metrics.map(([label, num, I, n, color]) => (
                  <button
                    key={label}
                    onClick={() => {
                      go(n, all);
                      if (n === 0) document.getElementById("readiness")?.scrollIntoView();
                      if (n === 1) choose("Open tasks");
                    }}
                  >
                    <span className={"wa-icon " + color}>
                      <I size={22} />
                    </span>
                    <span>
                      {label}
                      <strong>
                        {num}
                        {n === 6 && <small> / {checks.length}</small>}
                      </strong>
                    </span>
                  </button>
                ))}
              </div>
              <section className="wa-panel">
                <div className="wa-ph">
                  <h2 id="readiness">Brand readiness</h2>
                  {tools}
                </div>
                <div className="wa-row wa-head">
                  <span>Brand</span>
                  <span>Setup progress</span>
                  <span>Phone number</span>
                  <span>Business account</span>
                  <span>Status</span>
                  <span />
                </div>
                {rows.map((b) => {
                  const a = status(b, s),
                    pct = Math.round((100 * a.count) / a.total);
                  return (
                    <button className="wa-row" key={b.id} onClick={() => go(1, b.name)}>
                      {heading(b)}
                      <div
                        className="wa-progress"
                        title={a.count + " of " + a.total + " steps reviewed"}
                      >
                        <div>
                          <i style={{ width: pct + "%" }} />
                        </div>
                        <span>{pct}%</span>
                      </div>
                      <span className="wa-phone">
                        <Smartphone size={16} />
                        {a.phone}
                      </span>
                      <span className="wa-account">
                        {a.waba === "Checked" ? <CircleCheck size={16} /> : <Clock3 size={16} />}
                        {a.waba}
                      </span>
                      <span className="wa-status">
                        <Badge>{a.label}</Badge>
                      </span>
                      <ChevronRight size={18} />
                    </button>
                  );
                })}
                {!rows.length && blank}
              </section>
              <div className="wa-duo">
                <section className="wa-panel">
                  <div className="wa-ph">
                    <h2>Next steps</h2>
                    <button onClick={() => go(1)}>View tasks</button>
                  </div>
                  {selected.map((b) => {
                    const t = checklist(b, s).find((t) => t.status !== "Done");
                    return (
                      t && (
                        <button key={b.id} className="wa-next" onClick={() => guideTo(b)}>
                          <Logo b={b} />
                          <span>
                            {t.name}
                            <small>
                              {b.name} · {t.assignee}
                            </small>
                          </span>
                          <ChevronRight size={17} />
                        </button>
                      )
                    );
                  })}
                </section>
                <section className="wa-panel">
                  <div className="wa-ph">
                    <h2>Live approvals</h2>
                    <button onClick={() => go(8)}>View details</button>
                  </div>
                  {approvals.map((a) => (
                    <div className="wa-next" key={a}>
                      <LockKeyhole size={17} />
                      {a}
                      <Badge>Pending</Badge>
                    </div>
                  ))}
                </section>
              </div>
            </>
          ) : (
            <>
              <div className="wa-title">
                <div>
                  <h1>{brand === all ? nav[view][0] : brand}</h1>
                  <p>{desc[view]}</p>
                </div>
                {actions}
              </div>
              <div className="wa-bar">
                {tools}
                {brand !== all && (
                  <button className="wa-link" onClick={() => go(view, all)}>
                    Clear brand
                  </button>
                )}
              </div>
              {brand !== all && (
                <div className="wa-local">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <button key={n} onClick={() => go(n)} aria-pressed={view === n}>
                      {nav[n][0]}
                    </button>
                  ))}
                </div>
              )}
              {brand !== all && <Notice>{selected[0].boundary}</Notice>}
              {view === 1 && (
                <>
                  <Notice>
                    Progress includes documented pilot steps. Confirm Meta records separately. A
                    completed checklist never unlocks live mode.
                  </Notice>
                  {selected.map((b) => {
                    const list = taskRows.filter((t) => t.b === b);
                    return list.length ? (
                      <section key={b.id} className="wa-panel">
                        <div className="wa-ph">
                          {heading(b)}
                          <Badge>{status(b, s).label}</Badge>
                        </div>
                        {list.map((t) => (
                          <div key={t.id} className="wa-line">
                            <button
                              onClick={() =>
                                guideTo(
                                  b,
                                  checklist(b, s).findIndex((x) => x.id === t.id),
                                )
                              }
                              className="wa-task"
                            >
                              {t.status === "Done" ? (
                                <CircleCheck color="#07825e" size={20} />
                              ) : (
                                <BookOpen size={19} />
                              )}
                              <span>
                                <b>{t.name}</b>
                                <p>{t.info}</p>
                              </span>
                            </button>
                            {taskControls(b, t)}
                          </div>
                        ))}
                      </section>
                    ) : null;
                  })}
                  {!taskRows.length && blank}
                </>
              )}
              {view >= 2 && view <= 4 && (
                <>
                  {view === 2 && (
                    <Notice>
                      Sample conversations only. Updating a support status never sends a reply or
                      places a call.
                    </Notice>
                  )}
                  {view === 4 && (
                    <Notice>
                      English (UK) · Manual status register. Approval is recorded for tracking only.
                      Sending stays locked.
                    </Notice>
                  )}
                  <div className="wa-grid">
                    {flowRows.map(({ b, f, destination }) => (
                      <section className="wa-panel wa-card" key={b.id + f[0]}>
                        {heading(b)}
                        <h2>{f[0]}</h2>
                        {view === 2 ? (
                          <>
                            <small>Sample inbound query</small>
                            <div className="wa-in">{f[1]}</div>
                            <small>Unsent support draft</small>
                            <div className="wa-out">{f[2]}</div>
                            <div className="wa-between">
                              Support status
                              <Pick
                                label="Support status"
                                value={values(b, "chat", f[0], "New")}
                                items={chats}
                                disabled={!can}
                                set={(v) => sync("chat", b, f[0], v)}
                              />
                            </div>
                          </>
                        ) : view === 3 ? (
                          <>
                            <p>“{f[1]}”</p>
                            <ol>
                              {f.slice(3).map((x) => (
                                <li key={x}>{x}</li>
                              ))}
                            </ol>
                            <div className="wa-url">
                              <Link2 size={16} />
                              {f[0] === "Payment link" ? (
                                "Single-use link from brand checkout only"
                              ) : destination ? (
                                <a
                                  href={destination}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline"
                                >
                                  {destination}
                                </a>
                              ) : (
                                "Link-free support only. Transfers stay on the website or app."
                              )}
                            </div>
                            <button
                              className="wa-link"
                              disabled={!can}
                              onClick={async () => {
                                if (await test(b, b.id + "." + f[0])) go(6, b.name);
                              }}
                            >
                              <Play size={15} />
                              Test this flow
                            </button>
                          </>
                        ) : (
                          <>
                            <code>
                              {b.id}_{f[0].toLowerCase().replaceAll(" ", "_")} · en_GB
                            </code>
                            <div className="wa-out">{f[2]}</div>
                            <div className="wa-between">
                              Meta status
                              <Pick
                                label="Template status"
                                items={templates}
                                value={values(b, "template", f[0], "Draft")}
                                disabled={!write}
                                set={(v) => sync("template", b, f[0], v)}
                              />
                            </div>
                          </>
                        )}
                      </section>
                    ))}
                  </div>
                  {!flowRows.length && blank}
                </>
              )}
              {view === 5 && (
                <>
                  <Notice>
                    These are documented routes. No provider connection is active here. Each sender
                    must have one authorised callback owner.
                  </Notice>
                  <div className="wa-grid">
                    {selected.map((b) => (
                      <section className="wa-panel wa-card" key={b.id}>
                        {heading(b)}
                        <Badge>Test only</Badge>
                        <b>{b.owner}</b>
                        <code>{b.callback}</code>
                        <p>{b.specific}</p>
                        <small>Expected receipt</small>
                        <code>
                          {b.id} · {b.event}
                        </code>
                        <p>{b.boundary}</p>
                        <button
                          className="wa-btn secondary"
                          disabled={!can}
                          onClick={() => sync("probe", b, "all")}
                        >
                          Test service API
                        </button>
                        <p role="status">{apiReport(b)}</p>
                        <button className="wa-link" onClick={() => guideTo(b, 8)}>
                          Review connection
                        </button>
                      </section>
                    ))}
                  </div>
                </>
              )}
              {view === 6 && (
                <>
                  {selected.map((b) =>
                    apiReport(b) ? (
                      <Notice key={b.id}>
                        {b.name} · {apiReport(b)}
                      </Notice>
                    ) : null,
                  )}
                  <Notice>
                    Simulated inbound event, policy checks and handoff preview. A pass includes
                    correctly blocked requests. Provider delivery and settlement remain untested.
                  </Notice>
                  {selected.map((b) => {
                    const list = checks.filter((c) => c.b === b && fits(result(c.key)));
                    return list.length ? (
                      <section className="wa-panel" key={b.id}>
                        <div className="wa-ph">
                          {heading(b)}
                          <button disabled={!can} onClick={() => test(b)}>
                            Run brand suite
                          </button>
                        </div>
                        {list.map((c) => {
                          const r = s.results[c.key];
                          return (
                            <div className="wa-line" key={c.key}>
                              <div>
                                <b>{c.title}</b>
                                <p>Expected · {c.expected}</p>
                                {r && (
                                  <p>
                                    Observed · {r.actual} · {stamp(r.at)}
                                  </p>
                                )}
                              </div>
                              <div className="wa-actions">
                                <Badge>{result(c.key)}</Badge>
                                <button
                                  className="wa-btn secondary"
                                  disabled={!can}
                                  onClick={() => test(b, c.key)}
                                >
                                  <Play />
                                  {r ? "Retest" : "Run"}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </section>
                    ) : null;
                  })}
                  {!checks.some((c) => fits(result(c.key))) && blank}
                </>
              )}
              {(view === 7 || view === 9) && (
                <section className="wa-panel">
                  {log.length ? (
                    log.map((x, i) => (
                      <div key={i} className="wa-line">
                        <div>
                          <b>
                            {x.brand === "all" ? all : find(x.brand)?.name}
                            {"title" in x ? " · " + x.title : ""}
                          </b>
                          <p>{x.detail}</p>
                        </div>
                        <small>{stamp(x.at)} UK</small>
                      </div>
                    ))
                  ) : (
                    <div className="wa-empty">
                      {view === 7
                        ? "No failures logged. Failed checks and simulated incidents will appear here."
                        : "No activity yet. Run a test or update a setup task to get started."}
                    </div>
                  )}
                </section>
              )}
              {view === 8 && (
                <>
                  <section className="wa-panel">
                    <div className="wa-ph">
                      <h2>Separate approvals required</h2>
                      <LockKeyhole size={19} />
                    </div>
                    {approvals.map((x) => (
                      <div key={x} className="wa-next">
                        {x}
                        <Badge>Pending</Badge>
                      </div>
                    ))}
                  </section>
                  <Notice>
                    Only administrators can change vault locations. Keep all identifiers in the
                    authorised asset register. MoneyBridge never supports payments or transfers
                    through WhatsApp.
                  </Notice>
                  <div className="wa-grid">
                    {selected.map((b) => (
                      <section className="wa-panel wa-card" key={b.id}>
                        {heading(b)}
                        {keys.map((k) => (
                          <label className="wa-field" key={k}>
                            {k}
                            <Pick
                              label={k}
                              items={locations}
                              disabled={!write}
                              value={values(b, "vault", k, locations[0])}
                              set={(v) => sync("vault", b, k, v)}
                            />
                          </label>
                        ))}
                      </section>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </main>
      </div>
      {note && !dialog && (
        <div className="wa-toast" role="status">
          <Check size={18} />
          {note}
        </div>
      )}
      <dialog className="wa-dialog" ref={pop} aria-label={dialog} onCancel={() => modal("")}>
        <div className="wa-ph">
          <h2>{dialog}</h2>
          <button aria-label="Close" onClick={() => modal("")}>
            <X size={20} />
          </button>
        </div>
        <div className="wa-inner">
          {issueBar}
          {dialog === "Setup guide" && (
            <>
              <Pick
                label="Setup brand"
                items={brandOptions.slice(1)}
                value={guide}
                set={(x) => guideTo(brands.find((b) => b.name === x)!)}
              />
              <small>Step {step + 1} of 12</small>
              <progress value={step + 1} max={12} />
              <h2>{active.name}</h2>
              <p>{active.info}</p>
              {taskControls(current, active)}
              {active.id === "qa" && (
                <button className="wa-link" onClick={() => go(6, current.name)}>
                  Go to tests
                </button>
              )}
              {!taskPermission(active.id) && <p>Administrator review required for this step.</p>}
              <div className="wa-between">
                <button
                  className="wa-btn secondary"
                  disabled={!step}
                  onClick={() => next(step - 1)}
                >
                  Previous
                </button>
                <button
                  className="wa-btn"
                  onClick={() => (step === 11 ? go(1, guide) : next(step + 1))}
                >
                  {step === 11 ? "View checklist" : "Next step"}
                </button>
              </div>
            </>
          )}
          {dialog === "Run tests" && (
            <>
              <p>
                Run {checks.length} simulated checks for {brand === all ? "all five brands" : brand}
                . Results are saved in the test centre. No messages, bookings or payments will be
                made.
              </p>
              <div className="wa-actions">
                <button
                  className="wa-btn"
                  disabled={!can}
                  onClick={async () => {
                    if (await test(brand === all ? undefined : selected[0])) go(6);
                  }}
                >
                  <Play />
                  Run {checks.length} tests
                </button>
                <button className="wa-btn secondary" onClick={() => go(6)}>
                  Choose cases
                </button>
              </div>
            </>
          )}
          {dialog === "Simulate failure" && (
            <>
              <Pick
                label="Incident brand"
                items={brandOptions.slice(1)}
                value={guide}
                set={guideBrand}
              />
              <Pick
                label="Incident type"
                items={[
                  "Webhook timeout",
                  "Account mismatch",
                  "Duplicate receipt",
                  "Failed handoff",
                  "Missing opt-in",
                ]}
                value={incident}
                set={issue}
              />
              <button
                className="wa-btn"
                disabled={!can}
                onClick={async () => {
                  if (await sync("incident", current, "simulate", incident)) go(7, current.name);
                }}
              >
                Log simulation
              </button>
            </>
          )}
          {dialog === "Channels" && (
            <>
              <button className="wa-link" onClick={() => go(0, all)}>
                <WA />
                WhatsApp workspace
              </button>
              <a className="wa-link" href="/app/whatsapp">
                Open WhatsApp Connect
              </a>
            </>
          )}
          {dialog === "Workspace" && (
            <>
              <h3>{data?.name}</h3>
              <p>
                {data?.workspace} · {data?.role}
              </p>
              <a className="wa-link" href="/app/whatsapp">
                Return to WhatsApp Connect
              </a>
            </>
          )}
          {dialog === "Test mode" && (
            <>
              <p>
                Only sample conversations and simulated events are available. Live activation,
                external messaging, calls, orders, bookings, dispatch and payments need separate
                approval.
              </p>
              <button className="wa-btn" onClick={() => go(8)}>
                Review approvals
              </button>
            </>
          )}
          {note && <small role="status">{note}</small>}
        </div>
      </dialog>
    </div>
  );
}
