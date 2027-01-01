import React, { useState, useEffect } from "react";
import { native } from "./bridge";
import { reviewStage, exportCsv } from "./finance.js";

const money = (n) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(n / 100);
const stamp = (v) => new Date(v).toLocaleString("en-GB");
function saveCsv(batch, rows) {
  const text = exportCsv(batch, rows);
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.download = "vardelyx-" + batch.stream + "-" + batch.id + ".csv";
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function Timesheets({
  items,
  t,
  user,
  rpc,
  form,
  run,
  read,
  db,
  go,
  site,
  pricing,
  version,
}) {
  const [snapshot, set] = useState(null),
    [stage, filter] = useState("All"),
    [problem, error] = useState(false);
  const [start, from] = useState(""),
    [end, to] = useState(""),
    [kind, stream] = useState("payroll");
  const [retry, reload] = useState(0);
  useEffect(() => {
    let live = true;
    Promise.all(
      ["vx_timesheets", "vx_export_batches"].map((name) =>
        db
          .from(name)
          .select("*", { count: "exact" })
          .eq("tenant_id", t)
          .then((result) => {
            if (result.error || !Array.isArray(result.data) || result.count !== result.data.length)
              throw Error();
            return result.data;
          }),
      ),
    )
      .then(([sheets, batches]) => {
        if (!live) return;
        if (sheets.length >= 1000 || batches.length >= 1000) throw Error();
        set({ sheets, batches });
        error(false);
      })
      .catch(() => {
        if (live) {
          set(null);
          error(true);
        }
      });
    return () => {
      live = false;
    };
  }, [t, version, retry]);
  if (!snapshot)
    return problem ? (
      <aside role="alert">
        Could not verify the full review register. Check access and the pilot limit.{" "}
        <button onClick={() => reload(retry + 1)}>Retry register</button>
      </aside>
    ) : (
      <p role="status">Checking the review register…</p>
    );
  const { sheets, batches } = snapshot;
  const records = items
    .map((item) => {
      const sheet = sheets.find(
        (s) => s.operation_id === item.op.id && s.revision === item.rate?.revision,
      );
      return { ...item, sheet, stage: reviewStage(item, sheet) };
    })
    .filter((r) => {
      const date = new Date(r.start.recorded_at).toISOString().slice(0, 10);
      return (!start || start <= date) && (!end || date <= end);
    });
  const shown = records.filter((r) => stage === "All" || stage === r.stage);
  const approved = records.filter((r) => r.stage === "Approved").map((r) => r.sheet);
  const sent = new Set(batches.filter((b) => b.stream === kind).flatMap((b) => b.sheets));
  const available = approved.filter((s) => !sent.has(s.id));
  const total = (a, k) => a.reduce((sum, s) => sum + s[k], 0);
  async function download(batch) {
    const current = await read(
      db.from("vx_export_batches").select("*").eq("tenant_id", t).eq("id", batch.id).single(),
    );
    const rows = await read(
      db
        .from("vx_timesheets")
        .select("*")
        .eq("tenant_id", t)
        .in("id", current.sheets)
        .eq("decision", "approved"),
    );
    const { data } = await db.auth.getSession();
    if (data.session?.user.id !== user || !document.querySelector('[data-register="' + t + '"]'))
      throw Error("Reopen the register to download");
    saveCsv(current, rows);
  }
  return (
    <section data-register={t}>
      <h2>Shift review</h2>
      <p>
        Completed clock pairs only. Dates use the clock-in time in UTC. Independent approval freezes
        both totals. No payments or invoices are issued.
      </p>
      <div className="filters">
        <label>
          From
          <input type="date" value={start} onChange={(e) => from(e.target.value)} />
        </label>
        <label>
          Through
          <input type="date" value={end} onChange={(e) => to(e.target.value)} />
        </label>
      </div>
      {start && end && start > end && (
        <p role="alert">Choose an end date on or after the start date.</p>
      )}
      <div className="metrics">
        {[
          [records.filter((r) => r.stage === "In review").length, "In review"],
          [money(total(approved, "labour_total")), "Approved labour"],
          [money(total(approved, "client_total")), "Approved billing"],
        ].map(([n, k]) => (
          <section key={k}>
            <b>{n}</b>
            {k}
          </section>
        ))}
      </div>
      <article>
        <small>
          Approved shifts · {site ? "Selected site" : "All sites"} · {start || "First date"} –{" "}
          {end || "Latest date"}
        </small>
        <h2>Accounting files</h2>
        <label>
          File type
          <select value={kind} onChange={(e) => stream(e.target.value)}>
            <option value="payroll">Payroll review</option>
            <option value="billing">Client billing review</option>
          </select>
        </label>
        <p>
          {available.length} unbatched shifts ·{" "}
          {money(total(available, kind === "payroll" ? "labour_total" : "client_total"))}. Includes
          every unbatched approval in the selected period and site.
        </p>
        {available.length > 100 ? (
          <p>Choose a smaller period or site to include up to 100 shifts.</p>
        ) : (
          <button
            disabled={!available.length}
            onClick={() => {
              if (
                confirm(
                  "Reserve these " +
                    available.length +
                    " shifts for " +
                    kind +
                    " review? The batch is permanent. Nothing will be sent.",
                )
              )
                run(
                  () =>
                    rpc("batch", {
                      t,
                      req: crypto.randomUUID(),
                      kind,
                      ids: available.map((s) => s.id),
                    }),
                  "Batch prepared. Open batch history for the file.",
                );
            }}
          >
            Prepare {kind} batch
          </button>
        )}
        <details>
          <summary>Batch history · all sites and dates ({batches.length})</summary>
          <p>
            {native
              ? "Use the secure web workspace to download files."
              : "Store files only in approved locations. Reprints retain the same IDs. Check before importing."}
          </p>
          {[...batches]
            .sort((a, b) => Date.parse(b.prepared_at) - Date.parse(a.prepared_at))
            .map((b) => (
              <section key={b.id} className="batch">
                <b>
                  {b.stream} · {b.sheets.length} shifts
                </b>
                <p>
                  {stamp(b.prepared_at)} · {b.id}
                </p>
                {!native && (
                  <button
                    onClick={() => run(() => download(b), "CSV prepared. Check browser downloads.")}
                  >
                    Download {b.stream} CSV
                  </button>
                )}
              </section>
            ))}
        </details>
      </article>
      <label>
        Review status
        <select value={stage} onChange={(e) => filter(e.target.value)}>
          {[
            "All",
            "Complete roster",
            "Needs rates",
            "Ready to submit",
            "In review",
            "Returned",
            "Approved",
          ].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      {!shown.length && <p>No attendance pairs match this view.</p>}
      {shown.map(({ op, s, rate, start, end, sheet, stage }) => (
        <article key={op.id + ":" + rate?.revision + ":" + stage}>
          <small>
            {stage} · Officer {s.officer.slice(0, 8)}
          </small>
          <h3>{op.title}</h3>
          <p>
            {stamp(start.recorded_at)} – {stamp(end.recorded_at)}
          </p>
          {rate && (
            <p>
              Rate revision {rate.revision} · {money(rate.labour_pence)} labour and{" "}
              {money(rate.client_pence)} client per hour
            </p>
          )}
          {sheet && (
            <>
              <p>
                {sheet.break_minutes} min unpaid · {(sheet.net_seconds / 3600).toFixed(2)} net hours
                · {money(sheet.labour_total)} labour · {money(sheet.client_total)} billing
              </p>
              <p>
                Submitted by {sheet.submitted_by.slice(0, 8)} · {stamp(sheet.submitted_at)}
              </p>
              {sheet.decision && (
                <p>
                  Reviewed by {sheet.reviewer.slice(0, 8)} · {stamp(sheet.decided_at)} ·{" "}
                  {sheet.reason}
                </p>
              )}
            </>
          )}
          {stage === "Complete roster" && (
            <button onClick={() => go("Roster")}>Check roster</button>
          )}
          {["Returned", "Needs rates"].includes(stage) && (
            <button onClick={pricing}>{sheet ? "Revise rates to resubmit" : "Set rates"}</button>
          )}
          {stage === "Ready to submit" && (
            <form
              onSubmit={form((v) =>
                rpc("prepare_sheet", {
                  t,
                  op: op.id,
                  expected: rate.revision,
                  unpaid: Number(v.minutes),
                }),
              )}
            >
              <label>
                Unpaid minutes for both totals
                <input type="number" min="0" max="1439" step="1" required name="minutes" />
              </label>
              <button>Submit for review</button>
            </form>
          )}
          {stage === "In review" &&
            ([sheet.submitted_by, s.officer, rate.author].includes(user) ? (
              <p>Waiting for another authorised reviewer.</p>
            ) : (
              <form
                onSubmit={form(({ outcome, note }) =>
                  rpc("review_sheet", { t, sheet: sheet.id, outcome, note }),
                )}
              >
                <label>
                  Review outcome
                  <select required name="outcome">
                    <option value="">Choose…</option>
                    <option value="returned">Return for correction</option>
                    <option value="approved">Approve and lock</option>
                  </select>
                </label>
                <label>
                  Decision reason
                  <input name="note" required minLength="4" maxLength="300" />
                </label>
                <button>Record timesheet decision</button>
              </form>
            ))}
        </article>
      ))}
    </section>
  );
}

export function FieldLog({ rpc, t }) {
  const [cursor, move] = useState([null]),
    [rows, set] = useState(null),
    [error, fail] = useState(false);
  useEffect(() => {
    let live = true;
    set(null);
    fail(false);
    const last = cursor.at(-1);
    rpc("field_page", { t, stamp: last?.recorded_at ?? null, cursor_id: last?.id ?? null })
      .then((page) => {
        if (live) set(page);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [cursor, t]);
  return (
    <>
      <div className="bar">
        <h2>Field log · page {cursor.length}</h2>
        <button onClick={() => move([null])}>Refresh latest</button>
      </div>
      <p>Operator reports only. Check the Patrol log for device evidence.</p>
      {error ? (
        <p role="alert">History unavailable. Refresh to retry.</p>
      ) : !rows ? (
        <p role="status">Loading history…</p>
      ) : !rows.length ? (
        <p>No field reports.</p>
      ) : (
        rows.slice(0, 50).map((e) => (
          <article key={e.id}>
            {e.kind.replaceAll("_", " ")} · {e.actor.slice(0, 8)} · {stamp(e.recorded_at)}
          </article>
        ))
      )}
      <div className="bar">
        <button disabled={cursor.length === 1} onClick={() => move(cursor.slice(0, -1))}>
          Newer events
        </button>
        <button disabled={!rows || rows.length <= 50} onClick={() => move([...cursor, rows[49]])}>
          Older events
        </button>
      </div>
    </>
  );
}
