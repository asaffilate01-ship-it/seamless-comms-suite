import {recordEvent} from '../portability/event.mjs'
import { examWindow } from "./commission.mjs";
import { createHash, randomUUID } from "node:crypto";
import { records, requireValue as check } from "../portability/records.mjs";
import { bankFor } from "../portability/practice.mjs";
const mean = (a) => a.reduce((n, x) => n + x, 0) / a.length;
const variance = (a) => {
  const m = mean(a);
  return mean(a.map((x) => (x - m) ** 2));
};
const pct = (x) => Math.round(1000 * x) / 10;
export function statistics(rows) {
  const n = rows.length;
  if (n < 10) return { n, suppressed: true };
  const items = rows[0].items,
    k = items.length;
  check(k && new Set(items.map((i) => i.prompt)).size === k);
  const totals = rows.map((r) => r.result.raw),
    v = variance(totals);
  const topics = new Map();
  let noise = 0;
  const questions = items.map((q) => {
    const values = rows.map((r) => {
      const i = r.items.findIndex((j) => j.prompt === q.prompt);
      check(
        i >= 0 &&
          r.items.length === k &&
          r.items[i].options[r.items[i].key] === q.options[q.key],
      );
      const score = Number(r.answers[i] === r.items[i].key);
      return {
        score,
        rest: r.result.raw - score,
        choice: r.items[i].options[r.answers[i]] ?? null,
        time: r.elapsed?.[i] ?? 0,
      };
    });
    const p = mean(values.map((o) => o.score)),
      m = mean(values.map((o) => o.rest));
    noise += p * (1 - p);
    const d = Math.sqrt(p * (1 - p) * variance(values.map((o) => o.rest)));
    const correlation = d
      ? mean(values.map((o) => (o.score - p) * (o.rest - m))) / d
      : null;
    const choices = q.options.map((option) => ({
      option,
      count: values.filter((r) => r.choice === option).length,
    }));
    const list = topics.get(q.outcome) || [];
    list.push(p);
    topics.set(q.outcome, list);
    return {
      prompt: q.prompt,
      outcome: q.outcome,
      correct: pct(p),
      skipped: values.filter((x) => x.choice === null).length,
      choices,
      correlation,
      meanSeconds: Math.round(mean(values.map((x) => x.time)) / 1000),
      review:
        p < 0.3 ||
        p > 0.95 ||
        correlation === null ||
        correlation < 0.2 ||
        choices.some((c) => !c.count),
    };
  });
  const reliability = k > 1 && v > 0 ? (k / (k - 1)) * (1 - noise / v) : null;
  return {
    n,
    questions,
    mean: pct(mean(totals) / k),
    kr20: reliability,
    topics: [...topics].map(([topic, s]) => ({ topic, correct: pct(mean(s)) })),
    distribution: Array.from(
      { length: 5 },
      (_, i) =>
        totals.filter((x) => Math.min(4, Math.floor((5 * x) / k)) === i).length,
    ),
  };
}
export function exams(db, config, clock = Date.now) {
  db.exec(`CREATE TABLE IF NOT EXISTS exam_sitting(run TEXT PRIMARY KEY,attempt TEXT UNIQUE,edition TEXT,person TEXT,last INTEGER,elapsed TEXT,flags INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS revision_drill(run TEXT PRIMARY KEY,person TEXT,edition TEXT,revision INTEGER,queue TEXT,feedback TEXT);
 CREATE TABLE IF NOT EXISTS exam_log(id TEXT PRIMARY KEY,run TEXT,at INTEGER,action TEXT,revision INTEGER);`);
  const run = (q, ...a) => db.prepare(q).run(...a);
  return function use(id, actor, phase, p) {
    const cfg = config.runs[id];
    check(
      cfg &&
        actor.mfa &&
        actor.org === config.org &&
        actor.tenant === config.tenant &&
        cfg.staff[actor.role] === actor.id,
    );
    const bank = bankFor(actor.org, cfg.plan,config.faDraft);
    const edition = createHash("sha256")
      .update(JSON.stringify([cfg.plan, bank]))
      .digest("hex");
    const row = db.prepare("SELECT * FROM exam_sitting WHERE run=?").get(id);
    if(p.action==="preparation"){
      check(actor.role==="tutor" && phase==="studying");
      if(!row)return [];
      check(row.edition===edition&&row.person===cfg.staff.learner);
      const saved=db.prepare("SELECT body FROM practice WHERE id=? AND org=? AND tenant=? AND person=?").get(row.attempt,actor.org,actor.tenant,row.person);
      const result=JSON.parse(saved.body).result;
      return !result||result.expired?[]:result.revise;
    }
    if (p.action === "timeline") {
      check(["assessor", "director", "moderator"].includes(actor.role));
      if (!row) return { events: [], flags: 0 };
      check(row.edition === edition && row.person === cfg.staff.learner);
      const events = db.prepare(
        "SELECT action,at FROM exam_log WHERE run=? AND action IN ('start','focusLost','submit') ORDER BY rowid DESC LIMIT 102"
      ).all(id).reverse();
      const attempt = JSON.parse(db.prepare(
        "SELECT body FROM practice WHERE id=? AND org=? AND tenant=? AND person=?"
      ).get(row.attempt, actor.org, actor.tenant, row.person).body);
      const state = attempt.result?.expired || (!attempt.result && attempt.deadline <= clock())
        ? "Time elapsed" : attempt.result ? "Submitted" : "In progress";
      return { events, flags: row.flags, state };
    }
    if (p.action === "report") {
      check(["assessor", "director", "moderator"].includes(actor.role));
      if (!db.prepare("SELECT 1 FROM exam_sitting LIMIT 1").get())
        return { n: 0, suppressed: true };
      const all = db
        .prepare(
          "SELECT s.run,s.person,s.elapsed,s.flags,p.body FROM exam_sitting s JOIN practice p ON p.id=s.attempt AND p.person=s.person WHERE p.org=? AND p.tenant=? AND s.edition=? ORDER BY s.rowid",
        )
        .all(actor.org, actor.tenant, edition);
      const unique = new Map();
      let active = 0,
        flags = 0;
      for (const item of all) {
        const reg = config.runs[item.run];
        if (
          !reg ||
          reg.staff[actor.role] !== actor.id ||
          reg.staff.learner !== item.person
        )
          continue;
        const attempt = JSON.parse(item.body);
        flags += item.flags;
        if (attempt.result && !unique.has(item.person))
          unique.set(item.person, {
            ...attempt,
            elapsed: JSON.parse(item.elapsed),
          });
        if (!attempt.result && attempt.deadline > clock()) active++;
      }
      return { ...statistics([...unique.values()]), active, flags };
    }
    check(
      actor.role === "learner" &&
        ["studying", "assessing", "decision", "closed"].includes(phase) &&
        bank.length,
    );
    const store = records(db, actor, clock);
    if (!row && p.action === "view") return null;
    db.exec("BEGIN IMMEDIATE");
    try {
      let attempt;
      if (!row) {
        check(p.action === "start" && phase === "studying");
        examWindow(cfg, clock());
        const blueprint = Object.create(null);
        for (const x of bank)
          blueprint[x.outcome] = (blueprint[x.outcome] || 0) + 1;
        attempt = store.start(
          edition,
          bank,
          blueprint,
          cfg.examMinutes ?? 30,
          cfg.extraMinutes ?? 0,
        );
        run(
          "INSERT INTO exam_sitting VALUES(?,?,?,?,?,?,0)",
          id,
          attempt.id,
          edition,
          actor.id,
          clock(),
          JSON.stringify(bank.map(() => 0)),
        );
      } else {
        check(row.edition === edition && row.person === actor.id);
        attempt = store.resume(row.attempt);
        if (["drill", "respond"].includes(p.action)) {
          check(phase === "studying" && attempt.result?.revise.length);
          const prior = db
            .prepare("SELECT * FROM revision_drill WHERE run=?")
            .get(id);
          check(
            !prior || (prior.person === actor.id && prior.edition === edition),
          );
          const queue = prior
            ? JSON.parse(prior.queue)
            : bank.flatMap((q, i) =>
                attempt.result.revise.includes(q.outcome) ? [i] : [],
              );
          let revision = prior?.revision ?? 0,
            feedback = prior?.feedback ?? null;
          if (p.action === "respond") {
            const q = bank[queue[0]];
            check(
              q &&
                revision === p.revision &&
                Number.isSafeInteger(p.choice) &&
                q.options[p.choice],
            );
            const correct = p.choice === q.key;
            feedback = (correct ? "Correct. " : "Review this idea. ") + q.why;
            const i = queue.shift();
            // A miss now needs two successful recalls, separated by other
            // topics when possible. Existing saved queues remain readable.
            if (!correct) {
              const rest = queue.filter((index) => index !== i);
              queue.length = 0;
              const gap = Math.ceil(rest.length / 2);
              queue.push(...rest.slice(0, gap), i, ...rest.slice(gap), i);
              feedback += " Try this twice more to consolidate it.";
            }
            revision++;
            run(
              "INSERT OR REPLACE INTO revision_drill VALUES(?,?,?,?,?,?)",
              id,
              actor.id,
              edition,
              revision,
              JSON.stringify(queue),
              feedback,
            );
          }
          const q = bank[queue[0]];
          db.exec("COMMIT");
          return {
            revision,
            remaining: queue.length,
            topics: new Set(queue.map((index) => bank[index].outcome)).size,
            feedback,
            item: q
              ? { prompt: q.prompt, options: q.options, outcome: q.outcome }
              : null,
          };
        }
        if (p.action !== "view") {
          check(
            phase === "studying" &&
              !attempt.result &&
              attempt.revision === p.revision,
          );
          const elapsed = JSON.parse(row.elapsed);
          if (p.action === "answer") {
            attempt = store.answer(row.attempt, p.revision, {
              index: p.index,
              choice: p.choice,
            });
            elapsed[p.index] += Math.max(0, clock() - row.last);
            run(
              "UPDATE exam_sitting SET last=?,elapsed=? WHERE run=?",
              clock(),
              JSON.stringify(elapsed),
              id,
            );
          } else if (p.action === "submit")
            attempt = store.submit(row.attempt, p.revision);
          else if (p.action === "focusLost") {
            check(row.flags < 100);
            run(
              "UPDATE exam_sitting SET flags=min(100,flags+1) WHERE run=?",
              id,
            );
          } else throw Error("Invalid assessment action");
        }
      }
      if(cfg.registration&&["start","answer","submit"].includes(p.action))
        recordEvent(db,actor,cfg.registration,"assessment."+p.action,p.action==="answer"?"answered":"attempted",attempt.result)
      if (p.action !== "view")
        run(
          "INSERT INTO exam_log VALUES(?,?,?,?,?)",
          randomUUID(),
          id,
          clock(),
          p.action,
          attempt.revision,
        );
      db.exec("COMMIT");
      return attempt;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  };
}
