export const PROPERTY_REVIEW_EVENT: "property.review.requested";
export function createPropertyReviewEvent(productKey:string,input:{reviewId:string;reviewKind:string;revision:number;occurredAt:string}): Readonly<Record<string, unknown>>;
export function isPropertyReviewEvent(input:unknown): boolean;
