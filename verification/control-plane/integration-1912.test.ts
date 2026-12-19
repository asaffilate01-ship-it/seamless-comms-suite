import { test, expect } from "bun:test";
import { normaliseTheCarApiLot } from "../../src/modules/automotive/auction-providers";
import { assessVehicleHistory } from "../../src/modules/automotive/vehicle-history-intelligence";
import { matchesReceipt } from "../../src/modules/platform/receipt";
import { authoriseServiceScope } from "../../src/modules/platform/service-identity";
import { createOmniqoraPlatformClient } from "../../adapters/omniqora-platform-sdk/client.mjs";
import { usageInputSchema, platformEventInputSchema } from "../../src/modules/platform/events";

test("Japan auction keeps lossless IDs, nested photos and separate opening price", () => {
  const row = {
    auction_id: 2 ** 54,
    auction_id_str: "18014398509481985",
    vault_gallery: { images: [{ url: "https://example.org/photo" }] },
    car_identification: { ChassisNumber: "K-1" },
    model_display: "Test",
    auction_end_at: "2026-12-01T00:00:00Z",
    price: 300,
  };
  expect(normaliseTheCarApiLot(row)).toMatchObject({
    externalLotId: row.auction_id_str,
    images: ["https://example.org/photo"],
    model: "Test",
    chassisNumber: "K-1",
    auctionAt: "2026-12-01T00:00:00.000Z",
    finalPriceMinor: null,
  });
  expect(() => normaliseTheCarApiLot({ auction_id: 2 ** 54 })).toThrow();
});
test("adverse supplemental findings require review across regions", () => {
  const result = assessVehicleHistory(
    "JP",
    [
      {
        area: "stolen",
        sourceId: "report",
        verified: true,
        dataRightsConfirmed: true,
        finding: "flagged",
        checkedAt: "2026-01-01T00:00:00Z",
      },
    ],
    new Date("2026-12-01"),
  );
  expect(result.review).toEqual({ mileage: "unknown", provenance: "review", condition: "unknown" });
  expect(result.status).toBe("needs_review");
});
test("restricted credentials require every scoped dimension", () => {
  const scope = {
    tenantId: "a",
    productKey: "b",
    brandIds: ["x"],
    locationIds: ["y"],
    capabilities: ["events.write"],
  };
  const record = {
    id: "1",
    keyId: "k",
    secretHash: "",
    status: "active" as const,
    scopes: [scope],
  };
  const input = {
    tenantId: "a",
    productKey: "b",
    brandId: "x",
    locationId: "y",
    capability: "events.write",
  };
  expect(authoriseServiceScope(record, input)).toBe(scope);
  for (const override of [
    { brandId: null },
    { locationId: null },
    { brandId: "z" },
    { tenantId: "c" },
  ])
    expect(() => authoriseServiceScope(record, { ...input, ...override })).toThrow();
});
test("replay refuses mutated amounts, routing evidence and timestamps", () => {
  const stored = {
    id: "1",
    payload: { a: 1, b: 2 },
    quantity: 1,
    occurred_at: "2026-01-01T00:00:00+00:00",
  };
  expect(matchesReceipt(stored, { payload: { b: 2, a: 1 }, quantity: 1, occurred_at: "now" })).toBe(
    true,
  );
  expect(matchesReceipt(stored, { quantity: 2 })).toBe(false);
  expect(matchesReceipt(stored, { payload: { b: 2 } })).toBe(false);
  expect(matchesReceipt(stored, { occurred_at: "now" }, "2026-01-02T00:00:00Z")).toBe(false);
});
test("server SDK sends current runtime envelopes, rejecting scope changes and oversized receipts", async () => {
  const tenantId = "56dbd181-bea9-45b7-8bf7-96daa659360e",
    productKey = "test",
    idempotencyKey = "receipt-1";
  const config = {
    tenantId,
    productKey,
    origin: "https://example.org",
    token: "test_key." + "x".repeat(40),
  };
  let calls = 0;
  const sdk = createOmniqoraPlatformClient({
    ...config,
    fetchImpl: async (url: URL, init: RequestInit) => {
      calls++;
      expect(url.pathname).toBe("/api/platform/runtime");
      expect(init.redirect).toBe("error");
      const body = JSON.parse(String(init.body));
      const parsed =
        body.operation === "usage.record"
          ? usageInputSchema.parse(body.usage)
          : platformEventInputSchema.parse(body.event);
      expect(parsed).toMatchObject({ tenantId, productKey, idempotencyKey });
      return Response.json({ id: "ok" });
    },
  });
  await sdk.usage({ metricKey: "call", idempotencyKey });
  await sdk.event({ eventType: "example.created", idempotencyKey });
  await expect(sdk.event({ tenantId, idempotencyKey })).rejects.toThrow();
  expect(calls).toBe(2);
  const huge = createOmniqoraPlatformClient({
    ...config,
    fetchImpl: async () => new Response("x".repeat(65537)),
  });
  await expect(huge.usage({ idempotencyKey })).rejects.toThrow("too large");
});
