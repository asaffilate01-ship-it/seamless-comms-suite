import test from "node:test";
import assert from "node:assert/strict";
import { submitPropertyReviewClaim } from "./property-review-sender.mjs";
import { isPropertyReviewEvent } from "./property-review.mjs";
const id=n=>"12345678-1234-4123-8123-123456789ab"+n;
const claim={productKey:"gabley",sourceOrgId:id("1"),mappingId:id("2"),tenantId:id("3"),leaseToken:id("4"),reviewId:id("5"),reviewKind:"repair",revision:1,occurredAt:"2026-12-25T18:30:00.000Z"};
const bind=c=>({active:true,authorised:true,productKey:c.productKey,sourceOrgId:c.sourceOrgId,mappingId:c.mappingId,tenantId:c.tenantId,origin:"https://example.com",token:"fixture_key."+"x".repeat(32)});
const receiptId=id("6");
const products=["gabley","immoviq","hmo-flow","craftvaro","premisora"];
test("all five existing review sources use the exact bounded contract and fenced acknowledgement",async()=>{
  for(const productKey of products){
    const c={...claim,productKey,reviewKind:productKey==="premisora"?"compliance":"repair"};
    const out=await submitPropertyReviewClaim({enabled:true,expectedProduct:productKey,claim:c,resolveBinding:async()=>bind(c),verifyLease:async x=>{assert.ok(Object.isFrozen(x));return true;},acknowledge:async ack=>{
      assert.deepEqual(ack,{reviewId:c.reviewId,sourceOrgId:c.sourceOrgId,mappingId:c.mappingId,tenantId:c.tenantId,productKey,leaseToken:c.leaseToken,revision:c.revision,receiptId});return true;
    },fetchImpl:async (url,init)=>{assert.equal(url.pathname,"/api/platform/runtime");const {event}=JSON.parse(init.body);assert.ok(isPropertyReviewEvent(event));assert.equal(event.productKey,productKey);assert.equal(event.tenantId,c.tenantId);assert.equal(event.subjectId,c.reviewId);return Response.json({id:receiptId,reviewStatus:"received_not_processed"},{status:201});}});
    assert.deepEqual(out,{status:"received",receiptId});
  }
});
test("disabled, extra fields, wrong product, tenant, stale lease and resolver error make zero requests",async()=>{
  let calls=0,ack=0;const ports={enabled:true,expectedProduct:"gabley",claim,resolveBinding:async()=>bind(claim),verifyLease:async()=>true,acknowledge:async()=>{ack++;return true;},fetchImpl:async()=>{calls++;throw Error("forbidden");}};
  const cases=[
    [{enabled:false},"disabled"],
    [{claim:{...claim,token:"forbidden"}},"invalid_claim"],
    [{expectedProduct:"immoviq"},"invalid_claim"],
    [{claim:{...claim,revision:0}},"invalid_claim"],
    [{resolveBinding:async()=>({...bind(claim),tenantId:id("7")})},"mapping_unavailable"],
    [{resolveBinding:async()=>({...bind(claim),mappingId:id("7")})},"mapping_unavailable"],
    [{resolveBinding:async()=>({...bind(claim),sourceOrgId:id("7")})},"mapping_unavailable"],
    [{resolveBinding:async()=>({...bind(claim),productKey:"immoviq"})},"mapping_unavailable"],
    [{resolveBinding:async()=>{throw Error("fixture");}},"mapping_unavailable"],
    [{verifyLease:async()=>false},"stale_claim"],
    [{verifyLease:async()=>{throw Error("fixture");}},"stale_claim"],
  ];
  for(const [override,status] of cases)assert.deepEqual(await submitPropertyReviewClaim({...ports,...override}),{status});
  assert.equal(calls,0);assert.equal(ack,0);
});
test("network/receipt failure and stale ack never claim completion; exact retries preserve event key",async()=>{
  let ack=0;const bodies=[];
  const ports={enabled:true,expectedProduct:"gabley",claim,resolveBinding:async()=>bind(claim),verifyLease:async()=>true,acknowledge:async()=>{ack++;return false;}};
  const bad=[async()=>{throw Error("offline")},async()=>Response.json({id:receiptId,reviewStatus:"processed"},{status:201}),async()=>Response.json({id:"invalid",reviewStatus:"received_not_processed"},{status:201})];
  for(const fetchImpl of bad)assert.equal((await submitPropertyReviewClaim({...ports,fetchImpl})).status,"unconfirmed");
  assert.equal(ack,0);
  const fetchImpl=async(_,init)=>{bodies.push(init.body);return Response.json({id:receiptId,reviewStatus:"received_not_processed"},{status:201});};
  assert.equal((await submitPropertyReviewClaim({...ports,fetchImpl})).status,"unconfirmed");
  assert.equal((await submitPropertyReviewClaim({...ports,fetchImpl,claim:{...claim,leaseToken:id("8")}})).status,"unconfirmed");
  assert.equal(ack,2);assert.equal(bodies[0],bodies[1]);
});
test("mutable original claim is not trusted after awaiting resolver",async()=>{
  const c={...claim};
  const out=await submitPropertyReviewClaim({enabled:true,expectedProduct:"gabley",claim:c,resolveBinding:async snap=>{c.tenantId=id("9");return bind(snap);},verifyLease:async snap=>snap.tenantId===claim.tenantId,acknowledge:async ack=>ack.tenantId===claim.tenantId,fetchImpl:async(_,init)=>{assert.equal(JSON.parse(init.body).event.tenantId,claim.tenantId);return Response.json({id:receiptId,reviewStatus:"received_not_processed"},{status:200});}});
  assert.equal(out.status,"received");
});
