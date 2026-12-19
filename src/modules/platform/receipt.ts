import { isDeepStrictEqual } from "node:util";

// A missing timestamp is assigned by the server on first acceptance.
export function matchesReceipt(
  stored: Record<string, unknown>,
  requested: Record<string, unknown>,
  suppliedTime?: string,
) {
  return Object.entries(requested).every(([key, value]) => {
    if (key === "occurred_at") {
      return !suppliedTime || Date.parse(String(stored[key])) === Date.parse(suppliedTime);
    }
    return isDeepStrictEqual(stored[key], value);
  });
}
