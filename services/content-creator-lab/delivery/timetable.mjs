// UniPathway owns the timetable and decision journal. Re-read it on every
// request, including retries. Never schedule a second copy in edu_session.
import { isDeepStrictEqual as equal } from "node:util";
import { planner } from "./planning.mjs";
import { requireValue as check } from "../portability/records.mjs";
const uuid = (v) =>
  typeof v === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const week = 7 * 86400000;
export function fits(available, base, choice) {
  const operation = choice.operation ?? "move";
  if (!["move", "create", "cancel"].includes(operation)) return false;
  if (operation === "cancel")
    return (
      base.active === true &&
      !base.draft &&
      choice.room === base.room &&
      choice.weekday === base.weekday &&
      choice.start === base.start
    );
  if (operation === "create" ? !base.draft || base.active : !base.active || base.draft)
    return false;
  if (choice.from && !(choice.from >= base.from && choice.from <= base.until)) return false;
  const begins = choice.from || base.from;
  if (
    ![45, 90].includes(base.minutes) ||
    !Number.isInteger(choice.weekday) ||
    choice.weekday < 1 ||
    choice.weekday > 7 ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(choice.start)
  )
    return false;
  const from = Date.parse(begins + "T" + choice.start + ":00+05:00");
  const until = Date.parse(base.until + "T23:59:59+05:00");
  if (!Number.isFinite(from) || !Number.isFinite(until) || until - from > 367 * 86400000)
    return false;
  const day = new Date(begins + "T00:00:00Z").getUTCDay() || 7;
  let start = from + ((choice.weekday - day + 7) % 7) * 86400000;
  if (start > until) return false;
  for (; start <= until; start += week) {
    if (
      !available(
        choice.room,
        choice.room.toLowerCase() === "virtual" ? "live" : "classroom",
        start,
        start + base.minutes * 60000,
      )
    )
      return false;
  }
  return true;
}
export async function timetable({ config, db, actor, id, authorization, send, command, verify }) {
  const run = config.runs[id],
    key = config.timetableKey;
  check(
    config.org === "unipathway" &&
      run.market === "PK" &&
      uuid(run.scheduleLecture) &&
      typeof key === "string" &&
      /^[a-f0-9]{64}$/.test(key) &&
      ["director", "tutor"].includes(actor.role) &&
      actor.id === run.staff[actor.role],
  );
  const rpc = async (p_command) => {
    check(verify());
    const res = await send(config.auth + "/rest/v1/rpc/uni_timetable_exchange", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
      headers: {
        authorization,
        apikey: config.publicKey,
        "content-type": "application/json",
        "x-uni-timetable": key,
      },
      body: JSON.stringify({
        p_run: id,
        p_tenant: config.tenant,
        p_lecture: run.scheduleLecture,
        p_director: run.staff.director,
        p_tutor: run.staff.tutor,
        p_role: actor.role,
        p_command,
      }),
    });
    check(res.status === 200);
    const record = await res.json();
    check(
      record?.tenant === config.tenant &&
        record.run === id &&
        record.lecture === run.scheduleLecture &&
        typeof record.version === "string" &&
        Number.isFinite(Date.parse(record.version)) &&
        Array.isArray(record.history) &&
        record.history.length <= 10 &&
        Array.isArray(record.choices) &&
        record.choices.length <= 32,
    );
    return record;
  };
  const visible = (record) => {
    const plan = planner(
      db,
      [actor.org, actor.tenant],
      run.staff.tutor,
      config.planning,
      run.seats,
      Date.now(),
    );
    const choices = record.choices.filter(
      (c) => uuid(c.id) && fits(plan.available, record.current, c),
    );
    const history = record.history.map((h) => ({
      ...h,
      eligible:
        h.state === "pending" &&
        h.version === record.version &&
        choices.some((c) => equal(c, h.proposed)),
    }));
    return { ...record, choices, history };
  };
  const snapshot = visible(await rpc({ action: "read" }));
  if (command === undefined) return snapshot;
  const { action, id: request, version, choice, reason } = command;
  check(uuid(request));
  const prior = snapshot.history.find((h) => h.id === request);
  let decision;
  if (action === "propose") {
    check(
      actor.role === "tutor" &&
        uuid(choice) &&
        (prior
          ? prior.proposed.id === choice && prior.version === version
          : version === snapshot.version && snapshot.choices.some((c) => c.id === choice)),
    );
    const selected = prior?.proposed ?? snapshot.choices.find((c) => c.id === choice);
    check(equal(command.expected, selected));
    decision = { action, id: request, choice, version, expected: selected };
  } else {
    check(prior && typeof reason === "string" && reason.trim().length >= 5 && reason.length <= 300);
    check(
      actor.role === "director" ? ["approve", "decline"].includes(action) : action === "withdraw",
    );
    decision = { action, id: request, reason: reason.trim() };
    if (action === "approve") {
      check(prior.eligible || prior.state === "approved");
      decision.expected = prior.proposed;
    }
  }
  const result = await rpc(decision);
  check(
    result.receipt?.id === request &&
      result.history.some((h) => h.id === request && h.state === result.receipt.state),
  );
  // Refresh even after a replay, so the UI never treats an old approval as today's state.
  return { ...visible(await rpc({ action: "read" })), receipt: result.receipt };
}
