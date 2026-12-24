// Isolated LMS rehearsal. Trust only server-verified identities and server assignments.
// No HTTP endpoint, personal records, grade publication or official marking.
import { advance } from "./assessment.mjs";
import { institutions } from "../education/connector.mjs";
const roles = [
  "learner",
  "assessor",
  "moderator",
  "appealReviewer",
  "assistant",
];
function check(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 160)
    throw Error("Invalid reference");
  return value;
}
export function reviewStore(db) {
  db.exec(`create table if not exists mock_review(
  org text,tenant text,attempt text,revision integer not null,body text not null,
  primary key(org,tenant,attempt));
 create table if not exists mock_change(
  org text,tenant text,attempt text,request text,revision integer,body text not null,
  primary key(org,tenant,attempt,request),unique(org,tenant,attempt,revision));`);
  function scope(s) {
    if (!institutions.includes(s.org)) throw Error("Unknown institution");
    return [s.org, check(s.tenant), check(s.attempt)];
  }
  function open(record) {
    const key = scope(record);
    const { org, tenant, attempt, rubric, maxima, policy, allowSuggestions } =
      record;
    if (
      !["internal_formative", "human_only"].includes(policy) ||
      !Array.isArray(maxima) ||
      !maxima.length ||
      !maxima.every((v) => Number.isSafeInteger(v) && v > 0 && v <= 10000)
    )
      throw Error("Invalid policy or rubric");
    const people = Object.fromEntries(
      roles
        .filter((r) => r !== "assistant" || allowSuggestions === true)
        .map((r) => [r, check(record[r])]),
    );
    if (
      new Set(Object.values(people)).size !== Object.keys(people).length ||
      (allowSuggestions === true && policy !== "internal_formative")
    )
      throw Error("Assignment conflict");
    const s = {
      org,
      tenant,
      attempt,
      rubric: check(rubric),
      maxima,
      policy,
      allowSuggestions,
      ...people,
      phase: "submitted",
      history: [],
    };
    db.prepare("insert into mock_review values (?,?,?,0,?)").run(
      ...key,
      JSON.stringify(s),
    );
  }
  function submit(actor, { attempt, revision, action, payload, request }) {
    const key = scope({ ...actor, attempt });
    if (
      actor.mfa !== true ||
      !roles.includes(actor.role) ||
      !Number.isSafeInteger(revision)
    )
      throw Error("Denied");
    check(request);
    check(actor.id);
    const body = JSON.stringify({
      id: actor.id,
      role: actor.role,
      revision,
      action,
      payload,
    });
    db.exec("begin immediate");
    try {
      const row = db
        .prepare(
          "select * from mock_review where org=? and tenant=? and attempt=?",
        )
        .get(...key);
      if (!row) throw Error("Denied");
      const state = JSON.parse(row.body);
      if (state[actor.role] !== actor.id) throw Error("Denied");
      const prior = db
        .prepare(
          "select * from mock_change where org=? and tenant=? and attempt=? and request=?",
        )
        .get(...key, request);
      if (prior) {
        if (prior.body !== body) throw Error("Request conflict");
        db.exec("commit");
        return prior.revision;
      }
      if (row.revision !== revision) throw Error("Stale revision");
      const next = advance(state, actor, action, payload);
      db.prepare("insert into mock_change values(?,?,?,?,?,?)").run(
        ...key,
        request,
        revision + 1,
        body,
      );
      db.prepare(
        "update mock_review set body=?,revision=? where org=? and tenant=? and attempt=?",
      ).run(JSON.stringify(next), revision + 1, ...key);
      db.exec("commit");
      return revision + 1;
    } catch (e) {
      db.exec("rollback");
      throw e;
    }
  }
  return { open, submit };
}
