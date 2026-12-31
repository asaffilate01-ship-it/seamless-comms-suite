// Run with Node 22.18+ or node --experimental-strip-types --test.
import test from "node:test";
import assert from "node:assert/strict";
import { candidates, ukAreas } from "../src/modules/growth/directoryIndex.ts";
import {
  areaPrefix,
  directoryChoices,
  inCoverage,
  publicPage,
} from "../src/modules/growth/directoryQueue.ts";

test("area lookup returns only the prefix, including split London districts", () => {
  for (const [value, prefix] of [
    [" lu2 3ab ", "LU"],
    ["SW1A 1AA", "SW"],
    ["b1", "B"],
    ["CF", "CF"],
    ["EH12", "EH"],
    ["London", ""],
    ["1 Road", ""],
  ])
    assert.equal(areaPrefix(value), prefix);
});
test("GB omits BT-only candidates and keeps cross-region directories", () => {
  const domains = Object.keys(candidates);
  const gb = directoryChoices(domains, candidates, true, "", []);
  assert.equal(
    Object.keys(ukAreas).filter((code) => code !== "BT").length,
    120,
  );
  assert.ok(gb.length >= 414);
  assert.ok(!gb.includes("yellowtom.ie"));
  assert.ok(
    directoryChoices(domains, candidates, false, "BT", []).includes(
      "yellowtom.ie",
    ),
  );
  assert.equal(inCoverage(["BT", "LU"], true), true);
  assert.equal(inCoverage(["BT"], true), false);
  for (const area of ["LU", "CF", "EH"]) {
    const results = directoryChoices(domains, candidates, true, area, []);
    assert.ok(
      results.length && results.every((d) => candidates[d].includes(area)),
    );
  }
});
test("recorded and selected domains are excluded even with different presentation", () => {
  assert.deepEqual(
    directoryChoices(["one.test", "two.test", "three.test"], {}, true, "", [
      "https://www.ONE.test/",
      "two.test",
    ]),
    ["three.test"],
  );
});
test("receipt links are limited to the directory and its subdomains", () => {
  for (const path of [
    "https://directory.test/example",
    "https://uk.directory.test/review/brand.test",
  ])
    assert.ok(publicPage("directory.test", path));
  for (const path of [
    null,
    "http://directory.test/a",
    "https://evildirectory.test/a",
    "https://directory.test.example/a",
    "https://directory.test@evil.test/a",
    "https://directory.test/a?token=private",
    "https://directory.test/../path",
    "javascript:alert(1)",
  ])
    assert.equal(publicPage("directory.test", path), false);
});
