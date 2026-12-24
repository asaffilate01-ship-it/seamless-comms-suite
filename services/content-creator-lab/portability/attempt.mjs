import { learningStore } from "./learning-store.mjs";
import { createHash } from "node:crypto";
import { scope, requireValue as check } from "./records.mjs";
const tag = (data) =>
  '"' + createHash("sha256").update(data).digest("hex") + '"';
export function attempt(db, actor, registration, sizes) {
  const [org, tenant] = scope(actor, "learner");
  check(
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(registration) &&
      sizes.length > 0 &&
      sizes.every((n) => Number.isSafeInteger(n) && n > 0),
  );
  const key = [org, tenant, actor.id, registration];
  const homePage =
    "https://omniqora.itechlounge.co.uk/education/" + org + "/" + tenant;
  const activity = homePage + "/" + registration;
  const agent = { objectType: "Agent", account: { homePage, name: actor.id } };
  db.exec(`CREATE TABLE IF NOT EXISTS sequence_state(org,tenant,person,registration,revision INTEGER,body TEXT,PRIMARY KEY(org,tenant,person,registration));
 CREATE TABLE IF NOT EXISTS state_doc(org,tenant,person,registration,activity,stateId,body TEXT,modified TEXT,PRIMARY KEY(org,tenant,person,registration,activity,stateId));`);
  const get = () => {
    const row = db
      .prepare(
        "SELECT body FROM sequence_state WHERE org=? AND tenant=? AND person=? AND registration=?",
      )
      .get(...key);
    const s = row
      ? JSON.parse(row.body)
      : {
          revision: 0,
          current: 0,
          units: sizes.map(() => ({
            location: "0.0",
            suspend_data: "",
            progress_measure: 0,
            completion_status: "not attempted",
          })),
        };
    return {
      ...s,
      activity,
      agent,
      registration,
      complete: s.units.every((x) => x.completion_status === "completed"),
      progress:
        s.units.reduce((n, x) => n + x.progress_measure, 0) / sizes.length,
    };
  };
  function commit({ revision, current, values, move = "stay" }) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const s = get();
      check(
        s.revision === revision &&
          s.current === current &&
          ["stay", "previous", "continue"].includes(move) &&
          values &&
          Object.keys(values).every((k) =>
            [
              "location",
              "suspend_data",
              "progress_measure",
              "completion_status",
              "exit",
            ].includes(k),
          ),
      );
      const unit = s.units[current],
        v = { ...unit, ...values };
      check(
        typeof v.location === "string" &&
          /^0\.\d{1,5}$/.test(v.location) &&
          Number(v.location.slice(2)) < sizes[current] &&
          typeof v.suspend_data === "string" &&
          v.suspend_data.length <= 64000 &&
          ["", "suspend"].includes(v.exit ?? ""),
      );
      const state = JSON.parse(v.suspend_data);
      check(
        state.i === 0 &&
          Number.isInteger(state.j) &&
          v.location === "0." + state.j &&
          Array.isArray(state.done) &&
          state.done.length <= 1 &&
          state.done.every((x) => x === 0),
      );
      const done = state.done.length === 1;
      check(
        v.completion_status === (done ? "completed" : "incomplete") &&
          v.progress_measure === (done ? 1 : 0) &&
          (!done ||
            unit.completion_status === "completed" ||
            state.j === sizes[current] - 1),
      );
      check(unit.completion_status !== "completed" || done);
      s.units[current] = v;
      const next =
        current + (move === "continue" ? 1 : move === "previous" ? -1 : 0);
      check(
        next >= 0 && next < s.units.length && (move !== "continue" || done),
      );
      const body = JSON.stringify({
        revision: revision + 1,
        current: next,
        units: s.units,
      });
      db.prepare(
        "INSERT OR REPLACE INTO sequence_state VALUES (?,?,?,?,?,?)",
      ).run(...key, revision + 1, body);
      const finished = s.units.every(
        (x) => x.completion_status === "completed",
      );
      const verb = finished ? "completed" : "experienced";
      if (unit.completion_status !== v.completion_status) {
        const statement = {
          actor: agent,
          object: { objectType: "Activity", id: activity },
          context: { registration },
          verb: { id: "http://adlnet.gov/expapi/verbs/" + verb },
          timestamp: new Date().toISOString(),
          result: { completion: finished },
        };
        const result = learningStore(
          db,
          actor,
        )({
          org,
          tenant,
          headers: { "X-Experience-API-Version": "1.0.3" },
          method: "POST",
          path: "/statements",
          body: JSON.stringify(statement),
        });
        check(result.ok);
      }
      db.exec("COMMIT");
      return get();
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function document(method, params, headers, body) {
    const reply = (status, data, extra = {}) =>
      new Response(data ?? null, {
        status,
        headers: {
          "Cache-Control": "no-store",
          "Content-Type": "application/json",
          "X-Experience-API-Version": "1.0.3",
          ...extra,
        },
      });
    try {
      check(headers.get("X-Experience-API-Version") === "1.0.3");
      const a = JSON.parse(params.get("agent")),
        id = params.get("stateId");
      check(
        params.get("activityId") === activity &&
          params.get("registration") === registration &&
          a?.objectType === "Agent" &&
          a.account?.homePage === homePage &&
          a.account.name === actor.id &&
          Object.keys(a).length === 2 &&
          Object.keys(a.account).length === 2,
      );
      check(
        [...params.keys()].every(
          (k) =>
            ["agent", "activityId", "registration", "stateId"].includes(k) &&
            params.getAll(k).length === 1,
        ),
      );
      const base = [...key, activity],
        where =
          " WHERE org=? AND tenant=? AND person=? AND registration=? AND activity=?";
      if (id === null && method === "GET")
        return reply(
          200,
          JSON.stringify(
            db
              .prepare(
                "SELECT stateId FROM state_doc" + where + " ORDER BY stateId",
              )
              .all(...base)
              .map((x) => x.stateId),
          ),
        );
      check(id && id.length <= 128 && !/[\x00-\x1f]/.test(id));
      const row = db
        .prepare(
          "SELECT body,modified FROM state_doc" + where + " AND stateId=?",
        )
        .get(...base, id);
      const etag = row && tag(row.body);
      const match = headers.get("if-match"),
        none = headers.get("if-none-match");
      if (match && (!row || (match !== "*" && match !== etag)))
        return reply(412);
      if (row && (none === "*" || none === etag))
        return reply(method === "GET" ? 304 : 412);
      if (method === "GET")
        return row
          ? reply(200, row.body, { ETag: etag, "Last-Modified": row.modified })
          : reply(404);
      if (method === "DELETE") {
        db.prepare("DELETE FROM state_doc" + where + " AND stateId=?").run(
          ...base,
          id,
        );
        return reply(204);
      }
      check(
        ["PUT", "POST"].includes(method) &&
          headers.get("content-type")?.split(";")[0] === "application/json",
      );
      const obj = JSON.parse(body);
      check(obj && typeof obj === "object" && !Array.isArray(obj));
      const data = JSON.stringify(
        method === "POST" && row ? { ...JSON.parse(row.body), ...obj } : obj,
      );
      check(
        Buffer.byteLength(data) <= 65536 &&
          (row ||
            db.prepare("SELECT count(*) n FROM state_doc" + where).get(...base)
              .n < 100),
      );
      db.prepare(
        "INSERT OR REPLACE INTO state_doc VALUES(?,?,?,?,?,?,?,?)",
      ).run(...base, id, data, new Date().toUTCString());
      return reply(204, null, { ETag: tag(data) });
    } catch {
      return reply(400);
    }
  }
  return { get, commit, document };
}
