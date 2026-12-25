import test from "node:test";
import assert from "node:assert/strict";
import {productPermission,mappingProblem} from "../../src/modules/connect/channel-policy.ts";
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

test("check exact workspace and product on each attempt including after revocation",async()=>{
  let active=true;
  const verify=()=>productPermission("workspace",source,connectManifest(source.product),async params=>{
    assert.deepEqual(params,{p_tenant:"workspace",p_product:"dishbee",p_external:"test-tenant",p_capability:"communication_event"});
    return {data:active,error:null};
  });
  assert.equal(await verify(),true);
  active=false;
  assert.equal(await verify(),false);
  await assert.rejects(productPermission("workspace",source,{},async()=>({data:true,error:"offline"})),/unavailable/);
});
test("invalid or receipt-only mappings cannot dispatch and local setup needs no external connection",async()=>{
  const unused=async()=>{throw Error("Unexpected lookup")};
  assert.equal(await productPermission("workspace",source,undefined,unused),false);
  assert.equal(await productPermission("workspace",source,{receiptOnly:true},unused),false);
  assert.equal(await productPermission("workspace",{...source,scope:null},{},unused),false);
  assert.equal(await productPermission("workspace",{...source,product:"omniqora",external:null},undefined,unused),true);
});
