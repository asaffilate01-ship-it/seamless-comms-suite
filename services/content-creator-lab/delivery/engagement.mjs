import { requireValue as check } from "../portability/records.mjs";
import { createHash } from "node:crypto";

const fingerprint = (x) =>
  createHash("sha256").update(JSON.stringify(x)).digest("hex");
const valid = (x) => typeof x === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(x);
const message = (x, n) => typeof x === "string" && x.trim() && x.length <= n;
// A group is explicit server configuration. Without a group only this registration participates.
export function engagement(db, config, clock = Date.now) {
  db.exec(`CREATE TABLE IF NOT EXISTS study_activity(run TEXT PRIMARY KEY,person TEXT,at INTEGER);
 CREATE TABLE IF NOT EXISTS lesson_poll(id TEXT PRIMARY KEY,channel TEXT,question TEXT,options TEXT,opened INTEGER,ended INTEGER);
 CREATE UNIQUE INDEX IF NOT EXISTS active_lesson_poll ON lesson_poll(channel) WHERE ended IS NULL;
 CREATE TABLE IF NOT EXISTS lesson_vote(poll TEXT,person TEXT,choice INTEGER,PRIMARY KEY(poll,person));
 CREATE TABLE IF NOT EXISTS lesson_event(channel TEXT,request TEXT,digest TEXT,action TEXT,at INTEGER,PRIMARY KEY(channel,request));`);
  const one = (q, ...a) => db.prepare(q).get(...a);
  const run = (q, ...a) => db.prepare(q).run(...a);
  return (id, actor, view, course, command) => {
    const reg = config.runs[id];
    check(
      reg &&
        actor.mfa &&
        actor.org === config.org &&
        actor.tenant === config.tenant &&
        ["learner", "tutor"].includes(actor.role) &&
        reg.staff[actor.role] === actor.id &&
        view?.phase === "studying",
    );
    const teach = actor.role === "tutor";
    check(reg.pollGroup === undefined || valid(reg.pollGroup));
    const channel = fingerprint([
      actor.org,
      actor.tenant,
      reg.staff.tutor,
      reg.pollGroup ? ["group", reg.pollGroup] : ["run", id],
      reg.plan,
      course,
    ]);
    const latest = () =>
      one(
        "SELECT * FROM lesson_poll WHERE channel=? ORDER BY rowid DESC LIMIT 1",
        channel,
      );
    if (command) {
      const { action, request, payload: p } = command;
      check(
        valid(request) &&
          p &&
          ["pollOpen", "pollClose", "pollVote"].includes(action),
      );
      const digest = fingerprint([actor.id, action, p]);
      db.exec("BEGIN IMMEDIATE");
      try {
        const previous = one(
          "SELECT digest FROM lesson_event WHERE channel=? AND request=?",
          channel,
          request,
        );
        if (previous) check(previous.digest === digest);
        else {
          const row = latest();
          if (action === "pollOpen") {
            check(
              teach &&
                (!row || row.ended !== null) &&
                message(p.question, 240) &&
                Array.isArray(p.options) &&
                p.options.length >= 2 &&
                p.options.length <= 6 &&
                p.options.every((x) => message(x, 100)) &&
                new Set(p.options.map((x) => x.trim().toLowerCase())).size ===
                  p.options.length,
            );
            run(
              "INSERT INTO lesson_poll VALUES(?,?,?,?,?,NULL)",
              fingerprint([channel, request]),
              channel,
              p.question,
              JSON.stringify(p.options),
              clock(),
            );
          } else {
            check(row && row.id === p.poll && row.ended === null);
            if (action === "pollClose") {
              check(teach);
              run("UPDATE lesson_poll SET ended=? WHERE id=?", clock(), row.id);
            } else {
              check(
                !teach &&
                  Number.isInteger(p.choice) &&
                  p.choice >= 0 &&
                  p.choice < JSON.parse(row.options).length,
              );
              const person = fingerprint([actor.id, row.id]);
              run(
                "INSERT OR IGNORE INTO lesson_vote VALUES(?,?,?)",
                row.id,
                person,
                p.choice,
              );
              check(
                one(
                  "SELECT choice FROM lesson_vote WHERE poll=? AND person=?",
                  row.id,
                  person,
                ).choice === p.choice,
              );
            }
          }
          run(
            "INSERT INTO lesson_event VALUES(?,?,?,?,?)",
            channel,
            request,
            digest,
            action,
            clock(),
          );
        }
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    }
    const row = latest();
    if (!row) return { grouped: !!reg.pollGroup };
    const options = JSON.parse(row.options),
      closed = row.ended !== null;
    const counts = teach
      ? options.map(
          (_, i) =>
            one(
              "SELECT count(*) n FROM lesson_vote WHERE poll=? AND choice=?",
              row.id,
              i,
            ).n,
        )
      : undefined;
    return {
      grouped: !!reg.pollGroup,
      id: row.id,
      question: row.question,
      options,
      closed,
      counts,
      choice: teach
        ? undefined
        : one(
            "SELECT choice FROM lesson_vote WHERE poll=? AND person=?",
            row.id,
            fingerprint([actor.id, row.id]),
          )?.choice,
    };
  };
}

export function recordSummary(
  db,
  config,
  id,
  actor,
  academic,
  info,
  now = Date.now(),
) {
  const reg = config.runs[id];
  check(
    reg &&
      actor.org === config.org &&
      actor.tenant === config.tenant &&
      actor.mfa &&
      reg.staff[actor.role] === actor.id,
  );
  const get = (sql, ...args) => db.prepare(sql).all(...args);
  if (["director", "registrar", "learner"].includes(actor.role)) {
    const history = get(
      "SELECT action,at FROM edu_decision WHERE org=? AND tenant=? AND run=? ORDER BY revision",
      actor.org,
      actor.tenant,
      id,
    ).filter((x) =>
      [
        "enrol",
        "session",
        "attend",
        "submit",
        "appeal",
        "acknowledge",
        "close",
      ].includes(x.action),
    );
    const office = get(
      "SELECT action,at FROM changes WHERE run=? ORDER BY rowid",
      id,
    ).filter((x) =>
      ["enquiry", "apply", "offer", "accept", "decline", "graduate"].includes(
        x.action,
      ),
    );
    info.history = [...history, ...office].sort(
      (a, b) => new Date(a.at) - new Date(b.at),
    );
  }
  if (
    ["tutor", "registrar", "director"].includes(actor.role) &&
    academic?.phase === "studying"
  ) {
    const attended = new Set(
      JSON.parse(
        get(
          "SELECT state FROM edu_run WHERE org=? AND tenant=? AND run=?",
          actor.org,
          actor.tenant,
          id,
        )[0].state,
      ).attended.map((r) => r.lesson),
    );
    const due = academic.sessions.filter(
      (x) => x.finish <= now && !attended.has(x.lesson),
    );
    info.followUp = due.map((x) => ({
      lesson: x.lesson,
      finish: x.finish,
      ref: "register-" + x.lesson,
    }));
  }
  info.gradePreview = gradePreview(actor, id, academic, info);
  if (
    ["director", "registrar", "tutor"].includes(actor.role) &&
    academic?.phase === "studying"
  ) {
    const configRule = reg.supportRule;
    if (
      configRule?.enabled === true &&
      Number.isInteger(configRule.days) &&
      configRule.days >= 1 &&
      configRule.days <= 365 &&
      valid(configRule.evidence)
    ) {
      const started = get(
        "SELECT at FROM edu_decision WHERE org=? AND tenant=? AND run=? AND action='session' ORDER BY revision LIMIT 1",
        actor.org,
        actor.tenant,
        id,
      )[0];
      const last = get(
        "SELECT at FROM exam_log WHERE run=? AND action IN ('start','submit') ORDER BY rowid DESC LIMIT 1",
        id,
      )[0];
      const activity = get(
        "SELECT at FROM study_activity WHERE run=? AND person=?",
        id,
        reg.staff.learner,
      )[0];
      const since = Math.max(
        Math.min(...academic.sessions.map((x) => x.start)),
        Date.parse(started?.at) || 0,
        last?.at || 0,
        activity?.at || 0,
      );
      const days = Math.floor((now - since) / 86400000);
      if (
        since &&
        days >= configRule.days &&
        Date.parse(configRule.pauseUntil ?? "1970-01-01") <= now
      ) {
        info.supportSignal = {
          days,
          threshold: configRule.days,
          ref: "support-" + since,
        };
      }
    }
  }
  return info;
}

// Review-only mapping for synthetic LTI Assignment and Grade Services conformance exercises.
// The identifier is a local fixture and must never be sent as a platform subject.
export function gradePreview(actor, id, academic, info) {
  const t = academic?.transcript;
  if (
    actor.role !== "director" ||
    academic?.phase !== "closed" ||
    !info.graduation ||
    !t
  )
    return;
  check(
    Number.isSafeInteger(t.maximum) &&
      t.maximum > 0 &&
      Number.isSafeInteger(t.total) &&
      t.total >= 0 &&
      t.total <= t.maximum,
  );
  return {
    mode: "synthetic-only",
    mediaType: "application/vnd.ims.lis.v1.score+json",
    score: {
      userId:
        "fixture-" +
        fingerprint([actor.tenant, actor.org, id, t.reference]).slice(0, 16),
      scoreGiven: t.total,
      scoreMaximum: t.maximum,
      timestamp: new Date(t.date).toISOString(),
      activityProgress: "Completed",
      gradingProgress: "FullyGraded",
    },
  };
}
