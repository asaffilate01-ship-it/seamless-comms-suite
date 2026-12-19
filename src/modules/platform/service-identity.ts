import { createHash, timingSafeEqual } from "node:crypto";

export type ServiceIdentityScope = {
  tenantId: string;
  productKey: string;
  brandIds?: string[];
  locationIds?: string[];
  capabilities: string[];
};

export type ServiceCredentialRecord = {
  id: string;
  keyId: string;
  secretHash: string;
  status: "active" | "disabled" | "expired";
  expiresAt?: string | null;
  scopes: ServiceIdentityScope[];
};

export function hashServiceSecret(secret: string) {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

export function verifyServiceSecret(secret: string, expectedHash: string) {
  // Node's hex decoder silently truncates malformed input; require a complete digest.
  if (typeof expectedHash !== "string" || expectedHash.length !== 64 || !/^[a-fA-F0-9]{64}$/.test(expectedHash)) return false;
  const actual = Buffer.from(hashServiceSecret(secret), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function parseServiceAuthorization(header: string | null) {
  if (!header?.startsWith("Bearer ")) throw new Error("Service authorization required");
  const token = header.slice(7);
  const separator = token.indexOf(".");
  if (separator < 1 || separator === token.length - 1) throw new Error("Invalid service credential");
  const keyId = token.slice(0, separator);
  const secret = token.slice(separator + 1);
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(keyId) || secret.length < 32 || secret.length > 256) {
    throw new Error("Invalid service credential");
  }
  return { keyId, secret };
}

/** Null is an explicitly non-expiring credential; corrupt expiry data fails closed. */
export function credentialExpiryRefused(expiresAt: string | null | undefined, now = new Date()) {
  const current = now.getTime();
  if (!Number.isFinite(current)) return true;
  if (expiresAt == null) return false;
  const expiry = typeof expiresAt === "string" ? Date.parse(expiresAt) : NaN;
  return !Number.isFinite(expiry) || expiry <= current;
}

export function authoriseServiceScope(
  record: ServiceCredentialRecord,
  requested: {
    tenantId: string;
    productKey: string;
    brandId?: string | null;
    locationId?: string | null;
    capability: string;
  },
  now = new Date(),
) {
  if (record.status !== "active") throw new Error("Service credential is not active");
  if (credentialExpiryRefused(record.expiresAt, now)) {
    throw new Error("Service credential expired");
  }
  const match = record.scopes.find((scope) =>
    scope.tenantId === requested.tenantId &&
    scope.productKey === requested.productKey &&
    (!scope.brandIds?.length || (!!requested.brandId && scope.brandIds.includes(requested.brandId))) &&
    (!scope.locationIds?.length || (!!requested.locationId && scope.locationIds.includes(requested.locationId))) &&
    scope.capabilities.includes(requested.capability)
  );
  if (!match) throw new Error("Service scope refused");
  return match;
}

/** Endpoints that do not apply brand filters must never admit brand-scoped keys.
 * A missing location is a whole-product read/write, not a wildcard for restricted keys.
 * Leave the generic matcher unchanged for separately audited endpoint contracts.
 */
export function authoriseUnbrandedServiceScope(
  record: ServiceCredentialRecord,
  requested: {tenantId:string;productKey:string;locationId?:string|null;capability:string},
  now = new Date(),
) {
  return authoriseServiceScope({
    ...record,
    scopes: record.scopes.filter(scope =>
      !scope.brandIds?.length &&
      (!scope.locationIds?.length || (!!requested.locationId && scope.locationIds.includes(requested.locationId)))
    ),
  }, requested, now);
}
