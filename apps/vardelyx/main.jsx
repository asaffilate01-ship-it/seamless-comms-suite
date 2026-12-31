import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import QRCode from "qrcode";
import { scan, locate } from "./sensors";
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
  const { data, error } = await p;
  if (error) throw error;
  return data;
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
  const [tab, page] = useState("Live ops"),
    [data, set] = useState(null),
    [error, fail] = useState(""),
    [info, say] = useState(""),
    [busy, lock] = useState(false),
    [tracking, track] = useState(""),
    [code, show] = useState(null),
    [scanning, display] = useState("");
  const camera = useRef(),
    control = useRef(),
    serial = useRef(0);
  async function refresh() {
    const seq = ++serial.current;
    try {
      const query = (name, cols = "*") => db.from(name).select(cols).eq("tenant_id", t);
      const [ops, slots, events, cps, points, fixes, jobs, staff] = await Promise.all(
        [
          query("aegis_operations").order("updated_at", { ascending: false }),
          query("vx_rota").order("starts", { ascending: false }),
          query("aegis_field_events").order("recorded_at", { ascending: false }),
          query("aegis_checkpoints").eq("status", "active"),
          query("vx_points", "checkpoint_id,method,radius"),
          query("vx_fixes").order("logged", { ascending: false }).limit(250),
          query("vx_jobs").order("due"),
          admin
            ? query("tenant_members", "user_id,role").in("role", ["owner", "admin", "agent"])
            : Promise.resolve({ data: [] }),
        ].map(read),
      );
      if (
        seq === serial.current &&
        [ops, slots, events, cps, points, jobs, staff].some((batch) => batch.length >= 1000)
      )
        throw Error("Workspace exceeds the pilot limit. Use the Omniqora record register.");
      if (seq === serial.current)
        set({ ops, slots, events, cps, points, fixes, jobs, staff, time: new Date() });
    } catch (e) {
      if (seq === serial.current) {
        set(null);
        track("");
        fail(e.message);
      }
    }
  }
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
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
      await refresh();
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
  async function record(op, cp, tag, signal) {
    const fix = await locate();
    signal.throwIfAborted();
    return rpc("record", { t, op, cp, tag, ...fix, req: uuid() });
  }
  useEffect(() => {
    if (!tracking) return;
    const controller = new AbortController();
    async function tick() {
      try {
        if (document.visibilityState !== "visible") throw Error("Sharing stopped in background");
        await record(tracking, null, null, controller.signal);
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
  async function verify(op, cp, mode) {
    const c = (control.current = new AbortController());
    display(mode);
    const timer = setTimeout(() => c.abort(), 45000);
    try {
      const tag = await scan(mode, c.signal, camera.current);
      await record(op, cp, tag, c.signal);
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
  const { ops, slots, events, cps, points, fixes, jobs, staff, time } = data;
  const sites = ops
    .filter((o) => o.kind === "site" && o.status === "active")
    .map((o) => [o.id, o.title]);
  const members = staff.map((o) => [o.user_id, o.role + " · " + o.user_id]);
  const rows = slots
    .map((s) => {
      const op = ops.find((o) => o.id === s.operation_id);
      if (!op) return null;
      const ev = events.filter((e) => e.operation_id === op.id && e.actor === s.officer);
      const start = ev.find((e) => e.kind === "attendance_in"),
        end = ev.find((e) => e.kind === "attendance_out");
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
    "Facilities",
    ...(admin ? ["Sites & tags"] : []),
    "Records",
  ];
  return (
    <main>
      <nav>
        {nav.map((n) => (
          <button
            key={n}
            aria-pressed={n === tab}
            onClick={() => {
              page(n);
              say("");
              fail("");
              show(null);
            }}
          >
            {n}
          </button>
        ))}
      </nav>
      <div className="bar">
        <h1>{tab}</h1>
        <small>
          {role} · Updated {time.toLocaleTimeString("en-GB")}
        </small>
      </div>
      {status}
      {tracking && <button onClick={() => track("")}>Stop sharing location</button>}
      <video muted playsInline ref={camera} hidden={scanning !== "QR"} />
      {scanning && <button onClick={() => control.current.abort()}>Cancel {scanning} check</button>}
      <fieldset disabled={busy}>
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
            <h2>Shift watch</h2>
            {![...active, ...late].length && (
              <p>No open attendance or missed starts in this view.</p>
            )}
            {[...active, ...late].map(({ op, s, on, fix }) => (
              <article key={op.id}>
                <h3>{op.title}</h3>
                <p>
                  {s.service} · {short(s.officer)} · {on ? "Clocked in" : "Start missing"}
                </p>
                {fix ? (
                  <p>
                    {time - new Date(fix.logged) > 120000 ? "Stale position" : "Latest position"} ·{" "}
                    {when(fix.logged)} · {fix.lat.toFixed(5)}, {fix.lon.toFixed(5)} ±
                    {Math.ceil(fix.accuracy)} m
                  </p>
                ) : (
                  <p>No recent position</p>
                )}
              </article>
            ))}
            <h2>Latest patrol matches</h2>
            {fixes
              .filter((f) => f.checkpoint_id)
              .slice(0, 12)
              .map((f) => (
                <article key={f.request_id}>
                  {cps.find((c) => c.id === f.checkpoint_id)?.label || "Checkpoint"} · {f.method} ·{" "}
                  {f.distance_m} m · {short(f.officer)} · {when(f.logged)}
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
            {!rows.some((r) => tab === "Roster" || r.s.officer === user) && (
              <p>No scheduled shifts here.</p>
            )}
            {rows
              .filter((r) => tab === "Roster" || r.s.officer === user)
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
                        (new Date(end?.recorded_at || time) - new Date(start.recorded_at)) / 60000,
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
                      <button onClick={() => run(() => field(op, "attendance_in"))}>
                        Clock in
                      </button>
                    ) : (
                      <>
                        <button onClick={() => run(() => field(op, "welfare_check"))}>
                          Welfare check
                        </button>
                        <button
                          onClick={() => {
                            track("");
                            run(() => field(op, "attendance_out"));
                          }}
                        >
                          Clock out
                        </button>
                        <p>
                          Scans share a precise position. Optional sharing sends a fix each minute
                          while visible. Your supervisor can see these records.
                        </p>
                        {!tracking && (
                          <button onClick={() => track(op.id)}>Share live position</button>
                        )}
                        {cps
                          .filter((c) => c.site_id === op.parent_id)
                          .map((c) => {
                            const point = points.find((p) => p.checkpoint_id === c.id);
                            return (
                              point && (
                                <button
                                  key={c.id}
                                  onClick={() =>
                                    run(
                                      () => verify(op.id, c.id, point.method),
                                      "Patrol match recorded",
                                    )
                                  }
                                >
                                  {point.method} · {c.label}
                                </button>
                              )
                            );
                          })}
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
                      </>
                    ))}
                </article>
              ))}
          </>
        )}
        {tab === "Facilities" && (
          <>
            {admin && (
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
            )}
            {!jobs.length && <p>No work orders.</p>}
            {jobs.map((j) => (
              <article key={j.id}>
                <small>
                  {j.category} · {j.stage} · {short(j.assignee)}
                </small>
                <h2>{j.title}</h2>
                <p>
                  {j.stage !== "Done" && new Date(j.due) < time ? "Overdue" : "Due"} {when(j.due)}
                </p>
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
                    <button
                      onClick={() =>
                        run(() => new window.NDEFReader().write(code.tag), "Tag written")
                      }
                    >
                      Write NFC tag
                    </button>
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
            <h2>Omniqora workspace</h2>
            <p>
              Open your organisation’s protected workspace for supervisor reviews. Select the same
              tenant after signing in.
            </p>
            {env.VITE_OMNIQORA_URL?.startsWith("https://") ? (
              Object.entries({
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
            <h2>Field log</h2>
            <p>Operator reports only. Patrol matches appear separately in Live ops.</p>
            {events.map((e) => (
              <article key={e.id}>
                {e.kind.replaceAll("_", " ")} · {short(e.actor)} · {when(e.recorded_at)}
              </article>
            ))}
          </>
        )}
      </fieldset>
    </main>
  );
}
createRoot(document.querySelector("#root")).render(<App />);
