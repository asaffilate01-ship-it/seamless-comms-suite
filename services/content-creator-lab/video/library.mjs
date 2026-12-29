import { DatabaseSync } from "node:sqlite";
import { lstatSync, realpathSync, openSync, closeSync } from "node:fs";
import { isAbsolute } from "node:path";
import { checkCues } from "../web/evidence.js";
import { createHash } from "node:crypto";
export function library(path) {
  if (!path)
    return () => {
      throw Error("Library disabled");
    };
  if (!isAbsolute(path)) throw Error("Choose a private absolute database path");
  if (!lstatSync(path, { throwIfNoEntry: false }))
    closeSync(openSync(path, "wx", 0o600));
  const st = lstatSync(path);
  if (!st.isFile() || realpathSync(path) !== path || st.mode & 0o077)
    throw Error("Use a private file for video storage");
  const db = new DatabaseSync(path);
  db.exec(
    "PRAGMA busy_timeout=2500;CREATE TABLE IF NOT EXISTS video_tracks(org TEXT,staff TEXT,digest TEXT,label TEXT,rights TEXT,created TEXT,cues TEXT,PRIMARY KEY(org,staff,digest))",
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS video_notes(org TEXT,staff TEXT,digest TEXT,note TEXT,PRIMARY KEY(org,staff,digest))",
  );
  db.exec(
    "CREATE TRIGGER IF NOT EXISTS video_notes_cleanup AFTER DELETE ON video_tracks BEGIN DELETE FROM video_notes WHERE org=old.org AND staff=old.staff AND digest=old.digest; END",
  );
  return function query(
    org,
    staff,
    { action, label, rights, cues, digest, term, note },
  ) {
    const keys = [org, staff];
    if (action === "annotate") {
      if (typeof note !== "string" || note.length > 2000)
        throw Error("Invalid teaching note");
      const result = db
        .prepare(
          "INSERT OR REPLACE INTO video_notes SELECT org,staff,digest,? FROM video_tracks WHERE org=? AND staff=? AND digest=?",
        )
        .run(note.trim(), ...keys, digest);
      if (!result.changes) throw Error("No track");
      return { saved: true };
    }
    if (action === "put") {
      if (
        ![label, rights].every(
          (x) => typeof x === "string" && x.trim() && x.length <= 300,
        )
      )
        throw Error("Missing source");
      const raw = JSON.stringify(checkCues(cues));
      if (Buffer.byteLength(raw) > 6000000) throw Error("Split track");
      const id = createHash("sha256")
        .update(JSON.stringify([label, rights, raw]))
        .digest("hex");
      db.exec("BEGIN IMMEDIATE");
      try {
        if (
          db
            .prepare(
              "SELECT count(*) AS n FROM video_tracks WHERE org=? AND staff=?",
            )
            .get(...keys).n >= 100 &&
          !db
            .prepare(
              "SELECT 1 FROM video_tracks WHERE org=? AND staff=? AND digest=?",
            )
            .get(...keys, id)
        )
          throw Error("Capacity");
        db.prepare(
          "INSERT OR IGNORE INTO video_tracks VALUES(?,?,?,?,?,?,?)",
        ).run(...keys, id, label, rights, new Date().toISOString(), raw);
        db.exec("COMMIT");
        return { digest: id };
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    }
    if (action === "list") {
      if (typeof term !== "string" || term.length > 120)
        throw Error("Invalid query");
      return db
        .prepare(
          "SELECT digest,label,rights,created,coalesce(note,'') AS note FROM video_tracks LEFT JOIN video_notes USING(org,staff,digest) WHERE org=? AND staff=? AND (instr(lower(label),lower(?)) OR instr(lower(cues),lower(?)) OR instr(lower(note),lower(?))) ORDER BY created DESC",
        )
        .all(...keys, term, term, term);
    }
    if (action === "remove")
      return {
        removed:
          db
            .prepare(
              "DELETE FROM video_tracks WHERE org=? AND staff=? AND digest=?",
            )
            .run(...keys, digest).changes === 1,
      };
    if (action !== "get") throw Error();
    const row = db
      .prepare(
        "SELECT label,rights,cues FROM video_tracks WHERE org=? AND staff=? AND digest=?",
      )
      .get(...keys, digest);
    if (!row) throw Error("No source");
    return { ...row, cues: JSON.parse(row.cues) };
  };
}
