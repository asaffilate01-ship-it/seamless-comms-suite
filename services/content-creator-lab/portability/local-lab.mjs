// Local first-party interoperability laboratory. Never expose on a public interface.
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { packCourse } from "./pack.mjs";
import { runtime } from "./runtime.mjs";
import { catalog } from "../catalog.js";
import { pack } from "../curriculum/pilots.mjs";
import { annual } from "../curriculum/year.mjs";
import JSZip from "jszip";

function attach(modern, session, previous, factory) {
  let revision = previous.revision;
  function persist(snapshot) {
    const request = new XMLHttpRequest();
    request.open("POST", "/progress", false);
    request.setRequestHeader("Content-Type", "application/json");
    request.setRequestHeader("X-Lab-Session", session);
    request.send(JSON.stringify({ revision, snapshot }));
    if (request.status !== 200) return false;
    revision = JSON.parse(request.responseText).revision;
    return true;
  }
  window[modern ? "API_1484_11" : "API"] = factory(
    modern,
    previous.snapshot,
    persist,
  );
}
const digest = (x) => createHash("sha256").update(x).digest("hex");
export async function lab({
  org,
  course = "foundation",
  edition = "scorm2004",
  database = ":memory:",
}) {
  if (!Object.hasOwn(catalog, org))
    throw Error("Choose a teaching institution");
  const draft =
    course === "foundation"
      ? catalog[org]
      : course === "year"
        ? annual(org)
        : pack(course, org);
  if (draft.school !== catalog[org].school) throw Error("Wrong school");
  const modern = edition === "scorm2004";
  const zip = await JSZip.loadAsync(await packCourse(draft, edition), {
    checkCRC32: true,
  });
  const html = await zip.file("index.html").async("string");
  const activity =
    "https://omniqora.itechlounge.co.uk/education/" +
    org +
    "/" +
    edition +
    "/" +
    digest(html);
  const db = new DatabaseSync(database);
  db.exec(`CREATE TABLE IF NOT EXISTS playback(activity TEXT PRIMARY KEY,registration TEXT,revision INTEGER,snapshot TEXT);
 CREATE TABLE IF NOT EXISTS journal(id TEXT PRIMARY KEY,activity TEXT,body TEXT);`);
  db.prepare("INSERT OR IGNORE INTO playback VALUES(?,?,0,'{}')").run(
    activity,
    randomUUID(),
  );
  const read = () =>
    db.prepare("SELECT * FROM playback WHERE activity=?").get(activity);
  const token = randomBytes(32).toString("hex");
  const client = randomBytes(24).toString("hex");
  const location = modern ? "cmi.location" : "cmi.core.lesson_location";
  const status = modern ? "cmi.completion_status" : "cmi.core.lesson_status";
  function commit({ revision, snapshot }) {
    const current = read();
    if (revision !== current.revision) return null;
    const old = JSON.parse(current.snapshot);
    const session = runtime(modern, {}, () => true);
    const call = (name, ...args) =>
      session[modern ? name : "LMS" + name](...args);
    call("Initialize", "");
    for (const [key, value] of Object.entries(snapshot))
      if (call("SetValue", key, value) !== "true") throw Error();
    const state = JSON.parse(snapshot["cmi.suspend_data"]);
    if (
      !Number.isInteger(state.i) ||
      !Number.isInteger(state.j) ||
      !draft.classes[state.i]?.content.slides[state.j] ||
      snapshot[location] !== state.i + "." + state.j ||
      !Array.isArray(state.done) ||
      !state.done.every((n) => Number.isInteger(n) && draft.classes[n])
    )
      throw Error();
    const reviewed = new Set(state.done);
    const complete = reviewed.size === draft.classes.length;
    if (snapshot[status] !== (complete ? "completed" : "incomplete"))
      throw Error();
    if (old[status] === "completed" && !complete) throw Error();
    if (JSON.stringify(old) === JSON.stringify(snapshot)) return { revision };
    const verb =
      complete && old[status] !== "completed"
        ? "completed"
        : revision
          ? "experienced"
          : "initialized";
    const statement = {
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      actor: {
        objectType: "Agent",
        account: {
          homePage: "https://omniqora.itechlounge.co.uk/education/" + org,
          name: "local-rehearsal",
        },
      },
      verb: { id: "http://adlnet.gov/expapi/verbs/" + verb },
      object: { objectType: "Activity", id: activity },
      context: { registration: current.registration },
      result: {
        completion: complete,
        extensions: {
          "https://omniqora.itechlounge.co.uk/education/reviewed":
            reviewed.size,
          "https://omniqora.itechlounge.co.uk/education/location":
            snapshot[location],
        },
      },
    };
    db.exec("BEGIN IMMEDIATE");
    try {
      const updated = db
        .prepare(
          "UPDATE playback SET revision=revision+1,snapshot=? WHERE activity=? AND revision=?",
        )
        .run(JSON.stringify(snapshot), activity, revision);
      if (updated.changes !== 1) throw Error();
      db.prepare("INSERT INTO journal VALUES(?,?,?)").run(
        statement.id,
        activity,
        JSON.stringify(statement),
      );
      db.exec("COMMIT");
      return { revision: revision + 1 };
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  const server = createServer(async (req, res) => {
    const host = "127.0.0.1:" + server.address().port;
    function send(code, body = "", mime = "text/plain") {
      res.writeHead(code, {
        "Content-Type": mime + "; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'none'; frame-ancestors 'none'; media-src blob:; connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
      });
      res.end(body);
    }
    try {
      if (req.headers.host !== host) return send(403);
      if (req.method === "GET" && req.url === "/" + token) {
        const saved = read();
        const state = JSON.stringify({
          revision: saved.revision,
          snapshot: JSON.parse(saved.snapshot),
        }).replaceAll("<", "\\u003c");
        const boot =
          "<script>(" +
          attach.toString() +
          ")(" +
          modern +
          ',"' +
          client +
          '",' +
          state +
          "," +
          runtime.toString() +
          ")</script>";
        return send(
          200,
          html
            .replace(
              "default-src 'none'; media-src",
              "default-src 'none'; connect-src 'self'; media-src",
            )
            .replace(
              "<header>",
              () =>
                "<header><small>PRIVATE LAB · " +
                edition +
                ' · synthetic attempt</small><a href="/' +
                token +
                '/statements" download="statements.json">Save xAPI log</a>',
            )
            .replace("<script>", () => boot + "<script>"),
          "text/html",
        );
      }
      if (req.method === "GET" && req.url === "/" + token + "/statements") {
        const rows = db
          .prepare("SELECT body FROM journal WHERE activity=? ORDER BY rowid")
          .all(activity);
        return send(
          200,
          JSON.stringify(rows.map((r) => JSON.parse(r.body))),
          "application/json",
        );
      }
      if (
        req.method !== "POST" ||
        req.url !== "/progress" ||
        req.headers["x-lab-session"] !== client ||
        req.headers.origin !== "http://" + host ||
        req.headers["content-type"] !== "application/json"
      )
        return send(403);
      let bytes = 0;
      const parts = [];
      for await (const part of req) {
        bytes += part.length;
        if (bytes > 96000) return send(413);
        parts.push(part);
      }
      const result = commit(JSON.parse(Buffer.concat(parts)));
      return result
        ? send(200, JSON.stringify(result), "application/json")
        : send(409);
    } catch {
      return send(400);
    }
  });
  server.on("close", () => db.close());
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return {
    url: "http://127.0.0.1:" + server.address().port + "/" + token,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [, , org, course, edition] = process.argv;
  const session = await lab({
    org,
    course,
    edition,
    database: process.env.OQ_LAB_DB || ":memory:",
  });
  console.log(
    "Open this private URL on the same machine. Stop with Ctrl+C.",
    session.url,
  );
}
