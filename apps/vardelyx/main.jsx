import { Connections, secureOrigin } from "./connections.jsx";
import { FieldLog } from "./finance.jsx";
import { onPause, native } from "./bridge";
import { Navigation, Priorities, Analysis, Handover } from "./work.jsx";
import { filterJobs } from "./work.js";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import QRCode from "qrcode";
import { scan, locate } from "./sensors";
import { usePatrol, Outbox, PatrolLog } from "./patrol-ui";
import "./style.css";
const env = import.meta.env;
const db =
  env.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY
    ? createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: false, detectSessionInUrl: false },
      })
    : null;
const uuid = () => crypto.randomUUID();
const when = (d) =>
  new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
const short = (id) => id.slice(0, 8);
async function read(p) {
  const { data, error, status } = await p;
  if (error) {
    if (status === 0 || status >= 500)
      throw new TypeError("Service unavailable. Reconnect to refresh.");
    throw error;
  }
  return data;
}
// PostgREST caps can be lower than the application guard. Avoid silent partial totals.
function complete(query) {
  return query.then((result) => {
    if (!result.error && (!Array.isArray(result.data) || result.count !== result.data.length))
      throw Error("Incomplete workspace list. Check API row limits and refresh.");
    return result;
  });
}
const rpc = (name, args) => read(db.rpc("vx_" + name, args));
function Brand() {
  return (
    <strong className="word">
      <svg width="35" height="36" viewBox="0 0 36 36" aria-hidden="true">
        <path fill="#71eee2" d="M1 3h9l8 17 8-17h9L18 35Z" />
        <path fill="#a8a4ff" d="M14 3h8l-4 9Z" />
      </svg>
      Vardelyx
    </strong>
  );
}
function Field({ label, name, options, ...props }) {
  return (
    <label>
      {label}
      {options ? (
        <select required name={name} {...props}>
          <option value="">Select…</option>
          {options.map((o) => {
            const [id, title] = Array.isArray(o) ? o : [o, o];
            return (
              <option key={id} value={id}>
                {title}
              </option>
            );
          })}
        </select>
      ) : (
        <input required name={name} {...props} />
      )}
    </label>
  );
}
function App() {
  const [user, set] = useState(null),
    [tenants, list] = useState([]),
    [tenant, choose] = useState(""),
    [err, error] = useState("");
  useEffect(() => {
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((e, s) => {
      set(s?.user || null);
      if (!s) {
        list([]);
        choose("");
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  async function login(e) {
    e.preventDefault();
    error("");
    try {
      const { user } = await read(
        db.auth.signInWithPassword(Object.fromEntries(new FormData(e.currentTarget))),
      );
      const rows = await read(
        db.from("tenant_members").select("tenant_id,role,tenants(name)").eq("user_id", user.id),
      );
      const active = await read(
        db
          .from("tenant_products")
          .select("tenant_id")
          .eq("product_key", "aegis-command")
          .eq("status", "active"),
      );
      const enabled = rows.filter((m) => active.some((a) => a.tenant_id === m.tenant_id));
      if (!enabled.length) throw Error("No active security workspace. Contact your administrator.");
      list(enabled);
      if (enabled.length === 1) choose(enabled[0].tenant_id);
    } catch (ex) {
      await db.auth.signOut({ scope: "local" });
      error(ex.message);
    }
  }
  return (
    <>
      <header>
        <Brand />
        {user && (
          <>
            <select aria-label="Workspace" value={tenant} onChange={(e) => choose(e.target.value)}>
              <option value="">Choose workspace</option>
              {tenants.map((m) => (
                <option value={m.tenant_id} key={m.tenant_id}>
                  {m.tenants?.name || short(m.tenant_id)}
                </option>
              ))}
            </select>
            <button onClick={() => db.auth.signOut({ scope: "local" })}>Sign out</button>
          </>
        )}
      </header>
      {!user ? (
        <main className="login">
          <section>
            <small>SECURITY OPERATIONS</small>
            <h1>
              Every post.
              <br />
              Every shift.
            </h1>
            <p>Plan cover, verify patrols and hand over site responsibilities in one place.</p>
          </section>
          <form onSubmit={login}>
            <h2>Staff sign in</h2>
            <Field label="Work email" name="email" type="email" autoComplete="username" />
            <Field
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
            />
            <button disabled={!db}>Continue</button>
            <p role="alert">{!db ? "Omniqora connection not configured." : err}</p>
          </form>
        </main>
      ) : tenant ? (
        <Desk
          key={user.id + tenant}
          t={tenant}
          user={user.id}
          role={tenants.find((m) => m.tenant_id === tenant).role}
        />
      ) : (
        <main>Select an active workspace above.</main>
      )}
    </>
  );
}
function Desk({ t, user, role }) {
  const admin = ["owner", "admin"].includes(role);
  const [search, find] = useState(""),
    [filter, selectFilter] = useState("All");
  const [tab, page] = useState(role === "agent" ? "My shift" : "Live ops"),
    [data, set] = useState(null),
    [error, fail] = useState(""),
    [info, say] = useState(""),
    [busy, lock] = useState(false),
    [tracking, track] = useState(""),
    [code, show] = useState(null),
    [scanning, display] = useState("");
  const [offline, disconnect] = useState(!navigator.onLine);
  const canPatrol = admin || role === "agent";
  const patrol = usePatrol(db, t, user, data?.devices, refresh, canPatrol);
  function disconnected() {
    track("");
    show(null);
    disconnect(true);
    page("My shift");
  }
  const camera = useRef(),
    control = useRef(),
    serial = useRef(0);
  async function refresh() {
    const seq = ++serial.current;
    if (!navigator.onLine) {
      disconnected();
      return;
    }
    try {
      const query = (name, cols = "*") => db.from(name).select(cols).eq("tenant_id", t);
      const [
        ops,
        slots,
        cps,
        points,
        fixes,
        jobs,
        devices,
        recent,
        awaiting,
        handovers,
        rates,
        staff,
      ] = await Promise.all(
        [
          complete(
            db
              .from("aegis_operations")
              .select("*", { count: "exact" })
              .eq("tenant_id", t)
              .order("updated_at", { ascending: false }),
          ),
          complete(
            db
              .from("vx_attendance")
              .select("*", { count: "exact" })
              .eq("tenant_id", t)
              .order("starts", { ascending: false }),
          ),
          query("aegis_checkpoints").eq("status", "active"),
          query("vx_points", "checkpoint_id,method,radius,one_use"),
          query("vx_fixes").order("logged", { ascending: false }).limit(250),
          query("vx_jobs").order("due"),
          query("vx_devices").order("enrolled", { ascending: false }),
          query("vx_patrol_receipts").order("received", { ascending: false }).limit(250),
          query("vx_patrol_receipts")
            .eq("result", "review")
            .is("decision", null)
            .order("received", { ascending: false }),
          query("aegis_handovers").order("updated_at", { ascending: false }),
          admin
            ? complete(
                db
                  .from("vx_current_rates")
                  .select("*", { count: "exact" })
                  .eq("tenant_id", t)
                  .order("revision", { ascending: false }),
              )
            : Promise.resolve({ data: [] }),
          admin
            ? query("tenant_members", "user_id,role").in("role", ["owner", "admin", "agent"])
            : Promise.resolve({ data: [] }),
        ].map(read),
      );
      if (
        seq === serial.current &&
        [ops, slots, cps, points, jobs, staff, devices, awaiting, handovers, rates].some(
          (batch) => batch.length >= 1000,
        )
      )
        throw Error("Workspace exceeds the pilot limit. Use the Omniqora record register.");
      if (seq === serial.current) {
        const receipts = Array.from(
          new Map([...awaiting, ...recent].map((r) => [r.officer + r.request_id, r])).values(),
        ).sort((a, b) => Date.parse(b.received) - Date.parse(a.received));
        disconnect(false);
        set({
          ops,
          slots,
          cps,
          points,
          fixes,
          jobs,
          staff,
          devices,
          receipts,
          handovers,
          rates,
          time: new Date(),
        });
      }
    } catch (e) {
      if (seq === serial.current) {
        if (
          !navigator.onLine ||
          e instanceof TypeError ||
          (!e.code && /fetch|network|load failed|timeout/i.test(e.message))
        ) {
          disconnected();
          return;
        }
        control.current?.abort();
        show(null);
        set(null);
        track("");
        fail(e.message);
      }
    }
  }
  useEffect(() => {
    refresh();
    const detach = onPause(() => {
      control.current?.abort();
      track("");
      show(null);
    });
    const lost = () => {
      serial.current++;
      disconnected();
    };
    const hidden = () => {
      if (document.hidden) control.current?.abort();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("offline", lost);
    window.addEventListener("online", refresh);
    const timer = setInterval(refresh, 15000);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      detach?.();
      window.removeEventListener("offline", lost);
      window.removeEventListener("online", refresh);
      clearInterval(timer);
      control.current?.abort();
      serial.current++;
    };
  }, []);
  async function run(fn, msg = "Saved") {
    if (busy) return;
    lock(true);
    fail("");
    say("");
    try {
      await fn();
      say(msg);
      if (msg) await refresh();
    } catch (e) {
      fail(e.message || "Action failed. Check permissions and retry.");
    } finally {
      lock(false);
    }
  }
  function form(fn) {
    return (e) => {
      e.preventDefault();
      const f = e.currentTarget,
        v = Object.fromEntries(new FormData(f));
      run(async () => {
        await fn(v);
        f.reset();
      });
    };
  }
  async function sharePosition(op, signal) {
    const fix = await locate();
    signal.throwIfAborted();
    return rpc("record", { t, op, cp: null, tag: null, ...fix, req: uuid() });
  }
  useEffect(() => {
    if (!tracking) return;
    const controller = new AbortController();
    async function tick() {
      try {
        if (document.visibilityState !== "visible") throw Error("Sharing stopped in background");
        await sharePosition(tracking, controller.signal);
        refresh();
      } catch (e) {
        if (!controller.signal.aborted) {
          track("");
          fail(e.message);
        }
      }
    }
    const stop = () => {
      if (document.hidden) {
        controller.abort();
        track("");
      }
    };
    document.addEventListener("visibilitychange", stop);
    tick();
    const timer = setInterval(tick, 60000);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", stop);
    };
  }, [tracking]);
  async function verify(op, cp, mode, slot, start) {
    const c = (control.current = new AbortController());
    display(mode);
    const timer = setTimeout(() => c.abort(), 45000);
    try {
      const tag = await scan(mode, c.signal, camera.current);
      if (document.hidden) c.abort();
      c.signal.throwIfAborted();
      const fix = await locate();
      if (document.hidden) c.abort();
      c.signal.throwIfAborted();
      await patrol.capture({
        op,
        cp,
        method: mode,
        tag,
        fix,
        offline: offline || !navigator.onLine,
        starts: Math.max(
          Date.parse(patrol.current.approved),
          Date.parse(start.recorded_at),
          Date.parse(slot.starts),
        ),
        ends: Date.parse(slot.ends),
        signal: c.signal,
      });
    } finally {
      c.abort();
      clearTimeout(timer);
      display("");
    }
  }
  const status = (
    <>
      <div role="alert">{error}</div>
      <div role="status">{busy ? "Working…" : info}</div>
    </>
  );
  if (!data)
    return (
      <main>
        {status}
        {offline && (
          <p role="alert">
            Connect to load an authorised shift. Saved scans remain on this device.
          </p>
        )}
        <button
          onClick={() => {
            fail("");
            refresh();
          }}
        >
          Refresh workspace
        </button>
      </main>
    );
  const { ops, slots, cps, points, fixes, jobs, staff, time } = data;
  const sites = ops
    .filter((o) => o.kind === "site" && o.status === "active")
    .map((o) => [o.id, o.title]);
  const members = staff.map((o) => [o.user_id, o.role + " · " + o.user_id]);
  const rows = slots
    .map((s) => {
      const op = ops.find((o) => o.id === s.operation_id);
      if (!op) return null;
      const start = s.clock_in && { recorded_at: s.clock_in },
        end = s.clock_out && { recorded_at: s.clock_out };
      return {
        s,
        op,
        start,
        end,
        on: start && !end,
        fix: fixes.find((f) => f.operation_id === op.id),
      };
    })
    .filter(Boolean);
  const active = rows.filter((r) => r.on),
    late = rows.filter(
      ({ s, start, op }) =>
        !start && new Date(s.starts) < time && ["active", "scheduled"].includes(op.status),
    );
  const update = (op, status) =>
    read(
      db
        .from("aegis_operations")
        .update({ status, revision: op.revision + 1 })
        .eq("tenant_id", t)
        .eq("id", op.id)
        .eq("revision", op.revision)
        .select()
        .single(),
    );
  function field(op, kind, note = "") {
    return read(
      db
        .from("aegis_field_events")
        .insert({ tenant_id: t, operation_id: op.id, kind, note, request_id: uuid() }),
    );
  }
  const scope = (
    <>
      <Field name="s" label="Site" options={sites} />
      <Field name="u" label="Assigned member" options={members} />
    </>
  );
  const nav = [
    "Live ops",
    "Roster",
    "My shift",
    ...(canPatrol ? ["Patrol log"] : []),
    "Facilities",
    ...(canPatrol ? ["Handover"] : []),
    ...(admin ? ["Analysis", "Sites & tags"] : []),
    "Records",
  ];
  const work = filterJobs(jobs, user, filter, search, time);
  function go(n) {
    page(n);
    say("");
    fail("");
    show(null);
    control.current?.abort();
    window.scrollTo(0, 0);
  }
  return (
    <main className="workspace">
      <Navigation nav={nav.filter((n) => !offline || n === "My shift")} tab={tab} go={go} />
      <div className="surface">
        <div className="bar">
          <h1>{tab}</h1>
          <small>
            {role} · Updated {time.toLocaleTimeString("en-GB")}
          </small>
        </div>
        {status}
        {offline && (
          <aside role="alert">
            Offline · Last known shift only. Scans wait on this device. Reconnect for attendance,
            welfare and incidents. Use the site escalation procedure for urgent concerns.{" "}
            <button onClick={refresh}>Reconnect</button>
          </aside>
        )}
        {canPatrol && (tab === "My shift" || tab === "Patrol log") && (
          <Outbox
            patrol={patrol}
            offline={offline}
            register={() =>
              run(() => patrol.enrol((args) => rpc("enrol", args)), "Device submitted for approval")
            }
          />
        )}
        {tracking && <button onClick={() => track("")}>Stop sharing location</button>}
        <video muted playsInline ref={camera} hidden={scanning !== "QR"} />
        {scanning && (
          <button onClick={() => control.current.abort()}>Cancel {scanning} check</button>
        )}
        <fieldset disabled={busy}>
          {tab === "Analysis" && admin && (
            <Analysis {...{ data, rows, rpc, t, form, run, user, go, read, db }} />
          )}
          {tab === "Handover" && canPatrol && (
            <Handover
              {...{ data, sites, members, user, form, admin }}
              save={(v) =>
                read(db.from("aegis_handovers").insert({ ...v, tenant_id: t, request_id: uuid() }))
              }
              transition={(h, v) =>
                read(
                  db
                    .from("aegis_handovers")
                    .update({ ...v, revision: h.revision + 1 })
                    .eq("tenant_id", t)
                    .eq("id", h.id)
                    .eq("revision", h.revision)
                    .select()
                    .single(),
                )
              }
            />
          )}
          {tab === "Patrol log" && <PatrolLog {...{ data, admin, user, run, rpc, t, form }} />}
          {tab === "Live ops" && (
            <>
              <div className="metrics">
                {[
                  [active.length, "On duty"],
                  [late.length, "Missing start"],
                  [
                    jobs.filter((j) => j.stage !== "Done" && new Date(j.due) < time).length,
                    "Overdue jobs",
                  ],
                ].map(([v, k]) => (
                  <section key={k}>
                    <b>{v}</b>
                    {k}
                  </section>
                ))}
              </div>
              {canPatrol && <Priorities {...{ data, late, admin, user }} page={go} />}
              <h2>Shift watch</h2>
              {![...active, ...late].length && (
                <p>No open attendance or missed starts in this view.</p>
              )}
              {[...active, ...late].map(({ op, s, on, fix }) => (
                <article key={op.id}>
                  <h3>{op.title}</h3>
                  <p>
                    {s.service} · {short(s.officer)} ·{" "}
                    {on
                      ? new Date(s.ends) < time
                        ? "Clock-out overdue"
                        : "Clocked in"
                      : "Start missing"}
                  </p>
                  {fix ? (
                    <p>
                      {time - new Date(fix.logged) > 120000 ? "Stale position" : "Latest position"}{" "}
                      · {when(fix.logged)} · {fix.lat.toFixed(5)}, {fix.lon.toFixed(5)} ±
                      {Math.ceil(fix.accuracy)} m
                    </p>
                  ) : (
                    <p>No recent live position</p>
                  )}
                </article>
              ))}
              {canPatrol && (
                <article>
                  <h2>Patrol evidence</h2>
                  <p>
                    {data.receipts.filter((r) => r.result === "review" && !r.decision).length}{" "}
                    awaiting review · {data.receipts.filter((r) => r.result === "rejected").length}{" "}
                    rejected in recent receipts
                  </p>
                  {data.receipts.length > 0 && (
                    <p>
                      Last receipt · {when(data.receipts[0].received)} · {data.receipts[0].result}
                    </p>
                  )}
                  <button onClick={() => page("Patrol log")}>Open patrol log</button>
                </article>
              )}
              {fixes.some((f) => f.checkpoint_id) && (
                <h2>Legacy patrol matches · no device proof</h2>
              )}
              {fixes
                .filter((f) => f.checkpoint_id)
                .slice(0, 12)
                .map((f) => (
                  <article key={f.request_id}>
                    {cps.find((c) => c.id === f.checkpoint_id)?.label || "Checkpoint"} · {f.method}{" "}
                    · {f.distance_m} m · {short(f.officer)} · {when(f.logged)}
                  </article>
                ))}
            </>
          )}
          {tab === "Roster" && admin && (
            <form
              onSubmit={form((v) =>
                rpc("schedule", {
                  ...v,
                  t,
                  a: new Date(v.a).toISOString(),
                  b: new Date(v.b).toISOString(),
                  expiry: new Date(v.expiry).toISOString(),
                  req: uuid(),
                }),
              )}
            >
              <h2>Book a shift</h2>
              {scope}
              <Field name="label" label="Post name" />
              <Field
                name="duty"
                label="Service"
                options={[
                  "Guarding",
                  "Mobile patrol",
                  "Dog patrol",
                  "Close protection",
                  "CCTV",
                  "Door supervision",
                  "Key holding",
                  "Cash and valuables in transit",
                  "Vehicle immobilisation (NI)",
                  "Facilities",
                ]}
              />
              <Field
                name="place"
                label="Venue"
                options={[
                  "School",
                  "Shopping centre",
                  "Commercial building",
                  "Government building",
                  "Residential",
                  "Event",
                  "Other",
                ]}
              />
              <Field name="a" label="Starts · local time" type="datetime-local" />
              <Field name="b" label="Ends · local time" type="datetime-local" />
              <Field
                name="review_ref"
                label="Eligibility check reference"
                minLength={4}
                maxLength={120}
              />
              <Field name="expiry" label="Check valid through · local time" type="datetime-local" />
              <p>
                Record your manual licence and site checks, including handler or safeguarding
                requirements where relevant. Use a reference only. No automatic SIA lookup.
              </p>
              <button>Schedule</button>
            </form>
          )}
          {["Roster", "My shift"].includes(tab) && (
            <>
              {!rows.some(
                (r) => tab === "Roster" || (r.s.officer === user && (!offline || r.on)),
              ) && <p>No scheduled shifts here.</p>}
              {rows
                .filter((r) => tab === "Roster" || (r.s.officer === user && (!offline || r.on)))
                .sort(
                  (a, b) =>
                    Number(!!b.on) - Number(!!a.on) ||
                    Number(!!a.end) - Number(!!b.end) ||
                    Date.parse(a.s.starts) - Date.parse(b.s.starts),
                )
                .map(({ s, op, start, end, on }) => (
                  <article key={op.id}>
                    <small>
                      {op.status} · {s.venue} · {s.service}
                    </small>
                    <h2>{op.title}</h2>
                    <p>
                      {when(s.starts)} – {when(s.ends)} · {short(s.officer)}
                    </p>
                    {start && (
                      <p>
                        In {when(start.recorded_at)}{" "}
                        {end ? " · Out " + when(end.recorded_at) : " · On duty"} ·{" "}
                        {Math.floor(
                          (new Date(end?.recorded_at || time) - new Date(start.recorded_at)) /
                            60000,
                        )}{" "}
                        min
                      </p>
                    )}
                    {admin && tab === "Roster" && (
                      <>
                        {op.status === "scheduled" && (
                          <button onClick={() => run(() => update(op, "active"))}>Activate</button>
                        )}
                        {!on && ["scheduled", "active"].includes(op.status) && (
                          <button
                            onClick={() => run(() => update(op, end ? "completed" : "cancelled"))}
                          >
                            {end ? "Complete" : "Cancel shift"}
                          </button>
                        )}
                      </>
                    )}
                    {tab === "My shift" &&
                      op.status === "active" &&
                      !end &&
                      (!start ? (
                        <button
                          disabled={
                            offline ||
                            Date.now() < Date.parse(s.starts) ||
                            Date.now() >= Date.parse(s.ends)
                          }
                          onClick={() => run(() => field(op, "attendance_in"))}
                        >
                          Clock in
                        </button>
                      ) : (
                        <>
                          <button
                            disabled={offline}
                            onClick={() => run(() => field(op, "welfare_check"))}
                          >
                            Welfare check
                          </button>
                          <button
                            disabled={offline}
                            onClick={() => {
                              if (
                                (patrol.queue?.pending || patrol.queue?.held.length) &&
                                !confirm(
                                  "Scans remain on this device. Clock out now and send outstanding evidence for review later?",
                                )
                              )
                                return;
                              track("");
                              run(() => field(op, "attendance_out"));
                            }}
                          >
                            Clock out
                          </button>
                          <p>
                            Each scan shares one precise position with your supervisor.{" "}
                            {env.VITE_ENABLE_FOREGROUND_SHARING === "true"
                              ? "Optional sharing sends a fix each minute while visible."
                              : ""}
                          </p>
                          {env.VITE_ENABLE_FOREGROUND_SHARING === "true" &&
                            !offline &&
                            !tracking && (
                              <button onClick={() => track(op.id)}>Share live position</button>
                            )}
                          {cps
                            .filter((c) => c.site_id === op.parent_id)
                            .map((c) => {
                              const point = points.find((p) => p.checkpoint_id === c.id);
                              return (
                                point && (
                                  <button
                                    className="scanAction"
                                    key={c.id}
                                    disabled={!patrol.approved || Date.now() >= Date.parse(s.ends)}
                                    onClick={() =>
                                      run(() => verify(op.id, c.id, point.method, s, start), "")
                                    }
                                  >
                                    {point.method} · {c.label}
                                    {point.one_use ? " · Single-use" : ""}
                                  </button>
                                )
                              );
                            })}
                          {!offline && (
                            <form
                              onSubmit={form((v) =>
                                read(
                                  db.from("aegis_operations").insert({
                                    tenant_id: t,
                                    kind: "incident",
                                    area: op.area,
                                    title: v.title,
                                    parent_id: op.id,
                                    status: "open",
                                    request_id: uuid(),
                                  }),
                                ),
                              )}
                            >
                              <Field name="title" label="Incident summary" />
                              <button>Log incident</button>
                            </form>
                          )}
                        </>
                      ))}
                  </article>
                ))}
            </>
          )}
          {tab === "Facilities" && (
            <>
              {admin && (
                <details className="assign">
                  <summary>Assign a work order</summary>
                  <form
                    onSubmit={form((v) =>
                      rpc("job", { ...v, t, days: Number(v.days) || null, req: uuid() }),
                    )}
                  >
                    <h2>Raise work order</h2>
                    {scope}
                    <Field name="label" label="Task and asset reference" />
                    <Field
                      name="cat"
                      label="Service"
                      options={[
                        "Maintenance",
                        "Cleaning",
                        "Security",
                        "Parking",
                        "Reception",
                        "Space",
                        "Asset service",
                      ]}
                    />
                    <Field
                      name="urgency"
                      label="Priority"
                      options={[
                        ["emergency", "Emergency · 4 h"],
                        ["urgent", "Urgent · 24 h"],
                        ["normal", "Normal · 72 h"],
                        ["low", "Low · 168 h"],
                      ]}
                    />
                    <Field
                      name="days"
                      label="Repeat after completion (days)"
                      type="number"
                      min="1"
                      max="3650"
                      required={false}
                    />
                    <button>Assign job</button>
                  </form>
                </details>
              )}
              <section className="filters">
                <label>
                  Find a work order
                  <input
                    type="search"
                    placeholder="Task, category or reference"
                    value={search}
                    onChange={(e) => find(e.target.value)}
                  />
                </label>
                <label>
                  Show
                  <select value={filter} onChange={(e) => selectFilter(e.target.value)}>
                    {["All", "Mine", "Open", "Working", "Overdue", "Done"].map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
              </section>
              <p role="status">
                {work.length} of {jobs.length} work orders · earliest due first
              </p>
              {!work.length && <p>No work orders match this view.</p>}
              <div className="jobGrid">
                {work.map((j) => (
                  <article key={j.id}>
                    <small>
                      {j.priority} · {j.category} · {j.stage} · {short(j.assignee)}
                    </small>
                    <h2>{j.title}</h2>
                    <p>
                      {j.stage !== "Done" && new Date(j.due) < time ? "Overdue" : "Due"}{" "}
                      {when(j.due)}
                    </p>
                    {admin && j.stage === "Open" && (
                      <details>
                        <summary>Reassign work</summary>
                        <form
                          onSubmit={form((v) =>
                            rpc("transfer", { t, j: j.id, expected: j.assignee, ...v }),
                          )}
                        >
                          <Field
                            name="incoming"
                            label="New assignee"
                            options={members.filter(([id]) => id !== j.assignee)}
                          />
                          <Field
                            name="note"
                            label="Reason for change"
                            minLength={4}
                            maxLength={300}
                          />
                          <button>Reassign job</button>
                        </form>
                      </details>
                    )}
                    {j.stage === "Done" ? (
                      <p>
                        {j.evidence} · {when(j.finished)}
                      </p>
                    ) : (
                      <form
                        onSubmit={form((v) =>
                          rpc("progress", { t, j: j.id, expected: j.stage, note: v.note || "" }),
                        )}
                      >
                        {j.stage === "Working" && <Field name="note" label="Completion evidence" />}
                        <button>{j.stage === "Open" ? "Start work" : "Complete job"}</button>
                      </form>
                    )}
                  </article>
                ))}
              </div>
            </>
          )}
          {tab === "Sites & tags" && admin && (
            <>
              <form
                onSubmit={form((v) =>
                  read(
                    db.from("aegis_operations").insert({
                      ...v,
                      tenant_id: t,
                      kind: "site",
                      status: "draft",
                      request_id: uuid(),
                    }),
                  ),
                )}
              >
                <h2>Create site</h2>
                <Field name="title" label="Site name" />
                <Field
                  name="area"
                  label="Operational area"
                  options={[
                    "static-guarding",
                    "close-protection",
                    "access-control",
                    "mobile-patrol",
                    "event-security",
                    "control-room",
                    "retail",
                    "industrial",
                    "residential",
                  ]}
                />
                <button>Create draft</button>
              </form>
              {ops
                .filter((o) => o.kind === "site" && o.status === "draft")
                .map((o) => (
                  <button key={o.id} onClick={() => run(() => update(o, "active"))}>
                    Activate {o.title}
                  </button>
                ))}
              <form
                onSubmit={form(async (v) => {
                  const tag = v.m === "GPS" ? null : uuid();
                  const src = v.m === "QR" ? await QRCode.toDataURL(tag, { width: 320 }) : null;
                  await rpc("register", {
                    ...v,
                    t,
                    x: Number(v.x),
                    y: Number(v.y),
                    r: Number(v.r),
                    tag,
                  });
                  show({ tag, src, label: v.label });
                })}
              >
                <h2>Register checkpoint</h2>
                <Field name="s" label="Site" options={sites} />
                <Field name="label" label="Checkpoint label" />
                <Field
                  name="m"
                  label="Evidence"
                  options={[
                    ["QR", "QR + GPS"],
                    ["NFC", "NFC + GPS"],
                    ["GPS", "GPS only"],
                  ]}
                />
                <Field name="x" label="Latitude" type="number" step="any" min="-90" max="90" />
                <Field name="y" label="Longitude" type="number" step="any" min="-180" max="180" />
                <Field
                  name="r"
                  label="Radius (m)"
                  type="number"
                  min="10"
                  max="300"
                  defaultValue="50"
                />
                <button>Register point</button>
              </form>
              {code && (
                <article>
                  <h2>{code.label}</h2>
                  {code.single && (
                    <p>
                      Single-use · Scan within 10 minutes of issue. Previous static tags are
                      retired.
                    </p>
                  )}
                  {code.src ? (
                    <>
                      <img src={code.src} alt="Checkpoint QR" />
                      <a href={code.src} download="checkpoint.png">
                        Save QR before leaving
                      </a>
                    </>
                  ) : code.tag ? (
                    <>
                      <p>Write a text record now. The tag value is shown only here.</p>
                      <code>{code.tag}</code>
                      {!native && window.NDEFReader ? (
                        <button
                          onClick={() =>
                            run(() => new window.NDEFReader().write(code.tag), "Tag written")
                          }
                        >
                          Write NFC tag
                        </button>
                      ) : (
                        <p>Use an authorised NFC writer for this value.</p>
                      )}
                    </>
                  ) : (
                    <p>GPS only</p>
                  )}
                  <button onClick={() => show(null)}>Dismiss</button>
                </article>
              )}
              {cps.map((c) => (
                <article key={c.id}>
                  {c.label} · {points.find((p) => p.checkpoint_id === c.id)?.method || "Manual"}{" "}
                  {points
                    .filter((p) => p.checkpoint_id === c.id && p.method !== "GPS")
                    .map((p) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          if (
                            p.one_use ||
                            confirm(
                              "Permanently retire the static tag, including unsent scans, and issue a single-use code?",
                            )
                          ) {
                            run(async () => {
                              show(null);
                              const tag = await rpc("issue_pass", { t, cp: c.id });
                              const src =
                                p.method === "QR"
                                  ? await QRCode.toDataURL(tag, { width: 320 })
                                  : null;
                              show({ tag, src, label: c.label, single: true });
                            }, "Single-use code issued above");
                          }
                        }}
                      >
                        {p.one_use ? "Issue single-use code" : "Switch to single-use"}
                      </button>
                    ))}
                  <button
                    onClick={() =>
                      run(() =>
                        read(
                          db
                            .from("aegis_checkpoints")
                            .update({ status: "disabled" })
                            .eq("tenant_id", t)
                            .eq("id", c.id)
                            .select()
                            .single(),
                        ),
                      )
                    }
                  >
                    Disable
                  </button>
                </article>
              ))}
            </>
          )}
          {tab === "Records" && (
            <>
              {admin && <Connections {...{ rpc, t, db }} />}
              <h2>Omniqora workspace</h2>
              <p>
                Open your organisation’s protected workspace for supervisor reviews. Select the same
                tenant after signing in.
              </p>
              {secureOrigin(env.VITE_OMNIQORA_URL) ? (
                Object.entries({
                  "aegis-command": "Control room",
                  "aegis-field": "Field operations",
                  "aegis-records": "Record register",
                  "aegis-custody": "Visitors & custody",
                  "aegis-reports": "Inspections",
                  "aegis-corrective": "Corrective actions",
                  "aegis-handovers": "Handovers",
                  "aegis-orders": "Post orders",
                }).map(([hash, title]) => (
                  <a
                    key={hash}
                    href={new URL("/app/aegis#" + hash, env.VITE_OMNIQORA_URL).href}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {title}
                  </a>
                ))
              ) : (
                <p>Workspace links not configured.</p>
              )}
              <h2>Incident register</h2>
              {ops
                .filter((o) => o.kind === "incident")
                .map((o) => (
                  <article key={o.id}>
                    {o.title} · {o.status} · {when(o.updated_at)}
                  </article>
                ))}
              <FieldLog {...{ rpc, t }} />
            </>
          )}
        </fieldset>
      </div>
    </main>
  );
}
createRoot(document.querySelector("#root")).render(<App />);
