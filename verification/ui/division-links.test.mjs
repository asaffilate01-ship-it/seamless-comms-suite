import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { workspaceGroups } from "../../src/components/app/workspace-navigation.ts";
import { workspacePath } from "../../src/components/app/return-path.ts";
import { lastObservation, selectedProduct } from "../../src/modules/connectors/evidence.ts";
const pages = JSON.parse(readFileSync("native/workspace/pages.json", "utf8"));
const routes = readFileSync("src/routeTree.gen.ts", "utf8");
test("native directory and workspace groups cover the same registered pages", () => {
  const paths = pages.map((row) => row[2]);
  assert.equal(new Set(paths).size, paths.length);
  assert.deepEqual([...paths].sort(), workspaceGroups.flatMap((g) => g.paths).sort());
  for (const path of paths)
    assert.ok(routes.includes("'" + path + "'") || routes.includes('"' + path + '"'), path);
});
test("login resume accepts internal workspace destinations without queries or fragments", () => {
  for (const [, , path] of pages) assert.equal(workspacePath(path), path);
  for (const path of [
    "/landlord/other",
    "/landlord?org=test",
    "//host",
    "/app/../admin",
    "/app/a?b",
    "/app/a#b",
    "https://host/app",
    "/app/%2F",
    "/auth",
  ])
    assert.equal(workspacePath(path), "/app");
  for (const { url } of JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")).shortcuts)
    assert.equal(workspacePath(url), url);
});
test("an unrelated binding cannot stand in for the selected provider", () => {
  const binding = { id: "prod", provider_key: "meta" };
  const rows = [
    { binding_id: "test", provider_key: "meta" },
    { binding_id: "prod", provider_key: "other" },
  ];
  assert.equal(lastObservation(binding, rows), undefined);
  const current = { binding_id: "prod", provider_key: "meta", status: "unverified" };
  assert.equal(lastObservation(binding, [...rows, current]), current);
  assert.equal(selectedProduct(["school-b"], "school-a"), "school-b");
  assert.equal(selectedProduct([], "school-a"), "");
});
