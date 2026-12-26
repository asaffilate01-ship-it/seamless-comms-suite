import {progressView,progress} from "./progression.mjs";
import {desk,change} from "./casework.mjs";
import { createHash } from "node:crypto";
import { requireValue as check } from "../portability/records.mjs";
const ref = (v) => typeof v === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(v);
const amount = (v) => Number.isSafeInteger(v) && v > 0 && v <= 1000000000;
const day = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
const money = { UK: "GBP", DE: "EUR", PK: "PKR" };
const timezones = {
  UK: "Europe/London",
  DE: "Europe/Berlin",
  PK: "Asia/Karachi",
};
const elapsed = (a, b) => (Date.parse(a) - Date.parse(b)) / 86400000;
export function lifecycle(db, config, now = Date.now) {
  db.exec(`CREATE TABLE IF NOT EXISTS lifecycle(run TEXT PRIMARY KEY,body TEXT);
 CREATE TABLE IF NOT EXISTS changes(run TEXT,request TEXT,fingerprint TEXT,actor TEXT,at INTEGER,action TEXT,reason TEXT,PRIMARY KEY(run,request));
 CREATE TABLE IF NOT EXISTS payment_refs(reference TEXT PRIMARY KEY,run TEXT);
 CREATE TABLE IF NOT EXISTS reservations(resource TEXT,start INTEGER,finish INTEGER,run TEXT,lesson INTEGER,PRIMARY KEY(resource,start));
 CREATE TABLE IF NOT EXISTS opened(run TEXT,lesson INTEGER,PRIMARY KEY(run,lesson));`);
  const one = (q, ...a) => db.prepare(q).get(...a),
    sql = (q, ...a) => db.prepare(q).run(...a);
  function context(id, actor) {
    const r = config.runs[id];
    check(
      r &&
        actor.org === config.org &&
        actor.tenant === config.tenant &&
        actor.mfa &&
        Object.hasOwn(r.staff, actor.role) &&
        actor.id === r.staff[actor.role],
    );
    const s = JSON.parse(
      one("SELECT body FROM lifecycle WHERE run=?", id)?.body || "null",
    ) || {
      revision: 0,
      admission: "new",
      fees: [],
      assets: [],
      timesheets: [],
      modules: [],
    };
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: timezones[r.market],
    }).format(now());
    const contract = (code) => {
      const c = config.contracts?.[code];
      return ref(code) &&
        c?.verified === true &&
        c.tenant === config.tenant &&
        c.org === config.org &&
        c.currency === money[r.market] &&
        c.run === id &&
        ref(c.evidence) &&
        ref(c.funder) &&
        ref(c.contact) &&
        day(c.validFrom) &&
        day(c.validTo) &&
        c.validFrom <= today &&
        today <= c.validTo
        ? c
        : null;
    };
    const rows = s.fees.map((f) => {
      const funded = f.payer !== "learner",
        c = funded ? contract(f.contract) : null;
      const entries = Array.isArray(c?.instalments)
        ? c.instalments.filter((x) => x?.reference === f.reference)
        : [];
      const schedule = entries.length === 1 && entries.find(
        (x) =>
          x.reference === f.reference &&
          x.minor === f.minor &&
          day(x.due) &&
          day(x.claimBy) &&
          x.claimBy <= x.due &&
          c.payer === f.payer,
      );
      const due = funded ? schedule?.due : f.due,
        days = due ? elapsed(today, due) : null,
        balance = f.minor - f.paid;
      const protectedAccount = f.dispute || f.arrangement;
      const liability = r.personalLiability;
      const verified =
        !funded &&
        liability?.verified === true &&
        liability.evidence === f.evidence &&
        liability.learner === r.staff.learner &&
        Number.isSafeInteger(liability.maxMinor) &&
        liability.maxMinor >=
          s.fees
            .filter((x) => x.payer === "learner")
            .reduce((n, x) => n + x.minor, 0);
      const eligible = verified && balance > 0 && !protectedAccount && days > 7;
      let next = "Upcoming";
      if (!balance) next = "Settled";
      else if (!funded && !verified) next = "Verify personal liability";
      else if (funded && !schedule)
        next = "Verify contract, schedule and contact";
      else if (protectedAccount) next = "Protected account review";
      else if (funded && !f.claim)
        next =
          today >= schedule.claimBy
            ? "Claim due · review evidence"
            : "Prepare claim";
      else if (funded && days > 0)
        next =
          f.followUp && today < f.followUp
            ? "Await funder response"
            : "Follow up with funder";
      else if (eligible)
        next = f.hold ? "Restriction active" : "Director review required";
      else if (days > 0) next = "Grace period";
      else if (days === 0) next = "Due today";
      return {
        ...f,
        due,
        days,
        balance,
        eligible,
        reminder:
          verified &&
          !protectedAccount &&
          balance > 0 &&
          days >= 0 &&
          !f.hold &&
          (!f.reminded || elapsed(today, f.reminded) >= 7)
            ? days === 0
              ? "Due today"
              : "Overdue balance"
            : null,
        blocked: !!(eligible && f.hold),
        next,
        ...(schedule
          ? { contact: c.contact, funder: c.funder, claimBy: schedule.claimBy }
          : {}),
      };
    });
    return { s, rows, today, r };
  }
  function view(id, actor) {
    const { s, rows, r, today } = context(id, actor),
      role = actor.role;
    const out = { ...desk(s,role,today,actor.org), ...progressView(s, actor), revision: s.revision, currency: money[r.market] };
    if (["registrar", "director", "learner"].includes(role))
      out.admission = s.admission;
    if (["director", "moderator", "assessor"].includes(role))
      out.incidents = s.incidents ?? [];
    if (["finance", "director"].includes(role)) out.fees = rows;
    if (["registrar", "director"].includes(role)) {
      out.caseHistory = s.history ?? [];
      out.tasks = (s.tasks ?? []).map((x) => ({
        ...x,
        overdue: !x.closed && x.date < today,
      }));
      out.correspondence = Object.values(config.mailIndex ?? {})
        .filter(
          (x) =>
            x?.verified === true &&
            x.org === config.org &&
            x.tenant === config.tenant &&
            x.run === id &&
            x.mailbox === r.mailbox &&
            ref(r.mailbox) &&
            ref(x.thread) &&
            ref(x.receipt) &&
            ["incoming", "outgoing"].includes(x.direction) &&
            day(x.date),
        )
        .map(({ direction, date, thread, receipt }) => ({
          direction,
          date,
          thread,
          receipt,
        }));
    }
    if (role === "learner")
      out.fees = rows
        .filter((f) => f.payer === "learner")
        .map(({ reference, due, balance, next, blocked }) => ({
          reference,
          due,
          balance,
          next,
          blocked,
        }));
    if (["director", "registrar", "tutor"].includes(role))
      out.assets = s.assets;
    if (["director", "tutor", "finance"].includes(role))
      out.timesheets = s.timesheets;
    if (["director", "assessor", "moderator"].includes(role))
      out.modules = s.modules;
    if (role === "learner")
      out.modules = s.modules
        .filter((x) => x.confirmed)
        .map(({ lesson, score, minutes }) => ({ lesson, score, minutes }));
    if (["director", "learner", "registrar"].includes(role))
      out.graduation = s.graduation;
    if (role === "director")
      out.audit = db
        .prepare(
          "SELECT action,at,reason FROM changes WHERE run=? ORDER BY rowid DESC LIMIT 100",
        )
        .all(id);
    return out;
  }
  function apply(
    id,
    actor,
    { request, revision, action, payload: p },
    academic,
  ) {
    check(
      ref(request) &&
        ref(action) &&
        typeof p?.reason === "string" &&
        p.reason.trim().length >= 4 &&
        p.reason.length <= 1200,
    );
    const fp = createHash("sha256")
      .update(JSON.stringify([actor.id, revision, action, p]))
      .digest("hex");
    db.exec("BEGIN IMMEDIATE");
    try {
      const prior = one(
        "SELECT fingerprint FROM changes WHERE run=? AND request=?",
        id,
        request,
      );
      const { s, rows, today, r } = context(id, actor);
      if (prior) {
        check(prior.fingerprint === fp);
        db.exec("COMMIT");
        return view(id, actor);
      }
      check(revision === s.revision);
      const gate = (...roles) => check(roles.includes(actor.role));
      const f = s.fees.find((x) => x.reference === p.reference),
        row = rows.find((x) => x.reference === p.reference);
      const slot = () =>
        one(
          "SELECT * FROM edu_session WHERE org=? AND tenant=? AND run=? AND lesson=?",
          actor.org,
          actor.tenant,
          id,
          p.lesson,
        );
      if (["requestSupport","withdrawSupport","advanceSupport"].includes(action)) {
        progress(s, actor, action, p, today, request);
      } else if (["openAction","checkAction","commentSlide","replySlide","resolveSlide"].includes(action)){
        change(s,actor,action,p,today,academic,request);
      } else if (["enquiry", "apply", "offer", "accept", "decline"].includes(action)) {
        gate("registrar");
        const map = {
          enquiry: ["new", "enquiry"],
          apply: ["enquiry", "application"],
          offer: ["application", "offered"],
          accept: ["offered", "accepted"],
          decline: ["offered", "declined"],
        };
        check(s.admission === map[action][0] && ref(p.evidence));
        s.admission = map[action][1];
        (s.history ??= []).push({ action, evidence: p.evidence });
      } else if (action === "observe") {
        gate("assessor", "moderator");
        check(
          ["studying", "assessing", "decision"].includes(academic?.phase) &&
            ref(p.evidence) &&
            !s.incidents?.some((x) => x.reference === p.evidence),
        );
        (s.incidents ??= []).push({
          reference: p.evidence,
          observer: actor.id,
          reason: p.reason,
          at: now(),
        });
      } else if (action === "resolveObservation") {
        gate("director");
        const item = s.incidents?.find((x) => x.reference === p.reference);
        check(
          item &&
            item.observer !== actor.id &&
            !item.resolution &&
            ref(p.evidence),
        );
        item.resolution = {
          at: now(),
          by: actor.id,
          evidence: p.evidence,
          reason: p.reason,
        };
      } else if (action === "task") {
        gate("registrar", "director");
        check(
          day(p.date) &&
            ref(p.evidence) &&
            s.admission !== "new" &&
            !(s.tasks ?? []).some((x) => x.id === p.evidence),
        );
        (s.tasks ??= []).push({
          id: p.evidence,
          date: p.date,
          reason: p.reason,
          by: actor.role,
        });
      } else if (action === "completeTask") {
        gate("registrar", "director");
        const item = s.tasks?.find((x) => x.id === p.task);
        check(item && !item.closed && ref(p.evidence));
        item.closed = p.evidence;
      } else if (action === "reminder") {
        gate("finance");
        check(row?.reminder && ref(p.evidence));
        f.reminded = today;
        (f.reminderHistory ??= []).push({ date: today, evidence: p.evidence });
      } else if (action === "invoice") {
        gate("finance");
        check(
          academic?.budget != null &&
            !f &&
            ref(p.reference) &&
            amount(p.minor) &&
            ["learner", "employer", "funder"].includes(p.payer) &&
            ref(p.evidence),
        );
        check(
          s.fees.reduce((n, x) => n + x.minor, 0) + p.minor <= academic.budget,
        );
        if (p.payer === "learner")
          check(
            day(p.due) &&
              academic.route === "private" &&
              r.personalLiability?.verified === true &&
              r.personalLiability.evidence === p.evidence &&
              r.personalLiability.learner === r.staff.learner &&
              r.personalLiability.maxMinor >=
                p.minor +
                  s.fees
                    .filter((x) => x.payer === "learner")
                    .reduce((n, x) => n + x.minor, 0),
          );
        else check(ref(p.contract));
        s.fees.push({
          reference: p.reference,
          payer: p.payer,
          minor: p.minor,
          paid: 0,
          evidence: p.evidence,
          ...(p.payer === "learner"
            ? { due: p.due }
            : { contract: p.contract }),
        });
      } else if (action === "allocate") {
        gate("finance");
        check(f && amount(p.minor) && p.minor <= row.balance && ref(p.receipt));
        const receipt = config.receipts?.[p.receipt];
        check(
          receipt?.verified === true &&
            receipt.org === actor.org &&
            receipt.tenant === actor.tenant &&
            receipt.run === id &&
            receipt.invoice === f.reference &&
            receipt.currency === money[r.market] &&
            receipt.minor === p.minor &&
            receipt.settled === true,
        );
        sql("INSERT INTO payment_refs VALUES(?,?)", p.receipt, id);
        f.paid += p.minor;
        (f.receipts ??= []).push(p.receipt);
        delete f.hold;
      } else if (
        ["dispute", "arrangement", "resolve", "restrict", "restore"].includes(
          action,
        )
      ) {
        check(f && row.balance && ref(p.evidence));
        if (action === "restrict") {
          gate("director");
          check(row.eligible && !row.blocked);
          f.hold = p.evidence;
        } else {
          delete f.hold;
          if (action === "resolve") {
            gate("director");
            delete f.dispute;
            delete f.arrangement;
          } else if (action === "restore") gate("director", "finance");
          else {
            gate("finance", "director");
            f[action] = p.evidence;
          }
        }
      } else if (action === "claim" || action === "followUp") {
        gate("finance");
        check(
          f &&
            row.contact &&
            row.balance &&
            !f.arrangement &&
            !f.dispute &&
            ref(p.evidence),
        );
        if (action === "claim") {
          check(!f.claim);
          f.claim = p.evidence;
        } else {
          check(
            row.next === "Follow up with funder" &&
              day(p.date) &&
              p.date > today,
          );
          f.followUp = p.date;
          (f.contacts ??= []).push({ at: today, evidence: p.evidence });
        }
      } else if (action === "reserve") {
        gate("registrar", "tutor");
        const meeting = slot();
        check(
          ref(p.asset) &&
            meeting &&
            meeting.finish > now() &&
            config.assets?.includes(p.asset),
        );
        check(
          !one(
            "SELECT 1 FROM reservations WHERE resource=? AND start<? AND finish>?",
            p.asset,
            meeting.finish,
            meeting.start,
          ),
        );
        sql(
          "INSERT INTO reservations VALUES(?,?,?,?,?)",
          p.asset,
          meeting.start,
          meeting.finish,
          id,
          p.lesson,
        );
        s.assets.push({ asset: p.asset, lesson: p.lesson });
      } else if (action === "timesheet") {
        gate("tutor");
        const meeting = slot(),
          terms = config.staffTerms?.[actor.id];
        check(
          meeting?.teacher === actor.id &&
            meeting.finish <= now() &&
            ref(p.evidence) &&
            terms?.verified === true &&
            terms.currency === money[r.market] &&
            amount(terms.hourlyMinor) &&
            ref(terms.contract) &&
            !s.timesheets.some((x) => x.lesson === p.lesson),
        );
        const minutes = (meeting.finish - meeting.start) / 60000;
        check(Number.isSafeInteger(minutes) && minutes > 0 && minutes <= 1440);
        s.timesheets.push({
          lesson: p.lesson,
          minutes,
          minor: Math.round((minutes * terms.hourlyMinor) / 60),
          evidence: p.evidence,
          contract: terms.contract,
        });
      } else if (action === "approveHours") {
        gate("director");
        const line = s.timesheets.find((x) => x.lesson === p.lesson);
        check(line && !line.approved && ref(p.evidence));
        line.approved = p.evidence;
      } else if (action === "assess") {
        gate("assessor");
        check(
          ["assessing", "decision"].includes(academic?.phase) &&
            ref(p.evidence) &&
            Number.isInteger(p.lesson) &&
            slot() &&
            Number.isInteger(p.score) &&
            p.score >= 0 &&
            p.score <= 100 &&
            !s.modules.some((x) => x.lesson === p.lesson),
        );
        s.modules.push({
          lesson: p.lesson,
          score: p.score,
          evidence: p.evidence,
        });
      } else if (action === "verifyModule") {
        gate("moderator");
        const m = s.modules.find((x) => x.lesson === p.lesson);
        check(
          m &&
            !m.confirmed &&
            ref(p.evidence) &&
            Number.isInteger(p.minutes) &&
            p.minutes >= 0 &&
            p.minutes <= 1440,
        );
        m.confirmed = p.evidence;
        m.minutes = p.minutes;
      } else if (action === "graduate") {
        gate("director");
        check(
          !s.graduation &&
            academic?.phase === "closed" &&
            s.modules.length === academic.lessons &&
            s.modules.every((m) => m.confirmed) &&
            ref(p.evidence),
        );
        if(r.plan==="care16")check(s.modules.every(m=>s.casework?.some(a=>a.kind==="competence"&&a.lesson===m.lesson&&a.closed&&a.by!==a.closed.by)));
        s.graduation = {
          date: today,
          minutes: s.modules.reduce((n, m) => n + m.minutes, 0),
          status: "Internal completion only",
          board: p.evidence,
        };
      } else throw Error("Unsupported operation");
      s.revision++;
      sql(
        "INSERT OR REPLACE INTO lifecycle VALUES(?,?)",
        id,
        JSON.stringify(s),
      );
      sql(
        "INSERT INTO changes VALUES(?,?,?,?,?,?,?)",
        id,
        request,
        fp,
        actor.id,
        now(),
        action,
        p.reason,
      );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    return view(id, actor);
  }
  function access(id, actor, lesson, open = false) {
    const { rows } = context(id, actor);
    check(actor.role === "learner" && Number.isInteger(lesson) && lesson >= 0);
    const previous = one(
      "SELECT 1 FROM opened WHERE run=? AND lesson=?",
      id,
      lesson,
    );
    if (!previous && rows.some((x) => x.blocked)) return false;
    if (open) sql("INSERT OR IGNORE INTO opened VALUES(?,?)", id, lesson);
    return true;
  }
  function remember(id, actor, lesson) {
    context(id, actor);
    check(actor.role === "learner" && Number.isInteger(lesson) && lesson >= 0);
    sql("INSERT OR IGNORE INTO opened VALUES(?,?)", id, lesson);
  }
  return { view, apply, access, remember };
}
