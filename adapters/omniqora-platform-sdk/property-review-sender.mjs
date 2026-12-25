// Server-only review handoff shared by source product adapters.
// Claim fields are opaque references, never a link, credentials or personal data.
import { createPropertyReviewEvent } from "./property-review.mjs";
import { createOmniqoraPlatformClient } from "./client.mjs";
const uuid = x => typeof x === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const keys = ["productKey","sourceOrgId","mappingId","tenantId","leaseToken","reviewId","reviewKind","revision","occurredAt"];
const exact = x => x && typeof x === "object" && !Array.isArray(x) && Object.keys(x).length === keys.length && keys.every(k=>Object.hasOwn(x,k));
export async function submitPropertyReviewClaim({enabled, expectedProduct, claim, resolveBinding, verifyLease, acknowledge, fetchImpl}) {
  if (enabled !== true) return {status:"disabled"};
  if (!exact(claim) || claim.productKey !== expectedProduct ||
      !["sourceOrgId","mappingId","tenantId","leaseToken","reviewId"].every(k=>uuid(claim[k]))) return {status:"invalid_claim"};
  // Snapshot before awaiting any server port. Retrying a claim must preserve the
  // immutable review id, product, revision, kind and timestamp.
  const current=Object.freeze({...claim});
  let event;
  try {
    event=createPropertyReviewEvent(expectedProduct,{reviewId:current.reviewId,reviewKind:current.reviewKind,revision:current.revision,occurredAt:current.occurredAt});
  } catch { return {status:"invalid_claim"}; }
  let binding;
  try { binding=await resolveBinding(current); } catch { return {status:"mapping_unavailable"}; }
  if (!binding || binding.active!==true || binding.authorised!==true || binding.productKey!==expectedProduct ||
      binding.sourceOrgId!==current.sourceOrgId || binding.mappingId!==current.mappingId || binding.tenantId!==current.tenantId)
    return {status:"mapping_unavailable"};
  // Credentials come only from the trusted resolver. Snapshot them before
  // the asynchronous lease check; never accept them inside a queued claim.
  let sdk;
  try {
    sdk=createOmniqoraPlatformClient({origin:binding.origin,token:binding.token,tenantId:current.tenantId,productKey:expectedProduct,fetchImpl});
  } catch { return {status:"mapping_unavailable"}; }
  try {
    if (await verifyLease(current)!==true) return {status:"stale_claim"};
  } catch { return {status:"stale_claim"}; }
  try {
    const receipt=await sdk.event(event);
    if (!uuid(receipt.id) || receipt.reviewStatus!=="received_not_processed") return {status:"unconfirmed"};
    if (await acknowledge(Object.freeze({
      reviewId:current.reviewId, sourceOrgId:current.sourceOrgId, mappingId:current.mappingId,
      tenantId:current.tenantId, productKey:expectedProduct, leaseToken:current.leaseToken,
      revision:current.revision, receiptId:receipt.id,
    }))!==true) return {status:"unconfirmed"};
    return {status:"received",receiptId:receipt.id};
  } catch {
    // An ambiguous transport or storage result is never a confirmed operation.
    // The source owns the fenced recovery and retries the identical event.
    return {status:"unconfirmed"};
  }
}
