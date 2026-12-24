import { DatabaseSync } from "node:sqlite";
import { records, analytics, requireValue } from "./records.mjs";
import { cases, plans } from "../curriculum/pilots.mjs";
import { randomUUID } from "node:crypto";
export function bankFor(org) {
  const keys = new Set(
    plans
      .filter((p) => p[2].split(" ").includes(org))
      .flatMap((p) => p[3].split(" ")),
  );
  return cases
    .filter((row) => keys.has(row[0]))
    .map(([id, title, outcome, , , , , prompt, options, key]) => ({
      prompt: title + " · " + prompt,
      options,
      key,
      outcome,
    }));
}
// Private rehearsal per authenticated editor. No production grades, external transport or learner identifiers.
export function rehearsal() {
  const sessions = new Map();
  return function run(org, user, body) {
    const now = Date.now();
    for (const [key, entry] of sessions)
      if (entry.until <= now) {
        entry.db.close();
        sessions.delete(key);
      }
    const key = JSON.stringify([org, user]);
    let entry = sessions.get(key);
    if (!entry) {
      requireValue(sessions.size < 64);
      entry = {
        db: new DatabaseSync(":memory:"),
        tenant: randomUUID(),
        count: 0,
        until: now + 3600000,
      };
      sessions.set(key, entry);
    }
    const actor = {
      org,
      tenant: entry.tenant,
      id: "practice",
      role: "learner",
      mfa: true,
    };
    const store = records(entry.db, actor);
    const bank = bankFor(org);
    if (body.action === "start") {
      requireValue(entry.count < 30 && [0, 5, 10].includes(body.extra));
      const blueprint = Object.fromEntries(
        [...new Set(bank.map((q) => q.outcome))]
          .slice(0, 10)
          .map((x) => [x, 1]),
      );
      entry.id = store.start("studio-v1", bank, blueprint, 10, body.extra).id;
      entry.count++;
    } else if (body.action === "answer" || body.action === "submit") {
      requireValue(entry.id && entry.id === body.id);
      if (body.action === "submit") store.submit(entry.id, body.revision);
      else
        store.answer(entry.id, body.revision, {
          index: body.index,
          choice: body.choice,
        });
    } else requireValue(body.action === "resume");
    const attempt = entry.id ? store.resume(entry.id) : null;
    return {
      attempt,
      available: bank.length,
      events: store.pending(),
      analysis: attempt?.result
        ? analytics(entry.db, { ...actor, role: "assessor" }, "studio-v1")
        : [],
    };
  };
}
