import { annual, units } from "./year.mjs";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, openSync, closeSync, unlinkSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { catalog } from "../catalog.js";
import { learner, materials } from "../web/course.js";
import { plans, pack, cases } from "./pilots.mjs";
export const schema = readFileSync(
  new URL("schema.sql", import.meta.url),
  "utf8",
);
export function snapshot(db, refs = [], sources = []) {
  db.exec("pragma foreign_keys=on; begin");
  try {
    db.exec(schema);
    const add = (table, ...args) =>
      db
        .prepare(
          "insert into " +
            table +
            " values (" +
            args.map(() => "?").join(",") +
            ")",
        )
        .run(...args);
    for (const { name, area, url, action } of sources)
      add("source_register", name, area, url, action, "unverified", 0);
    for (const { org, kind, path, key, title, area, duration } of refs)
      add("reference_entry", org, kind, path, key, title, area, duration);
    const modules = new Set();
    function programme(id, c, orgs, blocks) {
      add(
        "programme",
        id,
        c.title,
        c.version,
        c.level,
        c.language,
        c.source,
        "private_draft",
      );
      for (const org of orgs) add("destination", id, org, "pending_review");
      for (const [gate, role] of Object.entries({
        rights: "Licensing lead",
        mapping: "Programme leader",
        accuracy: "Subject specialist",
        accessibility: "Learning designer",
        assessment: "Assessor",
        moderation: "Independent reviewer",
        delivery: "Local director",
      }))
        add("review_task", id, gate, role, "pending");
      const projection = learner(c);
      let offset = 0;
      blocks.forEach(([block, title, length], idx) => {
        addBlock(block, title, length, offset);
        add("programme_module", id, idx + 1, block);
        for (let i = 0; i < length; i++) {
          const n = offset + i,
            day =
              id === "accounts"
                ? 1
                : 1 +
                  Math.floor(n / c.frequency) * 7 +
                  (id === "year" ? Math.floor(n / 12) * 7 : 0);
          add(
            "timetable",
            id,
            "draft",
            n + 1,
            day,
            id === "accounts"
              ? [540, 645, 780, 885][n]
              : 540 + (n % c.frequency) * c.minutes,
            c.minutes,
            block + "/" + (i + 1),
            c.classes[n].content.title,
          );
        }
        offset += length;
      });
      if (offset !== c.classes.length) throw Error("Unmapped class");
      function addBlock(block, title, length, start) {
        if (modules.has(block)) return;
        modules.add(block);
        add("module", block, title, "1");
        for (let i = 0; i < length; i++) {
          const n = start + i,
            l = c.classes[n].content,
            key = block + "/" + (i + 1),
            visible = projection.classes[n];
          add("lesson", key, block, i + 1, l.title, c.outcomes[n], c.minutes);
          for (const k of materials)
            add(
              "material",
              key,
              k,
              Object.hasOwn(visible, k) ? "practice" : "staff",
              l[k],
            );
          add(
            "material",
            key,
            "slides",
            "practice",
            JSON.stringify(visible.slides),
          );
          add(
            "material",
            key,
            "notes",
            "staff",
            JSON.stringify(l.slides.map((s) => s.notes)),
          );
          const item = cases.find((x) => x[0] === c.classes[n].focus);
          if (item)
            add(
              "practice_item",
              key,
              item[7],
              JSON.stringify(item[8]),
              item[9],
              item[10],
            );
        }
      }
    }
    for (const [org, c] of Object.entries(catalog))
      if (org !== "lessonahead" && org !== "ilmvero") programme("studio-" + org, c, [org], [[org, c.title, c.classes.length]]);
    for (const [id, title, scope] of plans) {
      const orgs = scope.split(" "),
        c = pack(id, orgs[0]);
      const blocks =
        id === "accounts"
          ? [
              ["ledgers", "Ledger basics", 2],
              ["period", "Period end", 2],
            ]
          : id === "books"
            ? [["ledgers", "Ledger basics", 2]]
            : [[id, title, c.classes.length]];
      programme(id, c, orgs, blocks);
    }
    programme(
      "year",
      annual("skillfinch"),
      ["skillfinch", "unipathway"],
      units.map(([name], i) => ["digital-" + (i + 1), name, 4]),
    );
    if (db.prepare("pragma foreign_key_check").all().length)
      throw Error("Missing dependency");
    db.exec("commit");
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [, , out, refs, links] = process.argv;
  const read = (p) => (p ? JSON.parse(readFileSync(p, "utf8")) : []);
  closeSync(openSync(out, "wx", 0o600));
  const db = new DatabaseSync(out);
  try {
    snapshot(db, read(refs), read(links));
    db.close();
  } catch (e) {
    db.close();
    unlinkSync(out);
    throw e;
  }
}
