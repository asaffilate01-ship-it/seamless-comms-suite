// This identity has no browser grant. Both servers must pin the same assignment.
import { timingSafeEqual, createHash } from "node:crypto";
import { planner } from "./planning.mjs";
import { requireValue as check } from "../portability/records.mjs";
const uuid = (v) =>
  typeof v === "string" &&
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
const hash = (v) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
export function authenticateWorker(config, header) {
  const c = config.connection,
    key = c?.skillfinchKey;
  check(
    config.org === "skillfinch" &&
      config.requireRelease === true &&
      c?.enabled === true &&
      Date.parse(c.expires) > Date.now() &&
      typeof key === "string" &&
      /^[a-f0-9]{64}$/.test(key) &&
      key !== c.key &&
      new Set(key).size > 1 &&
      /^Bearer [a-f0-9]{64}$/.test(header) &&
      timingSafeEqual(Buffer.from(header.slice(7)), Buffer.from(key)),
  );
}
export function exchangeSlot(
  db,
  config,
  input,
  actor = "skillfinch-worker",
  now = Date.now(),
) {
  const {
    run,
    lesson,
    tenant,
    registration,
    session,
    trainer,
    course,
    organisation,
    action,
    revision,
    request,
  } = input;
  const r = config.runs[run],
    ids = ["skillfinch", tenant, run];
  const bindings = r?.skillfinch?.filter((m) => m.lesson === lesson);
  check(
    config.org === "skillfinch" &&
      tenant === config.tenant &&
      [run, tenant, session, registration, trainer, course, organisation].every(
        uuid,
      ) &&
      r.registration === registration &&
      r.staff.tutor === trainer &&
      Number.isSafeInteger(lesson) &&
      lesson > 0 &&
      bindings?.length === 1,
  );
  const link = bindings[0];
  check(
    Object.values(config.runs)
      .flatMap((x) => x.skillfinch ?? [])
      .filter((m) => m.session === session).length === 1 &&
      link.session === session &&
      link.course === course &&
      link.organisation === organisation &&
      link.active === true &&
      Date.parse(link.expires) > now,
  );
  const fp = hash([
    actor,
    session,
    lesson,
    revision,
    action,
    input.start,
    input.previous,
    input.reason,
  ]);
  db.exec("begin immediate");
  try {
    const record = db
      .prepare("select state from edu_run where org=? and tenant=? and run=?")
      .get(...ids);
    const s = JSON.parse(record.state);
    check(
      s.phase === "studying" && !s.attended.some((a) => a.lesson === lesson),
    );
    const get = () =>
      db
        .prepare(
          "select * from edu_session where org=? and tenant=? and run=? and lesson=?",
        )
        .get(...ids, lesson);
    function read() {
      const slot = get() ?? s.cancelledSlots?.[lesson];
      check(!slot?.cancelled || slot.session===session);
      check(
        slot &&
          slot.teacher === trainer &&
          slot.room === link.room &&
          slot.mode === link.mode &&
          ["live", "classroom"].includes(slot.mode) &&
          slot.finish - slot.start === s.minutes * 60000,
      );
      return {
        tenant,
        run,
        registration,
        session,
        lesson,
        organisation,
        trainer,
        course,
        room: slot.room,
        mode: slot.mode,
        minutes: s.minutes,
        revision: s.revision,
        start: slot.start,
        cancelled: slot.cancelled === true,
      };
    }
    const current = read();
    if (action !== "read") {
      check(
        ["move", "cancel"].includes(action) &&
          uuid(request) &&
          Number.isSafeInteger(revision),
      );
      const old = db
        .prepare(
          "select fingerprint from edu_decision where org=? and tenant=? and run=? and request=?",
        )
        .get(...ids, request);
      if (old) check(old.fingerprint === fp);
      else {
        const slot = get();
        check(
          slot &&
            slot.start > now &&
            revision === s.revision &&
            input.previous === slot.start,
        );
        db.prepare(
          "delete from edu_session where org=? and tenant=? and run=? and lesson=?",
        ).run(...ids, lesson);
        const at = new Date(now).toISOString();
        if (action === "move") {
          const start = input.start,
            end = start + s.minutes * 60000;
          check(
            start !== slot.start &&
              Number.isSafeInteger(start) &&
              start > now &&
              config.planning &&
              planner(
                db,
                ids,
                trainer,
                config.planning,
                r.seats,
                now,
              ).available(link.room, link.mode, start, end),
          );
          db.prepare("insert into edu_session values(?,?,?,?,?,?,?,?,?)").run(
            ...ids,
            lesson,
            trainer,
            link.room,
            start,
            end,
            link.mode,
          );
          check((s.moves?.length ?? 0) < 500);
          (s.moves ??= []).push({
            lesson,
            from: slot.start,
            to: start,
            oldRoom: slot.room,
            room: slot.room,
            at,
            revision: revision + 1,
          });
        } else {
          (s.cancelledSlots ??= {})[lesson] = {
            ...slot,
            session,
            cancelled: true,
            revision: revision + 1,
          };
        }
        s.revision++;
        db.prepare(
          "update edu_run set revision=?,state=? where org=? and tenant=? and run=?",
        ).run(s.revision, JSON.stringify(s), ...ids);
        db.prepare("insert into edu_decision values(?,?,?,?,?,?,?,?,?,?)").run(
          ...ids,
          request,
          s.revision,
          fp,
          actor,
          "skillfinch-" + action,
          actor === "skillfinch-worker"
            ? "Bound institutional timetable change"
            : input.reason,
          at,
        );
      }
    }
    const output = action === "read" ? current : read();
    db.exec("commit");
    return output;
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
}
