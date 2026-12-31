import { divisions } from "../../src/components/app/divisions.ts";
import { readFileSync, writeFileSync } from "node:fs";
const source = readFileSync(new URL("../../src/components/app/shell.tsx", import.meta.url), "utf8");
const pages = [
  ...source.matchAll(
    /\{ to: "(\/(?:app[^"]*|landlord))", labelKey: "([^"]*)", (?:label: "([^"]*)", )?icon:/g,
  ),
];
const links = divisions.map((entry) => [...entry]);
for (const [, path, key, name] of pages) {
  if (!links.some((d) => d[2] === path)) {
    const title = name || key.split(".").at(-1);
    links.push([title[0].toUpperCase() + title.slice(1), "Workspace", path]);
  }
}
if (
  !pages.length ||
  links.length !== pages.length ||
  links.some((d) => !/^\/(app(\/[a-z0-9-]+)?|landlord)$/.test(d[2]))
)
  throw Error("Review workspace destinations");
const file = new URL("pages.json", import.meta.url),
  data = JSON.stringify(links, null, 2) + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(file, "utf8") !== data) throw Error("Run node native/workspace/generate.mjs");
} else writeFileSync(file, data);
console.log(links.length, "workspace links");
