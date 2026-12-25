import test from "node:test";
import assert from "node:assert/strict";
import {serviceReplies, hasWrongServiceLink} from "../../src/modules/connect/service-replies.ts";
const sender={product_key:"epos",scope_kind:"location",scope_id:"stalbans",external_tenant_id:"source"};
const binding=JSON.stringify(["tenant","source","stalbans"]);
test("branch binding is exact and required",()=>{
  const items=serviceReplies("tenant",sender,binding);
  assert.equal(items.length,2);
  assert.equal(hasWrongServiceLink(items[0].text,items),false);
  assert.equal(hasWrongServiceLink(items[0].text,[]),true);
  for(const patch of [{scope_id:"luton"},{scope_kind:"tenant"},{external_tenant_id:"other"},{product_key:"mealdeck"}])
    assert.deepEqual(serviceReplies("tenant",{...sender,...patch},binding),[]);
  for(const b of [undefined,"invalid","[]","{}"])assert.deepEqual(serviceReplies("tenant",sender,b),[]);
  assert.deepEqual(serviceReplies("other",sender,binding),[]);
});
test("recovery sign-in only for the dedicated binding",()=>{
  const moto={...sender,product_key:"motoresq",external_tenant_id:"dcrdsarvdlqfcicgwymq"};
  const [r]=serviceReplies("02ea0c9b-e50f-4cef-b59e-13fbdd27027a",moto);
  assert.match(r.text,/No driver/);
  assert.deepEqual(serviceReplies("other",moto),[]);
  assert.equal(hasWrongServiceLink(r.text,serviceReplies("tenant",sender,binding)),true);
});
test("no shortcut for restricted channels and no payment links for enquiries",()=>{
  for(const product_key of ["fastremit","mealdeck","gabley","unknown","traindirekt"])
    assert.deepEqual(serviceReplies("tenant",{...sender,product_key}),[]);
  for(const product_key of ["skillfinch","unipathways","lessonahead","dishbee","dishbee-plus"]){
    const rows=serviceReplies("tenant",{...sender,product_key});
    assert.ok(rows.length);
    assert.doesNotMatch(JSON.stringify(rows),/https:|£|token=/);
  }
});
