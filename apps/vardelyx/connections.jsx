import React, { useState } from "react";
import { integrityAvailable, native } from "./bridge";

const env = import.meta.env;
export function secureOrigin(value) {
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash
    )
      return url.origin;
  } catch {}
  return null;
}
export function Connections({ rpc, t, db }) {
  const [result, set] = useState(null),
    [busy, lock] = useState(false);
  async function check() {
    lock(true);
    set(null);
    try {
      const snapshot = await rpc("control_snapshot", { t });
      const keys = [
        "pendingReviews",
        "rejected24h",
        "pendingDevices",
        "overdue",
        "working",
        "unclosed",
      ];
      if (
        !keys.every((k) => Number.isSafeInteger(snapshot?.[k]) && snapshot[k] >= 0) ||
        !Number.isFinite(Date.parse(snapshot.snapshot))
      )
        throw Error();
      const results = await Promise.all(
        ["vx_current_rates", "vx_timesheets", "vx_export_batches"].map((name) =>
          db.from(name).select("tenant_id").eq("tenant_id", t).limit(1),
        ),
      );
      set({
        at: new Date(snapshot.snapshot).toLocaleTimeString("en-GB"),
        finance: results.every(
          (r) => !r.error && Array.isArray(r.data) && r.data.every((x) => x.tenant_id === t),
        ),
      });
    } catch {
      set({ failed: true });
    } finally {
      lock(false);
    }
  }
  return (
    <article className="connections">
      <small>Administrator · Read only</small>
      <h2>Connection checks</h2>
      <p>Check this workspace without taking a location, scanning a tag or sending a message.</p>
      <button onClick={check} disabled={busy}>
        {busy ? "Checking…" : "Check connections"}
      </button>
      <div role="status">
        {result?.failed ? (
          <p>Control room unavailable. Check your role, entitlement and migrations.</p>
        ) : (
          result && (
            <>
              <p>Control room data verified at {result.at} · All six counters returned.</p>
              <p>
                {result.finance
                  ? "Financial registers responded."
                  : "Financial registers unavailable. Check migration and access."}
              </p>
            </>
          )
        )}
      </div>
      <dl>
        <dt>Omniqora workspace</dt>
        <dd>
          {secureOrigin(env.VITE_OMNIQORA_URL)
            ? "Link configured · Separate sign-in required"
            : "Link missing or invalid"}
        </dd>
        <dt>Hardware verification</dt>
        <dd>
          {!native
            ? "Native app required"
            : integrityAvailable
              ? "Configured · Verify in My shift"
              : "Verifier configuration incomplete"}
        </dd>
        <dt>Location sharing</dt>
        <dd>
          {env.VITE_ENABLE_FOREGROUND_SHARING === "true"
            ? "Optional foreground mode available"
            : "Disabled in this build"}
        </dd>
        <dt>Accounting</dt>
        <dd>Reviewed CSV files only · No provider connected here</dd>
      </dl>
    </article>
  );
}
