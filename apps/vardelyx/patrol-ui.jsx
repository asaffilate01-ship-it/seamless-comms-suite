import { native, checkDevice, feedback, integrityAvailable } from "./bridge.js";
import React, { useEffect, useRef, useState } from "react";
import { openPatrol } from "./patrol";
const when = (d) =>
  new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "medium" });
const short = (id) => id.slice(0, 8);

export function usePatrol(db, t, user, devices, refresh, enabled) {
  const [store, setStore] = useState(null),
    [device, setDevice] = useState(null);
  const [queue, setQueue] = useState(null),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const controller = useRef(null),
    working = useRef(false);
  const current = devices?.find((d) => d.device_id === device);
  const approved = !!current?.approved && !current.revoked;
  const storageFault = () =>
    setError("Patrol storage unavailable. Preserve this browser and contact your supervisor.");
  useEffect(() => {
    if (!enabled) return;
    const c = (controller.current = new AbortController());
    let local;
    (async () => {
      local = await openPatrol(import.meta.env.VITE_SUPABASE_URL, t, user);
      if (c.signal.aborted) {
        local.close();
        return;
      }
      setDevice((await local.identity())?.device ?? null);
      setQueue(await local.summary());
      setStore(local);
    })().catch(storageFault);
    return () => {
      c.abort();
      local?.close();
    };
  }, [t, user, enabled]);
  async function sync(force = false) {
    if (!store || working.current || !navigator.onLine || document.hidden || !approved) return;
    const signal = controller.current.signal;
    working.current = true;
    try {
      const receipts = await store.flush(
        async (args) => {
          const response = await db
            .rpc("vx_submit", args)
            .abortSignal(AbortSignal.any([signal, AbortSignal.timeout(15000)]));
          if (response.error) throw response.error;
          return response.data;
        },
        { force, signal },
      );
      if (signal.aborted) return;
      const stats = await store.summary();
      setQueue(stats);
      if (receipts.length) {
        const counts = ["matched", "review", "rejected"].map(
          (s) => receipts.filter((r) => r.result === s).length,
        );
        setMessage(
          `Last sync · ${counts[0]} matched · ${counts[1]} for review · ${counts[2]} rejected. See Patrol log.`,
        );
        refresh();
      } else if (stats.held.length)
        setMessage("Held scans need attention. Check the reason above.");
      else if (stats.pending)
        setMessage("Awaiting server receipt. Retry is automatic while connected.");
    } catch {
      if (!signal.aborted) storageFault();
    } finally {
      working.current = false;
    }
  }
  useEffect(() => {
    if (!store || !approved) return;
    const retry = () => sync();
    const timer = setInterval(retry, 10000);
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    retry();
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", retry);
    };
  }, [store, approved]);
  async function capture(input) {
    if (!store || !approved) throw Error("An approved device is required.");
    try {
      await store.capture({ ...input, device });
    } catch (e) {
      if (e instanceof DOMException && e.name !== "AbortError")
        throw Error("Scan not saved. Check browser storage.");
      throw e;
    }
    feedback();
    setMessage("Saved on this device. Waiting for a server receipt.");
    try {
      setQueue(await store.summary());
    } catch {
      storageFault();
    }
    sync();
  }
  async function enrol(register) {
    if (!store || (device && !current?.revoked)) throw Error("Check registration first.");
    const id = await store.enrol(register, device);
    setDevice(id);
    navigator.storage?.persist?.().catch(() => {});
  }
  async function attest() {
    setError("");
    try {
      await checkDevice(db, t, user, store);
      await refresh();
    } catch (e) {
      setError(e.message || "Verification unavailable");
    }
  }
  return {
    attest,
    device,
    current,
    approved,
    ready: !!store,
    enrol,
    capture,
    queue,
    message,
    error,
    sync,
  };
}
export function Outbox({ patrol: p, offline, register }) {
  return (
    <section className="outbox" aria-label="Patrol device">
      <div className="bar">
        <strong>
          {p.current?.revoked
            ? "Device revoked"
            : p.approved
              ? "Approved device"
              : p.device
                ? "Approval required"
                : "Set up patrol recording"}
        </strong>
        {p.queue && (
          <span>
            {p.queue.pending} pending · {p.queue.held.length} held
          </span>
        )}
      </div>
      {p.device && <small>Device · {p.device}</small>}
      {p.current && !p.current.revoked && (
        <>
          <p>
            {p.current.integrity_at
              ? `Last native verification · ${p.current.integrity_provider} · ${when(p.current.integrity_at)}`
              : "No native attestation recorded"}
          </p>
          {integrityAvailable ? (
            <button disabled={offline} onClick={p.attest}>
              Verify native device
            </button>
          ) : native ? (
            <small>Integrity verifier not configured</small>
          ) : null}
        </>
      )}
      {p.error && <p role="alert">{p.error}</p>}
      {!p.approved && (
        <p>
          Register online. Ask another administrator to compare the device ID in person and approve
          it in Patrol log.
        </p>
      )}
      {(!p.device || p.current?.revoked) && (
        <button disabled={!p.ready || offline} onClick={register}>
          {native ? "Register this installation" : "Register this browser"}
        </button>
      )}
      {p.queue?.oldest && (
        <>
          <p>
            Oldest local scan · {when(p.queue.oldest)}. Keep this browser’s data until confirmed.
            Reconnect and sign back into this workspace after a restart.
          </p>
          <button disabled={offline || !p.approved} onClick={() => p.sync(true)}>
            Retry sync
          </button>
        </>
      )}
      {p.queue?.held.map((r) => (
        <p role="alert" key={r.id}>
          {short(r.id)} · {r.issue}
        </p>
      ))}
      <div role="status">{p.message}</div>
    </section>
  );
}
export function PatrolLog({ data, admin, user, run, rpc, t, form }) {
  const { devices, receipts, cps, ops } = data;
  const [filter, choose] = useState("all");
  const pending = (r) => r.result === "review" && !r.decision;
  return (
    <>
      {admin && (
        <details open={devices.some((d) => !d.approved && !d.revoked)}>
          <summary>
            Device approvals · {devices.filter((d) => !d.approved && !d.revoked).length} pending
          </summary>
          <p>
            Verify the officer and full device ID in person. Revocation blocks outstanding uploads
            and cannot be undone.
          </p>
          {devices.map((d) => (
            <article key={d.device_id}>
              <strong>
                {d.revoked ? "Revoked" : d.approved ? "Approved" : "Awaiting approval"} · Officer{" "}
                {short(d.officer)}
              </strong>
              <p>Officer {d.officer}</p>
              <p>
                Device {d.device_id} · Enrolled {when(d.enrolled)}
              </p>
              <p>
                {d.integrity_at
                  ? `Native verification · ${d.integrity_provider} · ${when(d.integrity_at)}`
                  : "No native attestation"}
              </p>
              {d.approved && (
                <p>
                  Approved {when(d.approved)} by {short(d.approved_by)}
                </p>
              )}
              {d.revoked && (
                <p>
                  Revoked {when(d.revoked)} by {short(d.revoked_by)}
                </p>
              )}
              {!d.approved && !d.revoked && d.officer !== user && (
                <button
                  onClick={() =>
                    run(() => rpc("device_action", { t, d: d.device_id, action: "approve" }))
                  }
                >
                  Approve device
                </button>
              )}
              {!d.revoked && (
                <button
                  className="warning"
                  onClick={() => {
                    if (confirm("Permanently revoke this device and stop pending uploads?"))
                      run(() => rpc("device_action", { t, d: d.device_id, action: "revoke" }));
                  }}
                >
                  Revoke
                </button>
              )}
            </article>
          ))}
        </details>
      )}
      <h2>Patrol receipts</h2>
      <p>
        Showing the latest 250 receipts and outstanding reviews. Unsent scans stay on the officer’s
        device. Delayed evidence never updates live location.
      </p>
      <nav>
        {[
          ["all", "All"],
          ["review", "Needs review"],
          ["rejected", "Rejected"],
        ].map(([value, title]) => (
          <button key={value} aria-pressed={filter === value} onClick={() => choose(value)}>
            {title} ·{" "}
            {
              receipts.filter(
                (r) => value === "all" || (value === "review" ? pending(r) : r.result === value),
              ).length
            }
          </button>
        ))}
      </nav>
      {!receipts.length && <p>No receipts yet.</p>}
      {receipts
        .filter((r) => filter === "all" || (filter === "review" ? pending(r) : r.result === filter))
        .map((r) => (
          <article key={r.officer + r.request_id}>
            <div className="bar">
              <strong>
                {ops.find((o) => o.id === r.operation_id)?.title} ·{" "}
                {cps.find((c) => c.id === r.checkpoint_id)?.label || short(r.checkpoint_id)}
              </strong>
              <span className={"state " + r.result}>
                {r.decision || r.result} · {r.reason.replaceAll("_", " ")}
              </span>
            </div>
            <p>
              {r.method}
              {r.method === "GPS" ? "" : r.one_use ? " · Single-use" : " · Static tag"} · Officer{" "}
              {short(r.officer)} · Device {short(r.device_id)}
            </p>
            <p>
              {r.integrity_at
                ? `Native check · ${r.integrity_provider} · ${when(r.integrity_at)}`
                : "Device credential only"}
              <br />
              Sampled {when(r.sampled)}
              <br />
              Received {when(r.received)} ·{" "}
              {Math.round((Date.parse(r.received) - Date.parse(r.sampled)) / 1000)} s delay
            </p>
            {r.accuracy != null && (
              <p>
                {r.distance_m} m from point · ±{Math.ceil(r.accuracy)} m
              </p>
            )}
            <small>Receipt · {r.request_id}</small>
            {r.decision && (
              <p>
                {short(r.reviewer)} · {when(r.decided)} · {r.review_note}
              </p>
            )}
            {pending(r) && admin && user !== r.officer && (
              <form
                onSubmit={form((v) => rpc("decide", { t, u: r.officer, req: r.request_id, ...v }))}
              >
                <label>
                  Independent review
                  <select name="outcome" required defaultValue="">
                    <option value="">Select…</option>
                    <option value="confirmed">Confirm evidence</option>
                    <option value="disputed">Dispute evidence</option>
                  </select>
                </label>
                <label>
                  Reason
                  <input name="note" minLength={4} maxLength={300} required />
                </label>
                <button>Record decision</button>
              </form>
            )}
          </article>
        ))}
    </>
  );
}
