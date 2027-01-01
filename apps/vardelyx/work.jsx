import { Timesheets } from "./finance.jsx";
import React, { useState } from "react";
import {
  Menu,
  X,
  CalendarDays,
  Radio,
  ScanLine,
  ClipboardList,
  Wrench,
  MapPin,
  BookOpen,
  ChartNoAxesCombined,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { costs, siteBrief } from "./work";
const glyphs = {
  "Live ops": Radio,
  "My shift": ScanLine,
  "Patrol log": ShieldCheck,
  Roster: CalendarDays,
  Facilities: Wrench,
  Records: BookOpen,
  "Sites & tags": MapPin,
  Analysis: ChartNoAxesCombined,
  Handover: ClipboardList,
};
export function Navigation({ nav, tab, go }) {
  const [more, toggle] = useState(false);
  const primary = ["Live ops", "My shift", "Patrol log", "Facilities"];
  const showMenu = nav.some((n) => !primary.includes(n));
  return (
    <nav
      aria-label="Workspace sections"
      className={"sections" + (more ? " expanded" : "") + (nav.length === 1 ? " single" : "")}
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
      }}
    >
      {nav.map((name) => {
        const Icon = glyphs[name];
        return (
          <button
            key={name}
            className={primary.includes(name) ? "primary" : "extra"}
            aria-pressed={tab === name}
            onClick={() => {
              toggle(false);
              go(name);
            }}
          >
            <Icon size={19} aria-hidden="true" />
            {name}
          </button>
        );
      })}
      {showMenu && (
        <button
          className="more"
          aria-expanded={more}
          aria-pressed={!primary.includes(tab)}
          onClick={() => toggle(!more)}
        >
          {more ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
          {more ? "Close" : "More"}
        </button>
      )}
    </nav>
  );
}
const gbp = (n) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(n / 100);
export function Priorities({ data, late, admin, user, page }) {
  const actions = [
    ...(admin
      ? [
          ["Roster", late.length, "Missing starts"],
          [
            "Roster",
            data.slots.filter((s) => s.clock_in && !s.clock_out && new Date(s.ends) < data.time)
              .length,
            "Missing clock-outs",
          ],
          [
            "Analysis",
            data.rates.filter((r) => r.review_id && !r.decision).length,
            "Timesheets awaiting review",
          ],
          [
            "Patrol log",
            data.devices.filter((d) => !d.approved && !d.revoked).length,
            "Device approvals",
          ],
        ]
      : []),
    [
      "Facilities",
      data.jobs.filter((j) => j.stage !== "Done" && j.assignee === user).length,
      "My unfinished jobs",
    ],
    [
      "Records",
      data.ops.filter((o) => o.kind === "incident" && ["review", "open"].includes(o.status)).length,
      "Unresolved incidents",
    ],
    [
      "Patrol log",
      data.receipts.filter((r) => r.result === "review" && !r.decision).length,
      "Evidence reviews",
    ],
  ].filter(([, count]) => count > 0);
  return (
    <section className="priority">
      <div className="bar">
        <h2>Needs attention</h2>
        <small>Received records</small>
      </div>
      {actions.length ? (
        actions.map(([to, count, label]) => (
          <button key={label} onClick={() => page(to)}>
            <b>{count}</b>
            {label}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        ))
      ) : (
        <p>No open exceptions in this view. Unsent checks stay on the device.</p>
      )}
    </section>
  );
}
export function Analysis({ data, rows, rpc, t, form, user, go, read, db, run }) {
  const [review, switchView] = useState(data.rates.some((r) => r.review_id && !r.decision));
  const [site, setSite] = useState("");
  const scope = rows.filter((r) => !site || site === r.op.parent_id);
  const { items, missing, labour, billed } = costs(scope, data.rates);
  const done = data.jobs.filter((j) => j.stage === "Done" && (!site || j.site === site));
  const onTime = done.filter((j) => new Date(j.finished) <= new Date(j.due)).length;
  const measured = items.length > missing;
  const hours = items.reduce((a, b) => a + b.hours, 0);
  return (
    <>
      <label>
        Site filter
        <select value={site} onChange={(e) => setSite(e.target.value)}>
          <option value="">All accessible sites</option>
          {data.ops
            .filter((o) => o.kind === "site")
            .map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
              </option>
            ))}
        </select>
      </label>
      <div role="group" aria-label="Financial workspace" className="financeTabs">
        <button aria-pressed={!review} onClick={() => switchView(false)}>
          Costs & rates
        </button>
        <button aria-pressed={review} onClick={() => switchView(true)}>
          Review & export
        </button>
      </div>
      {review ? (
        <Timesheets
          {...{ items, site, t, user, go, rpc, form, run, read, db }}
          version={data.time}
          pricing={() => switchView(false)}
        />
      ) : (
        <>
          <h2>Recorded delivery</h2>
          <div className="metrics">
            {[
              [hours.toFixed(2), "Clocked hours"],
              [done.length ? Math.round((100 * onTime) / done.length) + "%" : "—", "Jobs on time"],
              [missing, "Rates missing"],
            ].map(([v, k]) => (
              <section key={k}>
                <b>{v}</b>
                {k}
              </section>
            ))}
          </div>
          <p>
            {items.length} completed attendance pairs · {onTime} of {done.length} completed jobs met
            their deadline. All loaded dates.
          </p>
          <article>
            <small>GBP · Planning estimates</small>
            <h2>{measured ? gbp(billed - labour) : "Awaiting rates"}</h2>
            <p>
              {measured
                ? `Estimated balance on rated shifts · Client ${gbp(billed)} less direct labour ${gbp(labour)}.`
                : "Enter rates against completed shifts to calculate costs."}{" "}
              Excludes unrated shifts, breaks, tax, overheads and overtime rules. No payment or
              invoice is created.
            </p>
          </article>
          {items.map(({ op, s, hours, rate, labour, billed }) => (
            <article key={op.id + ":" + (rate?.revision ?? 0)}>
              <strong>
                {op.title} · {hours.toFixed(2)} h
              </strong>
              <p>
                {new Date(s.starts).toLocaleString("en-GB")} ·{" "}
                {rate ? `Labour ${gbp(labour)} · Client ${gbp(billed)}` : "Awaiting rates"}
              </p>
              {rate?.review_id && rate.decision !== "returned" ? (
                <p>Rates locked · {rate.decision || "in review"}</p>
              ) : (
                <form
                  onSubmit={form((v) =>
                    rpc("price", {
                      t,
                      op: op.id,
                      expected: rate?.revision ?? 0,
                      labour: Math.round(Number(v.labour) * 100),
                      client: Math.round(Number(v.client) * 100),
                    }),
                  )}
                >
                  {["labour", "client"].map((name) => (
                    <label key={name}>
                      {name === "labour" ? "Labour" : "Client"} £/hour
                      <input
                        name={name}
                        defaultValue={rate ? rate[name + "_pence"] / 100 : ""}
                        type="number"
                        min="0"
                        max="10000"
                        step="0.01"
                        required
                      />
                    </label>
                  ))}
                  <button>Save rates</button>
                </form>
              )}
            </article>
          ))}
        </>
      )}
    </>
  );
}
export function Handover({ data, sites, members, user, form, save, transition, admin }) {
  const [site, choose] = useState("");
  const brief = siteBrief(data, site);
  return (
    <>
      {admin && (
        <article>
          <small>From site records</small>
          <h2>Prepare a handover</h2>
          <label>
            Active site
            <select value={site} onChange={(e) => choose(e.target.value)}>
              <option value="">Choose a site</option>
              {sites.map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          {site && (
            <form key={site} onSubmit={form((v) => save({ site_id: site, ...v }))}>
              <p>
                Check the draft and recipient’s site access. A saved draft stays here until it is
                offered.
              </p>
              <label>
                Incoming member
                <select required name="incoming_id">
                  <option value="">Select…</option>
                  {members
                    .filter(([id]) => id !== user)
                    .map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Summary
                <textarea name="summary" required maxLength={5000} defaultValue={brief.summary} />
              </label>
              <label>
                Outstanding work
                <textarea name="outstanding" maxLength={5000} defaultValue={brief.outstanding} />
              </label>
              <button>Save draft</button>
            </form>
          )}
        </article>
      )}
      <h2>Handover register</h2>
      {!data.handovers.length && <p>No handovers in this workspace.</p>}
      {data.handovers.map((h) => (
        <article key={h.id + ":" + h.revision}>
          <small>
            {h.stage} · Incoming {h.incoming_id.slice(0, 8)}
          </small>
          <p>{h.summary}</p>
          <p className="lines">{h.outstanding}</p>
          {h.response && <p>Response · {h.response}</p>}
          {h.created_by === user && ["draft", "returned"].includes(h.stage) && (
            <form onSubmit={form((v) => transition(h, { ...v, stage: "offered" }))}>
              <label>
                Review summary
                <textarea name="summary" maxLength={5000} required defaultValue={h.summary} />
              </label>
              <label>
                Review open items
                <textarea name="outstanding" maxLength={5000} defaultValue={h.outstanding} />
              </label>
              <button>Offer handover</button>
            </form>
          )}
          {h.incoming_id === user && h.stage === "offered" && (
            <form onSubmit={form((v) => transition(h, v))}>
              <label>
                Decision
                <select required name="stage">
                  <option value="">Select…</option>
                  <option value="acknowledged">Acknowledge</option>
                  <option value="returned">Return for clarification</option>
                </select>
              </label>
              <label>
                Response
                <input required name="response" maxLength={2000} />
              </label>
              <button>Record response</button>
            </form>
          )}
        </article>
      ))}
    </>
  );
}
