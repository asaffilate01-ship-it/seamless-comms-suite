import {airPlans,airBank} from '../curriculum/aviation.mjs';
import { learningStore } from "./learning-store.mjs";
import { DatabaseSync } from "node:sqlite";
import { records, analytics, requireValue } from "./records.mjs";
import { cases, plans } from "../curriculum/pilots.mjs";
import { faBank } from "../curriculum/programmes.mjs";
import { randomUUID } from "node:crypto";
export function bankFor(org, plan = "",source) {
  if(airPlans.some(([key])=>key===plan))return airBank(org,plan);
  if(plan==="fa2627") return faBank(org,source);
  const digital=(!plan||plan==="year")&&["skillfinch","unipathway"].includes(org);
  const keys = new Set(
    plans
      .filter((p) => (!plan || p[0] === plan) && p[2].split(" ").includes(org))
      .flatMap((p) => p[3].split(" ")),
  );
  return cases
    .filter((row) => keys.has(row[0]) || (digital && /^digital-\d+-\d+$/.test(row[0])))
    .map(([id, title, outcome, , , , scenario, prompt, options, key, why]) => ({
      prompt: title + " · " + scenario + " " + prompt,
      why,
      options,
      key,
      outcome,
    })).concat(plan ? [] : airPlans.flatMap(([id])=>airBank(org,id)));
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
    const programmes = [...plans,...airPlans]
      .filter((p) => p[2].split(" ").includes(org))
      .map(([id, title]) => ({ id, title }));
    const previous = entry.id ? store.resume(entry.id) : null;
    const retry = body.action === "start" && body.revise === true;
    const selected =
      body.action === "start" && !retry
        ? (body.plan ?? "")
        : (entry.plan ?? "");
    requireValue(selected === "" || programmes.some((p) => p.id === selected));
    const bank = bankFor(org, selected);
    if (body.action === "start") {
      requireValue(entry.count < 30 && [0, 5, 10].includes(body.extra));
      requireValue(!previous || previous.result);
      const topics = [...new Set(bank.map((q) => q.outcome))];
      const rotation = (entry.count * 10) % topics.length;
      const requested = retry
        ? previous?.result?.revise
        : [...topics.slice(rotation), ...topics.slice(0, rotation)];
      requireValue(requested?.length);
      const blueprint = Object.fromEntries(
        requested.slice(0, 10).map((x) => [x, 1]),
      );
      entry.id = store.start("studio-v1", bank, blueprint, 10, body.extra).id;
      entry.plan = selected;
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
    const events = store.pending();
    const receive = learningStore(entry.db, actor);
    for (const x of events) {
      const res = receive({
        org,
        tenant: actor.tenant,
        path: "statements?statementId=" + x.id,
        method: "PUT",
        headers: { "X-Experience-API-Version": "1.0.3" },
        body: JSON.stringify(x),
      });
      if (res.status !== 204) throw Error("Unable to record practice");
    }
    return {
      attempt,
      programmes,
      selected,
      available: bank.length,
      review: attempt?.result
        ? attempt.items.map((item, i) => {
            const q = bank.find((x) => x.prompt === item.prompt);
            return {
              prompt: item.prompt,
              choice: item.options[attempt.answers[i]] ?? null,
              answer: q.options[q.key],
              why: q.why,
            };
          })
        : [],
      events: entry.db
        .prepare(
          "select body from activity_statements where org=? and tenant=? and person=? order by rowid",
        )
        .all(org, actor.tenant, actor.id)
        .map((r) => JSON.parse(r.body)),
      analysis: attempt?.result
        ? analytics(entry.db, { ...actor, role: "assessor" }, "studio-v1")
        : [],
    };
  };
}
