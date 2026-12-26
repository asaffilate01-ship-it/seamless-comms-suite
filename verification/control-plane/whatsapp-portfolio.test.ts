import { test } from "node:test";
import assert from "node:assert/strict";
import {
  planFor,
  checkExample,
  priority,
  orderedProducts,
} from "../../src/modules/connect/service/portfolio";
import { brands, status, empty } from "../../src/modules/connect/service/hub/whatsapp";
test("every catalogue entry rehearses an existing event without delivery or provider access", () => {
  assert.deepEqual(
    orderedProducts.slice(0, 8).map((p) => p.product),
    priority,
  );
  assert.equal(new Set(orderedProducts.map((p) => p.product)).size, orderedProducts.length);
  for (const { product, events, receiptOnly } of orderedProducts) {
    const plan = planFor(product)!;
    assert.ok(events.includes(plan.example), product);
    assert.equal(plan.receiptOnly, !!receiptOnly);
    for (const signal of ["normal", "duplicate", "stop", "mismatch"] as const) {
      const result = checkExample(product, plan.example, signal);
      assert.equal(result.live, false);
      assert.match(
        result.decision,
        signal === "normal"
          ? /\w/
          : signal === "duplicate"
            ? /ignored/
            : signal === "stop"
              ? /Suppress/
              : /Blocked/,
      );
    }
    assert.match(checkExample(product, "not.declared", "normal").decision, /Blocked/);
  }
  for (const key of ["unknown", "__proto__", "constructor"]) assert.equal(planFor(key), null);
});
test("protect existing apps and keep recovery registration separate from readiness", () => {
  assert.deepEqual(
    priority.filter((k) => planFor(k)?.preserve),
    ["epos", "mealdeck", "unipathways"],
  );
  const draft = status(brands.find((b) => b.id === "motoresq")!, empty());
  assert.equal(draft.phone, "Virtual number identified");
  assert.equal(draft.waba, "Pending");
  assert.equal(draft.label, "In setup");
  assert.match(planFor("motoresq")!.route!, /whatsapp-webhook$/);
  assert.match(planFor("unipathways")!.route!, /private-ingress$/);
  assert.match(planFor("fastremit")!.handoff, /Transfers are blocked/);
  assert.match(planFor("kindelo")!.handoff, /authorised adult/);
  assert.match(planFor("skillfinch")!.handoff, /inside SkillFinch/);
  assert.match(planFor("dulcis")!.handoff, /staff quote/);
  assert.match(checkExample("dulcis", "portal.notice_ready", "normal").decision, /Blocked/);
});
