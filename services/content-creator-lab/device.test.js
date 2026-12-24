import test from "node:test";
import assert from "node:assert/strict";
import { runLocal, capability, practice } from "./web/device.js";
import { catalog } from "./catalog.js";
const lesson = catalog.unipathway.classes[0].content;
test("Local inference only, constraints, invalid answers and cancellation", async () => {
  let destroyed = 0,
    output = lesson;
  const model = {
    availability: async (o) =>
      o.expectedOutputs[0].languages[0] === "de" ? "unavailable" : "available",
    create: async () => ({
      prompt: async (text, opts) => {
        assert.ok(opts.responseConstraint);
        opts.signal?.throwIfAborted();
        return JSON.stringify(output);
      },
      destroy: () => destroyed++,
    }),
  };
  assert.equal(await capability("traindirekt", model), "unavailable");
  assert.equal(await capability("stemcoach", model), "available");
  assert.deepEqual(await runLocal("unipathway", "lesson", {}, model), lesson);
  output = lesson.slides[0];
  assert.deepEqual(await runLocal("unipathway", "slide", {}, model), output);
  output = {
    evidence: "Uses correct weights",
    improvement: "Show totals",
    practice: "Convert 12",
    grade: 100,
  };
  assert.equal(
    (await runLocal("unipathway", "feedback", {}, model)).grade,
    undefined,
  );
  output = { body: "incomplete" };
  await assert.rejects(runLocal("unipathway", "slide", {}, model));
  await assert.rejects(runLocal("unipathway", "lesson", {}, model));
  await assert.rejects(
    runLocal("unipathway", "lesson", {}, model, AbortSignal.abort()),
  );
  assert.equal(destroyed, 6);
  await assert.rejects(runLocal("unipathway", "slide", {}, null));
  assert.match(practice("11", " 11 ", lesson), /Exact match/);
  assert.match(practice("11", "9", lesson), /Revisit/);
  assert.throws(() => practice("", "", lesson));
});
test("a locally suggested lesson respects the selected class length", async () => {
  const row = { ...lesson, slides: lesson.slides.slice(0, 3) };
  const model = {
    create: async () => ({
      prompt: async (_, args) => {
        assert.equal(args.responseConstraint.properties.slides.minItems, 3);
        return JSON.stringify(row);
      },
      destroy() {},
    }),
  };
  assert.equal(
    (await runLocal("skillfinch", "lesson", { count: 3 }, model)).slides.length,
    3,
  );
  await assert.rejects(runLocal("skillfinch", "lesson", { count: 31 }, model));
});
