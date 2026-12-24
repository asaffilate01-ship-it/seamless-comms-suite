import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deck, handbook, assessment } from "../exports.js";
import { plans, pack } from "./pilots.mjs";
import { annual } from "./year.mjs";
import { handout } from "./player.mjs";
import { manifest } from "../web/revisions.js";
import { catalog } from "../catalog.js";
const root = process.argv[2];
mkdirSync(root, { mode: 0o700 });
for (const [id, c, org] of [
  ...plans.map(([id, , scope]) => [
    id,
    pack(id, scope.split(" ")[0]),
    scope.split(" ")[0],
  ]),
  ["year", annual("skillfinch"), "skillfinch"],
  ...Object.entries(catalog).map(([org, c]) => ["studio-" + org, c, org]),
]) {
  const save = (type, file, data) => {
    const dir = join(root, type, id);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    writeFileSync(join(dir, file), data, { flag: "wx", mode: 0o600 });
  };
  save("Staff", "course.json", JSON.stringify(c, null, 2));
  save("Staff", "outcomes.json", JSON.stringify(manifest(c), null, 2));
  save("Practice", "workshop.html", handout(c));
  if (org === "lessonahead") continue; // unbound, no borrowed branding
  for (const staff of [false, true]) {
    const type = staff ? "Staff" : "Practice";
    save(
      type,
      staff ? "tutor-guide.docx" : "workbook.docx",
      await handbook(org, c, staff, "draft"),
    );
    save(
      type,
      staff ? "key.docx" : "practice.docx",
      await assessment(c, staff),
    );
    for (let i = 0; i < c.classes.length; i++) {
      save(
        type,
        "class-" + String(i + 1).padStart(2, "0") + ".pptx",
        await deck(org, c, i, staff, "draft"),
      );
    }
  }
}
