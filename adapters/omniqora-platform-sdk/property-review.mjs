// Portable, dependency-free, metadata-only property review contract.
// Does not authorize data access or dispatch. Only use after source review and
// trusted tenant/product mapping. The receiver independently enforces scope.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const KINDS = Object.freeze({
  gabley: Object.freeze(["repair", "compliance", "communication"]),
  immoviq: Object.freeze(["repair", "compliance", "communication"]),
  "hmo-flow": Object.freeze(["repair", "compliance", "communication"]),
  craftvaro: Object.freeze(["repair", "compliance"]),
  premisora: Object.freeze(["compliance"]),
});
const scopeKeys = ["tenantId", "productKey"];
const eventKeys = ["eventType","eventVersion","occurredAt","sourceService","subjectType","subjectId","idempotencyKey","dataClassification","payload"];
function exactKeys(value, keys) {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(k=>Object.hasOwn(value,k));
}
const canonicalTime = x => typeof x === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x) &&
  Number.isFinite(Date.parse(x)) && new Date(x).toISOString() === x;
export const PROPERTY_REVIEW_EVENT = "property.review.requested";
export function createPropertyReviewEvent(productKey, input) {
  if (!exactKeys(input, ["reviewId","reviewKind","revision","occurredAt"]) ||
      !Object.hasOwn(KINDS, productKey) || !KINDS[productKey].includes(input.reviewKind) ||
      typeof input.reviewId!=="string" || !UUID.test(input.reviewId) ||
      !Number.isSafeInteger(input.revision) || input.revision < 1 ||
      !canonicalTime(input.occurredAt)) throw new Error("Invalid property review reference");
  return Object.freeze({
    eventType: PROPERTY_REVIEW_EVENT, eventVersion: 1, occurredAt: input.occurredAt,
    sourceService: "property-review-v1", subjectType: "property-review", subjectId: input.reviewId,
    idempotencyKey: "property-review:"+input.reviewId+":"+input.revision,
    dataClassification: "internal",
    payload: Object.freeze({reviewKind: input.reviewKind, revision: input.revision}),
  });
}
export function isPropertyReviewEvent(input) {
  if (!exactKeys(input, [...scopeKeys,...eventKeys]) || typeof input.tenantId !== "string" || !UUID.test(input.tenantId) ||
    !exactKeys(input.payload, ["reviewKind","revision"])) return false;
  try {
    const expected = createPropertyReviewEvent(input.productKey, {
      reviewId: input.subjectId, reviewKind: input.payload.reviewKind,
      revision: input.payload.revision, occurredAt: input.occurredAt,
    });
    return eventKeys.every(k => k === "payload" || input[k] === expected[k]);
  } catch { return false; }
}
