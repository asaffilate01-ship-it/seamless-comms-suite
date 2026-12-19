import { expect, test } from "bun:test";
import { assertPracticeScope } from "../../src/modules/practice-delivery/scope";

function fixture(overrides = {}) {
  const rows: Record<string, any> = {
    tenants: { id: "a", status: "active" },
    tenant_products: { tenant_id: "a", product_key: "p", status: "active" },
    practice_clients: { id: "c", tenant_id: "a", product_key: "p" },
    practice_engagements: { id: "e", tenant_id: "a", product_key: "p", client_id: "c" },
    practice_proposals: { id: "q", tenant_id: "a", product_key: "p", client_id: "c" },
    ...overrides,
  };
  return {
    from(table: string) {
      let data = rows[table];
      return {
        select() {
          return this;
        },
        eq(key: string, value: string) {
          if (data?.[key] !== value) data = null;
          return this;
        },
        maybeSingle() {
          return { data };
        },
      };
    },
  };
}
const input = { tenantId: "a", productKey: "p", clientId: "c", engagementId: "e" };
test("matching job and proposal may be selected", async () => {
  await assertPracticeScope(fixture(), input);
  await assertPracticeScope(fixture(), { tenantId: "a", proposalId: "q" });
});
test("reject another client, product, tenant and stale references", async () => {
  for (const change of [
    { client_id: "b" },
    { product_key: "z" },
    { tenant_id: "b" },
    { id: "removed" },
  ]) {
    const row = { tenant_id: "a", product_key: "p", client_id: "c", id: "e", ...change };
    await expect(
      assertPracticeScope(fixture({ practice_engagements: row }), input),
    ).rejects.toThrow();
  }
  await expect(
    assertPracticeScope(fixture(), { tenantId: "b", proposalId: "q" }),
  ).rejects.toThrow();
});
test("suspended workspace or product cannot mutate work", async () => {
  for (const table of ["tenants", "tenant_products"]) {
    await expect(
      assertPracticeScope(
        fixture({ [table]: { id: "a", tenant_id: "a", product_key: "p", status: "suspended" } }),
        input,
      ),
    ).rejects.toThrow();
  }
});
