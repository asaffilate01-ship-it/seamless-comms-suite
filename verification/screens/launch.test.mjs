import assert from "node:assert/strict";
import test from "node:test";
import { screenPreset } from "../../src/modules/screens/sources.ts";
test("only known cross-product launch fragments supply bounded review text", () => {
  for (const name of [
    "classroom",
    "venue",
    "collection",
    "training",
    "event",
    "staff",
    "reception",
    "dispatch",
  ]) {
    const draft = screenPreset("#screens/" + name);
    assert.deepEqual(Object.keys(draft), ["title", "body"]);
    assert.ok(draft.title.length <= 70 && draft.body.length <= 220);
  }
  for (const bad of [
    "#screens/__proto__",
    "#screens/venue?approve=1",
    "#screens/collection/customer",
    "#screens/POST",
    "",
  ])
    assert.equal(screenPreset(bad), null);
});
