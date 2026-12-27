import { test } from "node:test";
import assert from "node:assert/strict";
import {
  planFor,
  checkExample,
  priority,
  orderedProducts,
} from "../../src/modules/connect/service/portfolio";
import {
  brands,
  checklist,
  empty,
  publicDestination,
  status,
  suite,
} from "../../src/modules/connect/service/hub/whatsapp";
import {
  CONNECT_PRODUCT_MANIFESTS,
  receiptAllowed,
} from "../../src/modules/connect/product-manifests";
import { mappingProblem } from "../../src/modules/connect/channel-policy";

const webhook = "https://workspace.invalid/fixture";

test("every catalogue entry rehearses an existing event without delivery or provider access", () => {
  assert.deepEqual(priority, [
    "motoresq",
    "epos",
    "mealdeck",
    "unipathways",
    "skillfinch",
    "fastremit",
    "kindelo",
    "dulcis",
  ]);
  assert.equal(orderedProducts.length, CONNECT_PRODUCT_MANIFESTS.length);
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
    for (const event of events.filter((event) => event !== plan.example)) {
      assert.match(checkExample(product, event, "normal").decision, /Blocked/);
    }
  }
  for (const key of ["unknown", "__proto__", "constructor"]) assert.equal(planFor(key), null);
});

test("receipt-only products cannot fall back to a workspace callback or carry customer data", () => {
  for (const manifest of CONNECT_PRODUCT_MANIFESTS) {
    const product = manifest.product;
    const plan = planFor(product, webhook)!;
    if (!manifest.receiptOnly) {
      assert.equal(plan.receiver, plan.route ?? webhook, product);
      continue;
    }
    // MealDeck has a direct product worker. It still cannot use Omniqora messaging.
    assert.equal(
      plan.receiver,
      product === "mealdeck" ? "https://mealdeck.co.uk/api/whatsapp/webhook" : undefined,
      product,
    );
    const row = { product, external: "fixture", kind: "tenant", scope: null };
    assert.ok(mappingProblem(row, manifest), product);
    assert.ok(receiptAllowed(product, { metadata: {} }), product);
    for (const extra of [
      { message: "fixture" },
      { recipient: "fixture" },
      { metadata: { id: 1 } },
    ]) {
      assert.equal(receiptAllowed(product, { metadata: {}, ...extra }), false, product);
    }
  }
});

test("MoneyBridge keeps the exact browser origin separate from links and activation", () => {
  const b = brands.find((brand) => brand.id === "fastremit")!;
  const plan = planFor(b.id, webhook)!;
  assert.equal(b.url, "https://fastremit.co.uk");
  assert.equal(publicDestination(b), undefined);
  assert.equal(plan.onHold, true);
  assert.equal(plan.route, undefined);
  assert.equal(plan.receiver, undefined);
  assert.equal(plan.receiptOnly, true);
  assert.equal(plan.example, "connection.check");
  assert.equal(checklist(b, empty()).find((task) => task.id === "link")?.status, "To do");
  const completed = empty();
  for (const task of checklist(b, completed)) completed.values[b.id + ".task." + task.id] = "Done";
  assert.equal(status(b, completed).label, "On hold");
  const results = suite(b);
  for (const name of ["Transfer request", "Payment instructions", "Reject checkout"]) {
    assert.equal(results.find((row) => row.title === name)?.actual, "Block action");
  }
  assert.equal(results.find((row) => row.title === "Support")?.actual, "Website or app only");
  for (const text of [plan.handoff, ...b.flows.map((f) => f[2]), ...results.map((r) => r.actual)]) {
    assert.doesNotMatch(text, /https?:|www\.|fastremit\.co\.uk|wa\.me|\/checkout/i);
  }
});

test("protect existing apps and keep recovery registration separate from readiness", () => {
  assert.deepEqual(
    priority.filter((k) => planFor(k)?.preserve),
    ["epos", "mealdeck", "unipathways"],
  );
  for (const b of brands.filter((brand) => planFor(brand.id)?.preserve)) {
    const sim = checklist(b, empty()).find((task) => task.id === "sim")!;
    assert.match(sim.info, /coexistence/);
    assert.match(sim.info, /Do not re-register/);
    assert.equal(status(b, empty()).waba, "Pending");
  }
  const draft = status(
    brands.find((b) => b.id === "motoresq")!,
    empty(),
  );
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
