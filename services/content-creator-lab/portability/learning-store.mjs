import { randomUUID } from "node:crypto";
import { institutions } from "../education/connector.mjs";
// Server-only adapter for our own synthetic xAPI subset. Bind a principal from trusted session data.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const supported = new Set([
  "initialized",
  "experienced",
  "completed",
  "answered",
  "passed",
  "failed",
  "terminated",
  "attempted",
  "progressed",
]);
const canonical = (value) =>
  Array.isArray(value)
    ? value.map(canonical)
    : value && typeof value === "object"
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((k) => [k, canonical(value[k])]),
        )
      : value;
function ensure(ok) {
  if (!ok) throw Error("Rejected learning record");
}
export function learningStore(db, principal) {
  const { org, tenant, id } = principal;
  ensure(
    principal.mfa === true &&
      institutions.includes(org) &&
      [tenant, id].every(
        (x) => typeof x === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(x),
      ),
  );
  const scope = [org, tenant, id];
  const base =
    "https://omniqora.itechlounge.co.uk/education/" + org + "/" + tenant;
  db.exec(`CREATE TABLE IF NOT EXISTS activity_statements(
 org TEXT,tenant TEXT,person TEXT,id TEXT,registration TEXT,activity TEXT,verb TEXT,
 stored TEXT,body TEXT NOT NULL,PRIMARY KEY(org,tenant,person,id));
 CREATE INDEX IF NOT EXISTS activity_by_attempt ON activity_statements(org,tenant,person,registration);`);
  const find = (stmt) =>
    db
      .prepare(
        "SELECT body,stored FROM activity_statements WHERE org=? AND tenant=? AND person=? AND id=?",
      )
      .get(...scope, stmt);
  function accept(input, idFromPath) {
    const x = structuredClone(input);
    ensure(x && typeof x === "object" && !Array.isArray(x));
    x.id ??= idFromPath || randomUUID();
    ensure(
      typeof x.id === "string" &&
        uuid.test(x.id) &&
        (!idFromPath || x.id === idFromPath),
    );
    ensure(
      Object.keys(x).every((k) =>
        [
          "id",
          "actor",
          "verb",
          "object",
          "result",
          "timestamp",
          "context",
        ].includes(k),
      ),
    );
    const a = x.actor;
    ensure(
      a?.objectType === "Agent" &&
        a.account?.homePage === base &&
        a.account.name === id &&
        Object.keys(a).length === 2 &&
        Object.keys(a.account).length === 2,
    );
    const activity = x.object?.id,
      verb = x.verb?.id,
      reg = x.context?.registration;
    ensure(
      typeof activity === "string" &&
        activity.startsWith(base + "/") &&
        new URL(activity).href === activity &&
        x.object.objectType === "Activity" &&
        typeof reg === "string" &&
        uuid.test(reg),
    );
    ensure(
      typeof verb === "string" &&
        verb.startsWith("http://adlnet.gov/expapi/verbs/") &&
        supported.has(verb.slice("http://adlnet.gov/expapi/verbs/".length)),
    );
    ensure(
      typeof x.timestamp === "string" &&
        Number.isFinite(Date.parse(x.timestamp)) &&
        /Z$/.test(x.timestamp),
    );
    if (x.result !== undefined) {
      const r = x.result;
      ensure(r && typeof r === "object" && !Array.isArray(r));
      for (const k of ["success", "completion"])
        ensure(r[k] === undefined || typeof r[k] === "boolean");
      if (r.score !== undefined) {
        const { raw, min, max, scaled } = r.score;
        ensure(
          [raw, min, max, scaled].every(Number.isFinite) &&
            max > min &&
            min <= raw &&
            raw <= max &&
            Math.abs(scaled) <= 1,
        );
      }
    }
    const body = JSON.stringify(canonical(x));
    const prior = find(x.id);
    if (prior && prior.body !== body) throw Error("Conflict");
    if (!prior)
      db.prepare(
        "INSERT INTO activity_statements VALUES(?,?,?,?,?,?,?,?,?)",
      ).run(
        ...scope,
        x.id,
        reg,
        activity,
        verb,
        new Date().toISOString(),
        body,
      );
    return x.id;
  }
  function transport(request) {
    const version = new Headers(request.headers).get(
      "X-Experience-API-Version",
    );
    const reply = (status, data) =>
      new Response(data === undefined ? null : JSON.stringify(data), {
        status,
        headers: {
          "X-Experience-API-Version": version === "2.0.0" ? "2.0.0" : "1.0.3",
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      });
    if (request.org !== org || request.tenant !== tenant) return reply(403);
    if (!["1.0.3", "2.0.0"].includes(version)) return reply(400);
    try {
      const url = new URL(request.path, "https://local.invalid/");
      ensure(
        url.origin === "https://local.invalid" &&
          url.pathname === "/statements",
      );
      const key = url.searchParams.get("statementId");
      if (request.method === "GET") {
        if (key) {
          const r = find(key);
          return r
            ? reply(200, { ...JSON.parse(r.body), stored: r.stored })
            : reply(404);
        }
        const registration = url.searchParams.get("registration");
        ensure(uuid.test(registration));
        const rows = db
          .prepare(
            "SELECT body,stored FROM activity_statements WHERE org=? AND tenant=? AND person=? AND registration=? ORDER BY rowid",
          )
          .all(...scope, registration);
        return reply(200, {
          statements: rows.map((x) => ({
            ...JSON.parse(x.body),
            stored: x.stored,
          })),
          more: "",
        });
      }
      ensure(
        (request.method === "PUT" && uuid.test(key)) ||
          (request.method === "POST" && !key),
      );
      ensure(
        typeof request.body === "string" &&
          Buffer.byteLength(request.body) <= 512000,
      );
      const data = JSON.parse(request.body);
      const list = Array.isArray(data) ? data : [data];
      ensure(
        list.length > 0 && list.length <= 100 && (!key || !Array.isArray(data)),
      );
      db.exec("SAVEPOINT statement_batch");
      try {
        const ids = list.map((x) => accept(x, key));
        db.exec("RELEASE statement_batch");
        return key ? reply(204) : reply(200, ids);
      } catch (e) {
        db.exec("ROLLBACK TO statement_batch; RELEASE statement_batch");
        throw e;
      }
    } catch (e) {
      return reply(e.message === "Conflict" ? 409 : 400);
    }
  }
  return transport;
}
