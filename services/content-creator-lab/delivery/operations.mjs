import { planner } from "./planning.mjs";
import { createHash } from "node:crypto";
import { advance } from "../curriculum/assessment.mjs";
import { schools, validate } from "../web/course.js";
import { scope, requireValue as check } from "../portability/records.mjs";
const roles = [
  "author",
  "reviewer",
  "registrar",
  "finance",
  "tutor",
  "learner",
  "assessor",
  "moderator",
  "appealReviewer",
  "director",
];
const modes = ["classroom", "live", "self-study", "recorded"];
const routes = ["private", "employer", "adult", "apprenticeship", "public"];
const ref = (v) => typeof v === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(v);
const note = (v) =>
  typeof v === "string" && v.trim().length >= 4 && v.length <= 1200;
const money = (v) => Number.isSafeInteger(v) && v >= 0 && v < 1000000000;
const hash = (v) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
export function operations(db, staff, now = () => Date.now(), policy, seats, classroom = []) {
  check(
    roles.every((r) => ref(staff[r])) &&
      new Set(roles.map((r) => staff[r])).size === roles.length,
  );
  db.exec(`create table if not exists edu_run(org text,tenant text,run text,revision integer,state text,primary key(org,tenant,run));
 create table if not exists edu_editions(org text, tenant text, run text,revision integer, body text,primary key(org,tenant,run,revision));
 create table if not exists edu_decision(org text,tenant text,run text,request text,revision integer,fingerprint text,actor text,action text,reason text,at text,primary key(org,tenant,run,request),unique(org,tenant,run,revision));
 create table if not exists edu_session(org text,tenant text,run text,lesson integer,teacher text,room text,start integer,finish integer,mode text,primary key(org,tenant,run,lesson));`);
  function auth(actor, key) {
    check(
      roles.includes(actor.role) && actor.id === staff[actor.role] && ref(key),
    );
    return [...scope(actor, actor.role), key];
  }
  function read(ids) {
    const row = db
      .prepare("select state from edu_run where org=? and tenant=? and run=?")
      .get(...ids);
    return row && JSON.parse(row.state);
  }
  function view(actor, key) {
    const ids = auth(actor, key),
      s = read(ids);
    if (!s) return null;
    const role = actor.role;
    const result = {
      ...(s.approval && role==="reviewer"?{releaseActive:s.approval.approved}:{}),
      title: s.title,
      version: s.version,
      phase: s.phase,
      revision: s.revision,
      mode: s.mode,
      lessons: s.lessons,
      completed: s.attended.length,
      stage: s.review?.phase,
      notifications: s.messages.filter((m) => m.to === role || m.from === role),
    };
    if (policy !== undefined && ["tutor","director","registrar"].includes(role) &&
        ["planned","studying"].includes(s.phase)) {
      result.options = planner(db,ids,staff.tutor,policy,seats,now()).suggestions(s.minutes);
      result.feedback = result.options.length
        ? "Available sessions · provisional · UTC · " + result.options.map(x=>
          new Date(x.start).toISOString().slice(0,16).replace("T"," ")+" · "+x.room+" · "+x.mode
        ).join(" / ")
        : "No verified slot in the next seven days. Check tutor availability, capacity and room hours.";
    }
    if (["tutor","registrar","director"].includes(role)) {
      result.moves=s.moves??[];
      result.canMove=role==="tutor" && policy!==undefined && s.phase==="studying";
    }
    if (["registrar", "finance", "director"].includes(role))
      Object.assign(result, {
        route: s.route,
        budget: s.budget,
        net: s.net,
        difference: s.budget === undefined ? null : s.budget - s.net,
        currency: s.currency,
      });
    if (["author", "reviewer", "director"].includes(role))
      result.mapping = s.mapping;
    if (["tutor", "learner", "registrar", "director"].includes(role))
      result.sessions = db
        .prepare(
          "select lesson,mode,start,finish,room from edu_session where org=? and tenant=? and run=? order by lesson",
        )
        .all(...ids);
    if(result.sessions && s.cancelledSlots)result.cancelledLessons=Object.values(s.cancelledSlots).map(({lesson,start})=>({lesson,start}));
    for (const slot of result.sessions??[]) {
      const last=s.moves?.findLast(m=>m.lesson===slot.lesson);
      const cancelled = actor.org === "traindirekt" &&
        s.tdDecisions?.findLast(d => d.lesson === slot.lesson && d.action === "tdCancel");
      if (last || cancelled)
        slot.moveRevision = Math.max(last?.revision ?? 0, cancelled?.revision ?? 0);
    }
    if (
      ["moderator", "appealReviewer", "assessor", "director"].includes(role)
    ) {
      result.work = s.work;
      result.marks = s.review?.marks;
      result.rubric = s.review?.rubric;
    }
    if (["reviewer", "moderator", "director", "appealReviewer"].includes(role))
      result.log = db
        .prepare(
          "select revision,action,at from edu_decision where org=? and tenant=? and run=? order by revision",
        )
        .all(...ids);
    if (role === "learner" && s.review?.phase === "reviewed") {
      result.marks = s.review.marks;
      result.feedback = s.review.history
        .filter((x) => x.action === "mark")
        .at(-1)?.reason;
    }
    if (
      ["learner", "director", "registrar"].includes(role) &&
      s.phase === "closed"
    )
      result.transcript = s.transcript;
    if (["author", "reviewer"].includes(role))
      result.editions = [
        0,
        ...db
          .prepare(
            "select revision from edu_editions where org=? and tenant=? and run=? order by revision",
          )
          .all(...ids)
          .map((x) => x.revision),
      ];
    return result;
  }
  function apply(actor, key, request, rev, action, p = {}, approval) {
    const ids = auth(actor, key),
      [org, tenant] = ids;
    check(ref(request) && note(p.reason) && Number.isSafeInteger(rev));
    const fp = hash([actor.id, rev, action, p]),
      role = actor.role;
    db.exec("begin immediate");
    try {
      const previous = db
        .prepare(
          "select revision,fingerprint from edu_decision where org=? and tenant=? and run=? and request=?",
        )
        .get(...ids, request);
      if (previous) {
        check(previous.fingerprint === fp);
        db.exec("commit");
        return previous.revision;
      }
      let s = read(ids);
      check((s?.revision ?? 0) === rev && s?.phase !== "closed");
      const gate = (r, ...phases) =>
        check(role === r && phases.includes(s?.phase));
      const at = new Date(now()).toISOString();
      if (["tdMove", "tdCancel", "tdDecline"].includes(action)) {
        gate("tutor", "studying");
        check(
          org === "traindirekt" && policy &&
          /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(request) &&
          Number.isSafeInteger(p.lesson) && p.lesson > 0 && p.lesson <= s.lessons &&
          Number.isSafeInteger(p.previous) && ref(p.previousRoom) &&
          !s.attended.some(a => a.lesson === p.lesson) && (s.tdDecisions?.length ?? 0) < 500,
        );
        const current = db.prepare(
          "select * from edu_session where org=? and tenant=? and run=? and lesson=?",
        ).get(...ids, p.lesson);
        check(
          current && current.teacher === actor.id && current.start === p.previous &&
          current.room === p.previousRoom && current.start > now() &&
          ["classroom", "live"].includes(current.mode),
        );
        if (action === "tdMove")
          check(Number.isSafeInteger(p.finish) && p.finish === p.start + s.minutes * 60000);
        // Persist in the same transaction as the session and decision journal.
        (s.tdDecisions ??= []).push({
          request, lesson: p.lesson, action, actor: actor.id, revision: rev + 1, at,
          previous: current.start, previousRoom: current.room,
          ...(action === "tdMove" ? { start: p.start, finish: p.finish, room: p.room } : {}),
        });
      }
      if (action === "draft") {
        check(!s && role === "author");
        const course = validate(p.course, true);
        check(course.school === schools[org] && course.code === org + "-01");
        s = {
          phase: "draft",
          revision: 0,
          title: course.title,
          version: course.version,
          edition: hash(course),
          lessons: course.classes.length,
          minutes: course.minutes,
          net: 0,
          attended: [],
          messages: [],
          mapping: course.classes.map(({ ids, content }) => ({
            lesson: content.title,
            objectives: ids.map((n) => course.outcomes[n]),
          })),
        };
      } else if (action === "editLesson" || action === "restoreEdition") {
        gate("author", "draft");
        const base = validate(p.base, true);
        check(
          base.school === schools[org] &&
            base.code === org + "-01" &&
            base.classes.length === s.lessons,
        );
        const previous = edition(actor, key, base);
        check(hash(previous) === s.edition);
        const next =
          action === "restoreEdition"
            ? edition(actor, key, base, p.source)
            : previous;
        if (action === "editLesson") {
          check(
            Number.isInteger(p.index) && p.index >= 0 && p.index < s.lessons,
          );
          check(Array.isArray(p.ids) && new Set(p.ids).size === p.ids.length);
          next.classes[p.index] = { ...previous.classes[p.index], ids: p.ids, content: p.content };
        }
        next.version = base.version + "-r" + (s.revision + 1);
        const clean = validate(next, true);
        s.version = clean.version;
        s.edition = hash(clean);
        s.mapping = clean.classes.map(({ ids, content }) => ({
          lesson: content.title,
          objectives: ids.map((i) => clean.outcomes[i]),
        }));
        db.prepare("insert into edu_editions values(?,?,?,?,?)").run(
          ...ids,
          s.revision + 1,
          JSON.stringify(clean),
        );
      } else if (action === "review") {
        gate("reviewer", "draft");
        check(
          [
            "rights",
            "accuracy",
            "assessment",
            "accessibility",
            "mapping",
          ].every((k) => ref(p[k])),
        );
        s.approvals = Object.fromEntries(
          ["rights", "accuracy", "assessment", "accessibility", "mapping"].map(
            (k) => [k, p[k]],
          ),
        );
        if(approval) s.approval=approval;
        s.phase = "reviewed";
      } else if(action==="withdrawReview"){
        check(role==="reviewer" && s.approval?.approved===true && s.approval.reviewer===actor.id);
        s.approval.approved=false;
      } else if (action === "enrol") {
        gate("registrar", "reviewed");
        check(
          routes.includes(p.route) &&
            ref(p.consent) &&
            ref(p.eligibility) &&
            ref(p.supportReview) &&
            ref(p.tutorCheck),
        );
        s.route = p.route;
        s.phase = "enrolled";
        s.enrolment = [p.consent, p.eligibility, p.supportReview, p.tutorCheck];
      } else if (action === "budget") {
        gate("finance", "enrolled");
        check(
          ["GBP", "EUR", "PKR"].includes(p.currency) &&
            money(p.minor) &&
            ref(p.authority),
        );
        if (["public", "adult", "apprenticeship"].includes(s.route))
          check(ref(p.provider) && ref(p.offer) && ref(p.period));
        s.budget = p.minor;
        s.currency = p.currency;
        s.phase = "planned";
        s.fundingRefs = [p.authority, p.provider, p.offer, p.period];
        s.ledger = [];
      } else if (action === "payment" || action === "refund") {
        gate("finance", "planned", "studying", "assessing", "decision");
        check(
          money(p.minor) &&
            p.minor > 0 &&
            ref(p.reference) &&
            p.currency === s.currency &&
            !s.ledger.some((x) => x.reference === p.reference),
        );
        const amount = action === "refund" ? -p.minor : p.minor;
        check(s.net + amount >= 0 && Number.isSafeInteger(s.net + amount));
        s.net += amount;
        s.ledger.push({ amount, reference: p.reference });
      } else if (action === "tdCancel" || action === "tdDecline") {
        // Preserve all activity and the required lesson count. The lesson must be rescheduled before attendance.
        if (action === "tdCancel")
          check(db.prepare(
            "delete from edu_session where org=? and tenant=? and run=? and lesson=?",
          ).run(...ids, p.lesson).changes === 1);
      } else if (action === "moveSession" || action === "tdMove") {
        gate("tutor", "studying");
        check(policy && Number.isSafeInteger(p.lesson) && p.lesson>0 &&
          Number.isSafeInteger(p.start) && Number.isSafeInteger(p.previous) &&
          ref(p.room) && !s.attended.some(a=>a.lesson===p.lesson));
        const slot=db.prepare("select teacher,room,start,mode from edu_session where org=? and tenant=? and run=? and lesson=?").get(...ids,p.lesson);
        const time=now(), end=p.start+s.minutes*60000;
        check(slot && slot.teacher===actor.id && slot.start===p.previous && slot.start>time &&
          p.start>time && ["live","classroom"].includes(slot.mode) &&
          (p.room!==slot.room || p.start!==slot.start) && (s.moves?.length??0)<500);
        // Remove inside the existing write transaction so a room-only change
        // does not conflict with itself. Any failed check restores the old slot.
        db.prepare("delete from edu_session where org=? and tenant=? and run=? and lesson=?").run(...ids,p.lesson);
        // Match the worker and Berlin timetable even if a competing room
        // booking with different casing arrived after the proposal.
        if (action === "tdMove") {
          check(!db.prepare(
            "select 1 from edu_session where org=? and tenant=? and lower(trim(room))=lower(?) and start<? and finish>?"
          ).get(org, tenant, p.room, end, p.start));
        }
        check(planner(db,ids,actor.id,policy,seats,time).available(p.room,slot.mode,p.start,end));
        db.prepare("insert into edu_session values(?,?,?,?,?,?,?,?,?)").run(...ids,p.lesson,actor.id,p.room,p.start,end,slot.mode);
        (s.moves??=[]).push({lesson:p.lesson,from:slot.start,to:p.start,oldRoom:slot.room,room:p.room,at,revision:rev+1});
      } else if (action === "session") {
        gate("tutor", "planned", "studying");
        check(
          Number.isInteger(p.lesson) &&
            p.lesson >= 1 &&
            p.lesson <= s.lessons &&
            modes.includes(p.mode) &&
            ref(p.room) &&
            Number.isSafeInteger(p.start) &&
            p.start > 0,
        );
        const dates = p.dates ?? [p.start];
        check(
          Array.isArray(dates) &&
            dates[0] === p.start &&
            dates.length &&
            p.lesson + dates.length - 1 <= s.lessons,
        );
        for (const [i, start] of dates.entries()) {
          const lesson=p.lesson+i, prior=s.cancelledSlots?.[lesson];
          if (org === "traindirekt" &&
              s.tdDecisions?.some(d => d.lesson === lesson && d.action === "tdCancel")) {
            check(policy && start > now() && ["classroom", "live"].includes(p.mode));
          }
          if(prior){
            const matches=classroom.filter(m=>m.lesson===lesson);
            const m=matches[0];
            check(org==="skillfinch" && policy && matches.length===1 && m.active===true &&
              Date.parse(m.expires)>now() && m.replaces===prior.session && m.session!==prior.session &&
              typeof m.session==="string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(m.session) &&
              !s.previousSlots?.some(x=>x.session===m.session) &&
              p.mode===m.mode && p.room===m.room && ["classroom","live"].includes(p.mode) &&
              start>now() && (s.moves?.length??0)<500);
            (s.previousSlots??=[]).push(prior);
            (s.moves??=[]).push({lesson,from:prior.start,to:start,oldRoom:prior.room,room:p.room,at,revision:rev+1});
            delete s.cancelledSlots[lesson];
          }
          check(
            Number.isSafeInteger(start) &&
              start > 0 &&
              (!i || start > dates[i - 1]),
          );
          const end = start + s.minutes * 60000;
          if (policy !== undefined && ["classroom","live"].includes(p.mode))
            check(planner(db,ids,actor.id,policy,seats,now()).available(p.room,p.mode,start,end));
          check(
            Number.isSafeInteger(end) &&
              !db
                .prepare(
                  "select 1 from edu_session where org=? and tenant=? and (teacher=? or room=?) and start<? and finish>?",
                )
                .get(org, tenant, actor.id, p.room, end, start),
          );
          db.prepare("insert into edu_session values(?,?,?,?,?,?,?,?,?)").run(
            ...ids,
            p.lesson + i,
            actor.id,
            p.room,
            start,
            end,
            p.mode,
          );
        }
        s.phase = "studying";
        s.mode = p.mode;
      } else if (action === "attend") {
        gate("tutor", "studying");
        const slot = db
          .prepare(
            "select finish from edu_session where org=? and tenant=? and run=? and lesson=?",
          )
          .get(...ids, p.lesson);
        check(
          slot &&
            slot.finish <= now() &&
            ref(p.evidence) &&
            !s.attended.some((a) => a.lesson === p.lesson),
        );
        s.attended.push({ lesson: p.lesson, evidence: p.evidence });
      } else if (action === "submit") {
        gate("learner", "studying");
        check(
          s.attended.length === s.lessons && note(p.work) && ref(p.evidence),
        );
        s.work = p.work;
        s.phase = "assessing";
        s.evidence = p.evidence;
        s.review = {
          org,
          learner: staff.learner,
          assessor: staff.assessor,
          moderator: staff.moderator,
          appealReviewer: staff.appealReviewer,
          phase: "submitted",
          maxima: [2, 2, 2, 2],
          rubric: "Internal exercise · accuracy, evidence, reasoning, clarity",
          policy: "human_only",
          history: [],
        };
      } else if (
        ["mark", "confirm", "return", "appeal", "uphold", "reassess"].includes(
          action,
        )
      ) {
        check(["assessing", "decision"].includes(s.phase));
        if (action === "appeal")
          check(!s.review.history.some((x) => x.action === "appeal"));
        s.review = advance(s.review, actor, action, p);
        s.phase = s.review.phase === "reviewed" ? "decision" : "assessing";
        s.ack = false;
      } else if (action === "acknowledge") {
        gate("learner", "decision");
        s.ack = true;
      } else if (action === "close") {
        gate("director", "decision");
        check(s.ack && ref(p.board) && s.review.phase === "reviewed");
        s.phase = "closed";
        s.transcript = {
          reference: hash([ids, s.edition, s.review.marks, p.board]).slice(
            0,
            20,
          ),
          date: at,
          course: s.title,
          version: s.version,
          marks: s.review.marks,
          total: s.review.marks.reduce((a, b) => a + b, 0),
          maximum: 8,
          lessons: s.attended.length,
          notice:
            "Synthetic record only. No award, enrolment, funding or qualification.",
        };
      } else if (action === "message") {
        check(roles.includes(p.to) && p.to !== role && s.messages.length < 100);
        if (p.replyTo !== undefined)
          check(ref(p.replyTo) && s.messages.some(m=>m.id===p.replyTo && m.from===p.to && m.to===role));
        s.messages.push({ id:request, from: role, to: p.to, text: p.reason, at,
          ...(p.replyTo ? {replyTo:p.replyTo} : {}) });
      } else if (action === "readMessage") {
        const message = s.messages.find(m=>m.id===p.item && m.to===role);
        check(ref(p.item) && message && !message.readAt);
        message.readAt=at;
      } else throw Error("Unknown operation");
      s.revision++;
      db.prepare("insert or replace into edu_run values(?,?,?,?,?)").run(
        ...ids,
        s.revision,
        JSON.stringify(s),
      );
      db.prepare("insert into edu_decision values(?,?,?,?,?,?,?,?,?,?)").run(
        ...ids,
        request,
        s.revision,
        fp,
        actor.id,
        action,
        p.reason,
        at,
      );
      db.exec("commit");
      return s.revision;
    } catch (e) {
      db.exec("rollback");
      throw e;
    }
  }
  function edition(actor, key, base, revision) {
    const ids = auth(actor, key);
    if (revision === 0) return validate(base, true);
    const row =
      revision === undefined
        ? db
            .prepare(
              "select body from edu_editions where org=? and tenant=? and run=? order by revision desc limit 1",
            )
            .get(...ids)
        : db
            .prepare(
              "select body from edu_editions where org=? and tenant=? and run=? and revision=?",
            )
            .get(...ids, revision);
    check(row || revision === undefined);
    return row ? JSON.parse(row.body) : validate(base, true);
  }
  return { apply, view, edition };
}
export const rehearsalStaff = Object.fromEntries(
  roles.map((r) => [r, "synthetic-" + r]),
);

