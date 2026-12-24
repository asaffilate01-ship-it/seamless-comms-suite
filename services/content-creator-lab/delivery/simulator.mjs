import { DatabaseSync } from "node:sqlite";
import { operations, rehearsalStaff as staff } from "./operations.mjs";
import { pack, pathwaysFor } from "../curriculum/pilots.mjs";
import { catalog } from "../catalog.js";
import { randomUUID } from "node:crypto";
// Identity has already been verified by Studio. Role selection below affects only disposable fictional cases.
export function simulator() {
  const sessions = new Map();
  return function simulate(
    org,
    user,
    { role, action, revision, payload = {}, request },
  ) {
    if (!Object.hasOwn(staff, role) || !Object.hasOwn(catalog, org))
      throw Error();
    const key = JSON.stringify([org, user]),
      now = Date.now();
    for (const [k, row] of sessions)
      if (row.expires <= now) {
        row.db.close();
        sessions.delete(k);
      }
    if (!sessions.has(key)) {
      if (sessions.size >= 64) throw Error();
      const db = new DatabaseSync(":memory:");
      sessions.set(key, {
        db,
        engine: operations(db, staff),
        tenant: randomUUID(),
        expires: now + 3600000,
      });
    }
    const { engine, tenant } = sessions.get(key);
    const actor = { role, org, tenant, id: staff[role], mfa: true };
    if (action !== "view") {
      const p = { ...payload };
      if (action === "draft") p.course = pack(p.plan, org);
      engine.apply(actor, "exercise", request, revision, action, p);
    }
    return { run: engine.view(actor, "exercise"), plans: pathwaysFor(org) };
  };
}
