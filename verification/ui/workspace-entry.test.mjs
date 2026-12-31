import { test } from "node:test";
import assert from "node:assert/strict";
import { findWorkspace, provisionWorkspace } from "../../src/lib/workspace-entry.ts";

const input = { name: "  North School  ", confirmSeparateWorkspace: true };
const row = {
  tenant_id: "a",
  role: "viewer",
  tenants: { id: "a", name: "School", slug: "school" },
};
function fixture(steps) {
  const calls = [];
  const supabase = {
    from(name) {
      assert.equal(name, "tenant_members");
      const order = [];
      return {
        select() {
          return this;
        },
        eq(k, v) {
          assert.deepEqual([k, v], ["user_id", "staff"]);
          return this;
        },
        order(k) {
          order.push(k);
          return this;
        },
        limit(n) {
          assert.equal(n, 1);
          return this;
        },
        maybeSingle() {
          assert.deepEqual(order, ["created_at", "tenant_id"]);
          assert.ok(steps.length);
          return steps.shift();
        },
      };
    },
    rpc(fn, args) {
      calls.push([fn, args]);
      return { data: { id: "a" } };
    },
  };
  return { ctx: { userId: "staff", supabase }, calls };
}
test("author-only visits and repeated lookups create nothing", async () => {
  const { ctx, calls } = fixture([{ data: null }, { data: null }]);
  assert.equal(await findWorkspace(ctx), null);
  assert.equal(await findWorkspace(ctx), null);
  assert.deepEqual(calls, []);
});
test("existing or newly assigned membership keeps its real role", async () => {
  const { ctx, calls } = fixture([{ data: row }]);
  assert.equal((await provisionWorkspace(ctx, input)).role, "viewer");
  assert.deepEqual(calls, []);
});
test("failed membership lookup or a missing relation cannot trigger creation", async () => {
  for (const result of [{ error: {} }, { data: { ...row, tenants: null } }]) {
    const { ctx, calls } = fixture([result]);
    await assert.rejects(provisionWorkspace(ctx, input), /verify/);
    assert.equal(calls.length, 0);
  }
});
test("a blank name, absent confirmation and client-selected authority are refused", async () => {
  for (const data of [
    { name: "A" },
    { ...input, name: " " },
    { ...input, name: "a".repeat(101) },
    { ...input, confirmSeparateWorkspace: false },
    { ...input, role: "owner" },
    { ...input, tenantId: "a" },
  ]) {
    const { ctx, calls } = fixture([]);
    await assert.rejects(provisionWorkspace(ctx, data));
    assert.equal(calls.length, 0);
  }
});
test("creation uses an opaque slug and rechecks server-side membership", async () => {
  const { ctx, calls } = fixture([{ data: null }, { data: row }]);
  const result = await provisionWorkspace(ctx, input);
  assert.equal(result.role, "viewer");
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "create_my_tenant");
  assert.equal(calls[0][1]._name, "North School");
  assert.match(calls[0][1]._slug, /^workspace-[a-f0-9-]{36}$/);
});
test("a missing or different membership after creation is not accepted", async () => {
  for (const data of [null, { ...row, tenant_id: "b", tenants: { ...row.tenants, id: "b" } }]) {
    const { ctx, calls } = fixture([{ data: null }, { data }]);
    await assert.rejects(provisionWorkspace(ctx, input), /confirmed/);
    assert.equal(calls.length, 1);
  }
});
