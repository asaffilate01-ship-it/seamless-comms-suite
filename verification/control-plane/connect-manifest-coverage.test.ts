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
