import test from "node:test";
import assert from "node:assert/strict";
import {mappingProblem} from "../../src/modules/connect/channel-policy.ts";
import {CONNECT_PRODUCT_MANIFESTS,connectManifest} from "../../src/modules/connect/product-manifests.ts";

const source = {product:"dishbee",external:"test-tenant",kind:"location",scope:"test-branch"};
test("every receipt-only contract blocks number setup",()=>{
  for (const entry of CONNECT_PRODUCT_MANIFESTS) {
    const problem=mappingProblem({...source,product:entry.product},entry);
    assert.equal(!!problem,!!entry.receiptOnly,entry.product);
  }
});
test("validates tenant and routing scope before provider access",()=>{
  for(const patch of [{product:"unknown"},{external:" "},{scope:null},{kind:"unsupported"},{kind:"department",scope:""}]){
    const row={...source,...patch};
    assert.ok(mappingProblem(row,connectManifest(row.product)));
  }
  assert.equal(mappingProblem({...source,product:"omniqora",external:null,kind:"tenant",scope:null}),null);
});
