import test from "node:test";
import assert from "node:assert/strict";
import {createPropertyReviewEvent,isPropertyReviewEvent} from "./property-review.mjs";
import {createOmniqoraPlatformClient} from "./client.mjs";
const a={reviewId:"12345678-1234-4123-8123-123456789abc", reviewKind:"repair", revision:1, occurredAt:"2026-12-25T18:30:00.000Z"};
const tenantId="12345678-1234-4123-8123-123456789abd";
const event=createPropertyReviewEvent("gabley",a);
test("stable reference, unchanged payload and revision-specific key",()=>{
 assert.deepEqual(event,createPropertyReviewEvent("gabley",a));
 assert.notEqual(event.idempotencyKey,createPropertyReviewEvent("gabley",{...a,revision:2}).idempotencyKey);
 assert.ok(isPropertyReviewEvent({...event,tenantId,productKey:"gabley"}));
});
test("reject unknown source, unsupported review, malformed values, free text and scope injection",()=>{
 for(const [product,input] of [["axiom",a],["premisora",a],["gabley",{...a,reviewId:"bad"}],["gabley",{...a,revision:0}],["gabley",{...a,occurredAt:"2026-02-30T12:00:00.000Z"}],["gabley",{...a,tenantId}],["gabley",{...a,address:"private"}]])assert.throws(()=>createPropertyReviewEvent(product,input));
 for(const invalid of [{...event,productKey:"premisora",tenantId},{...event,productKey:"gabley",tenantId,payload:{...event.payload,phone:"private"}},{...event,productKey:"gabley",tenantId,correlationId:"extra"},{...event,productKey:"gabley",tenantId,idempotencyKey:"changed"}])assert.equal(isPropertyReviewEvent(invalid),false);
});
test("existing server SDK binds tenant and product and receives only a receipt",async()=>{
 let called=0;
 const api=createOmniqoraPlatformClient({origin:"https://example.com",token:"test_key."+"a".repeat(32),tenantId,productKey:"gabley",fetchImpl:async(url,init)=>{
  called++;
  assert.equal(url.pathname,"/api/platform/runtime");assert.equal(init.redirect,"error");
  const body=JSON.parse(init.body);assert.equal(body.operation,"event.emit");assert.ok(isPropertyReviewEvent(body.event));
  return Response.json({id:"fixture-receipt",reviewStatus:"received_not_processed"},{status:201});
 }});
 const out=await api.event(event);assert.equal(out.reviewStatus,"received_not_processed");assert.equal(called,1);
 await assert.rejects(api.event({...event,tenantId}));assert.equal(called,1);
});
