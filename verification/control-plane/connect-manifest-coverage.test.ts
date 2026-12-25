import assert from "node:assert/strict";
import test from "node:test";
import { readBindings, available } from "../../src/modules/ecosystem/bridge-core";
import { CONNECT_PRODUCT_MANIFESTS, receiptAllowed } from "../../src/modules/connect/product-manifests";

function read(product: string, contracts = ["communication_event"]) {
  return readBindings({ OMNIQORA_BRIDGES_JSON: JSON.stringify([{
    id: "isolated", product, tenant: crypto.randomUUID(), project: crypto.randomUUID(),
    serviceUser: crypto.randomUUID(), externalTenant: "test", allowedScopes: ["test"],
    secretEnv: "OQ_BRIDGE_FIXTURE", protocol: "bearer", enabled: false,
    expiresAt: "2030-01-01T00:00:00Z", contracts, profile: "transaction", dailyLimit: 10
  }]) });
}

test("all Connect manifests can be registered without activating a provider", () => {
  for (const { product } of CONNECT_PRODUCT_MANIFESTS) {
    const [binding] = read(product);
    assert.equal(binding.product, product);
    assert.equal(available(binding, {}), false);
  }
});

test("Connect-only products cannot gain other contracts", () => {
  for (const product of ["mealdeck","kindelo","dulcis","fleetora","fleetpulse-uae","quantminster"]) {
    assert.throws(() => read(product, ["communication_event","generic_draft"]), /invalid/);
  }
  assert.throws(() => read("undeclared-product"), /invalid/);
});

test("receipt pilots cannot carry customer content or invoke tools", () => {
  for (const product of ["mealdeck","lawquo","formationgenie","quantminster"]) {
    assert.deepEqual(CONNECT_PRODUCT_MANIFESTS.find(m=>m.product===product)?.tools,[]);
    assert.equal(receiptAllowed(product,{metadata:{}}),true);
    for (const extra of [{message:{}},{recipient:{}},{metadata:{name:"fixture"}}]) {
      assert.equal(receiptAllowed(product,{metadata:{},...extra}),false);
    }
  }
});

test("every catalogue key has an explicit contract and check-only sources reject content", async () => {
  const { readFileSync } = await import("node:fs");
  const catalogue = JSON.parse(readFileSync("src/modules/ecosystem/catalogue.json","utf8"));
  const keys = new Set(CONNECT_PRODUCT_MANIFESTS.map(m=>m.product));
  assert.equal(keys.size, CONNECT_PRODUCT_MANIFESTS.length);
  for (const row of catalogue) assert.ok(keys.has(row.product), row.product);
  for (const item of CONNECT_PRODUCT_MANIFESTS.filter(m=>m.events.includes("connection.check"))) {
    assert.equal(item.receiptOnly,true);
    assert.deepEqual(item.events,["connection.check"]);
    assert.deepEqual(item.tools,[]);
    assert.equal(receiptAllowed(item.product,{metadata:{}}),true);
    for (const extra of [{message:{}},{recipient:{}},{metadata:{name:"fixture"}}])
      assert.equal(receiptAllowed(item.product,{metadata:{},...extra}),false);
  }
});
