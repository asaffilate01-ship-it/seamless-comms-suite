import { randomUUID, randomInt } from "node:crypto";
import { institutions } from "../education/connector.mjs";
export function requireValue(ok) {
  if (!ok) throw Error("Invalid scope, state or value");
}
export function scope(actor, role) {
  requireValue(
    actor?.mfa === true &&
      actor.role === role &&
      institutions.includes(actor.org) &&
      [actor.tenant, actor.id].every(
        (k) => typeof k === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(k),
      ),
  );
  return [actor.org, actor.tenant];
}
function shuffle(rows) {
  for (let i = rows.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [rows[i], rows[j]] = [rows[j], rows[i]];
  }
  return rows;
}
// Server-internal API. Bind each instance to one verified account and one institution.
export function records(db, actor, clock = Date.now) {
  const [org, tenant] = scope(actor, "learner"),
    who = [org, tenant, actor.id];
  db.exec(`CREATE TABLE IF NOT EXISTS practice(org TEXT,tenant TEXT,person TEXT,id TEXT,body TEXT,PRIMARY KEY(org,tenant,person,id));
 CREATE TABLE IF NOT EXISTS events(org TEXT,tenant TEXT,person TEXT,id TEXT,body TEXT,sent INTEGER DEFAULT 0,PRIMARY KEY(org,tenant,person,id))`);
  const root =
    "https://omniqora.itechlounge.co.uk/education/" + org + "/" + tenant;
  function event(s, verb, result) {
    const statement = {
      id: randomUUID(),
      actor: { objectType: "Agent", account: { homePage: root, name: who[2] } },
      verb: {
        id: "http://adlnet.gov/expapi/verbs/" + verb,
        display: { "en-GB": verb },
      },
      object: {
        objectType: "Activity",
        id: root + "/practice/" + encodeURIComponent(s.edition),
      },
      context: { registration: s.id },
      timestamp: new Date(clock()).toISOString(),
      ...(result ? { result } : {}),
    };
    db.prepare(
      "INSERT INTO events(org,tenant,person,id,body) VALUES(?,?,?,?,?)",
    ).run(...who, statement.id, JSON.stringify(statement));
  }
  function write(fn) {
    db.exec("SAVEPOINT practice_change");
    try {
      const out = fn();
      db.exec("RELEASE practice_change");
      return out;
    } catch (e) {
      db.exec("ROLLBACK TO practice_change; RELEASE practice_change");
      throw e;
    }
  }
  function save(s) {
    db.prepare("INSERT OR REPLACE INTO practice VALUES(?,?,?,?,?)").run(
      ...who,
      s.id,
      JSON.stringify(s),
    );
  }
  function read(id) {
    const row = db
      .prepare(
        "SELECT body FROM practice WHERE org=? AND tenant=? AND person=? AND id=?",
      )
      .get(...who, id);
    requireValue(row);
    return JSON.parse(row.body);
  }
  function view(s) {
    const { id, edition, deadline, revision, answers, result } = s;
    return {
      id,
      edition,
      deadline,
      revision,
      answers,
      result,
      items: s.items.map(({ prompt, options, outcome }) => ({
        prompt,
        options,
        outcome,
      })),
    };
  }
  function start(edition, bank, blueprint, minutes, extra = 0) {
    requireValue(
      typeof edition === "string" &&
        edition.trim() &&
        edition.length < 180 &&
        Number.isInteger(minutes) &&
        minutes >= 1 &&
        minutes <= 240 &&
        Number.isInteger(extra) &&
        extra >= 0 &&
        extra <= 180,
    );
    const items = [];
    requireValue(
      Array.isArray(bank) &&
        bank.length <= 2000 &&
        new Set(bank.map((q) => q.prompt)).size === bank.length,
    );
    for (const [outcome, n] of Object.entries(blueprint)) {
      const pool = shuffle(bank.filter((q) => q.outcome === outcome));
      requireValue(
        outcome.trim() && Number.isInteger(n) && n > 0 && n <= pool.length,
      );
      for (const q of pool.slice(0, n)) {
        requireValue(
          typeof q.prompt === "string" &&
            q.prompt.trim() &&
            Array.isArray(q.options) &&
            q.options.length >= 2 &&
            q.options.every((x) => typeof x === "string" && x.trim()) &&
            new Set(q.options).size === q.options.length &&
            Number.isInteger(q.key) &&
            q.options[q.key],
        );
        const options = shuffle([...q.options]);
        items.push({
          prompt: q.prompt,
          options,
          outcome,
          key: options.indexOf(q.options[q.key]),
        });
      }
    }
    requireValue(items.length > 0 && items.length <= 200);
    const s = {
      id: randomUUID(),
      edition,
      deadline: clock() + 60000 * (minutes + extra),
      items: shuffle(items),
      revision: 0,
      answers: items.map(() => null),
    };
    return write(() => {
      save(s);
      event(s, "initialized");
      return view(s);
    });
  }
  function update(id, revision, change, finish = false) {
    return write(() => {
      const s = read(id);
      if (s.result) return view(s);
      const expired = clock() >= s.deadline;
      if (!expired && change) {
        requireValue(
          revision === s.revision &&
            Number.isInteger(change.index) &&
            Number.isInteger(change.choice) &&
            s.items[change.index]?.options[change.choice],
        );
        s.answers[change.index] = change.choice;
        s.revision++;
      }
      if (expired || finish) {
        requireValue(expired || revision === s.revision);
        const missed = s.items.filter((q, i) => s.answers[i] !== q.key);
        const raw = s.items.length - missed.length,
          max = s.items.length;
        s.result = {
          raw,
          max,
          expired,
          revise: [...new Set(missed.map((q) => q.outcome))],
        };
        s.revision++;
        event(s, "completed", {
          completion: true,
          score: { raw, max, min: 0, scaled: raw / max },
        });
      }
      save(s);
      return view(s);
    });
  }
  function pending() {
    return db
      .prepare(
        "SELECT body FROM events WHERE org=? AND tenant=? AND person=? AND sent=0 ORDER BY rowid",
      )
      .all(...who)
      .map((x) => JSON.parse(x.body));
  }
  // Only inject a server-configured, institution-bound transport. No endpoint from course data.
  async function drain(transport) {
    for (const statement of pending()) {
      const response = await transport({
        org,
        tenant,
        method: "PUT",
        path: "statements?statementId=" + statement.id,
        headers: {
          "X-Experience-API-Version": "1.0.3",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(statement),
      });
      if (response?.status !== 204) break;
      db.prepare(
        "UPDATE events SET sent=1 WHERE org=? AND tenant=? AND person=? AND id=?",
      ).run(...who, statement.id);
    }
    return pending().length;
  }
  return {
    start,
    resume: (id) => update(id),
    answer: (id, rev, change) => update(id, rev, change),
    submit: (id, rev) => update(id, rev, null, true),
    pending,
    drain,
  };
}
export function analytics(db, actor, edition) {
  const ids = scope(actor, "assessor");
  const results = db
    .prepare("SELECT body FROM practice WHERE org=? AND tenant=?")
    .all(...ids)
    .map((r) => JSON.parse(r.body))
    .filter((s) => s.edition === edition && s.result);
  const byPrompt = new Map();
  for (const s of results)
    s.items.forEach((item, i) => {
      const list = byPrompt.get(item.prompt) || [];
      const x = Number(item.key === s.answers[i]);
      list.push({
        x,
        y: (s.result.raw - x) / Math.max(1, s.result.max - 1),
        choice: item.options[s.answers[i]] ?? "Skipped",
      });
      byPrompt.set(item.prompt, list);
    });
  return [...byPrompt].map(([prompt, rows]) => {
    const sum = (f) => rows.reduce((a, r) => a + f(r), 0),
      n = rows.length,
      p = sum((r) => r.x) / n,
      m = sum((r) => r.y) / n;
    const denominator = Math.sqrt(
      sum((r) => (r.x - p) ** 2) * sum((r) => (r.y - m) ** 2),
    );
    return {
      prompt,
      n,
      proportionCorrect: p,
      correctedCorrelation:
        denominator && n >= 10
          ? sum((r) => (r.x - p) * (r.y - m)) / denominator
          : null,
      choices: Object.fromEntries(
        [...new Set(rows.map((r) => r.choice))].map((c) => [
          c,
          sum((r) => Number(c === r.choice)),
        ]),
      ),
    };
  });
}
