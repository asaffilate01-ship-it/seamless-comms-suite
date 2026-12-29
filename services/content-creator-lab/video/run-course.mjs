import { lstatSync, realpathSync, readFileSync } from "node:fs";
import { join, isAbsolute } from "node:path";
import { schools, validate } from "../web/course.js";
import { project } from "../education/connector.mjs";
// A private staff file supplies teaching material, never authority to release.
// The delivery service still verifies the projection against the approved inbox.
export function runCourse(config, id) {
  if (
    !config.requireRelease ||
    !config.videoDir ||
    !isAbsolute(config.videoDir) ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id) ||
    config.runs[id]?.plan !== "video" ||
    !config.runs[id].exchange?.course
  )
    throw Error("Private video binding required");
  const file = join(config.videoDir, id + ".json");
  const stat = lstatSync(file);
  if (
    !stat.isFile() ||
    stat.mode & 0o077 ||
    realpathSync(file) !== file ||
    stat.size > 12000000
  )
    throw Error("Use a private video draft file");
  const c = validate(JSON.parse(readFileSync(file, "utf8")), true);
  if (
    c.school !== schools[config.org] ||
    c.classes.length !== c.outcomes.length ||
    c.classes.some((x, i) => x.ids.length !== 1 || x.ids[0] !== i)
  )
    throw Error("Wrong video edition");
  project(c, config.org);
  return c;
}
