import { test } from "node:test";
import assert from "node:assert/strict";
import { groupWorkspaceItems, isWorkspacePageActive, mobilePaths, workspaceGroups } from "../../src/components/app/workspace-navigation.ts";

const paths = workspaceGroups.flatMap(group => [...group.paths]);
test("workspace groups and primary mobile shortcuts are unique", () => {
  assert.equal(paths.length, new Set(paths).size);
  assert.equal(mobilePaths.length, 4);
  assert.equal(new Set(mobilePaths).size, mobilePaths.length);
  for (const path of mobilePaths) assert.ok(paths.includes(path));
});
test("all provided pages remain reachable exactly once, including newly added pages", () => {
  const items = [...paths.map(to => ({ to })), { to: "/app/future" }];
  const groups = groupWorkspaceItems(items);
  assert.deepEqual(groups.flatMap(group => group.items).map(item => item.to).sort(), items.map(item => item.to).sort());
  assert.deepEqual(groups.at(-1)?.items, [{ to: "/app/future" }]);
  assert.equal(groups.at(-1)?.key, "other");
});
test("empty groups disappear and group order is intentional", () => {
  const groups = groupWorkspaceItems([{ to: "/app/settings" }, { to: "/app/inbox" }, { to: "/app" }]);
  assert.deepEqual(groups.map(group => group.key), ["home", "engage", "settings"]);
  assert.deepEqual(groupWorkspaceItems([]), []);
});
test("route highlighting respects exact, nested, trailing-slash and sibling boundaries", () => {
  assert.equal(isWorkspacePageActive("/app/", "/app", true), true);
  assert.equal(isWorkspacePageActive("/app/crm", "/app", true), false);
  assert.equal(isWorkspacePageActive("/app/crm/deal", "/app/crm"), true);
  assert.equal(isWorkspacePageActive("/app/agent-factory", "/app/agent"), false);
  assert.equal(isWorkspacePageActive("/app/growth-lab", "/app/growth"), false);
  assert.equal(isWorkspacePageActive("/app/crm/deal", "/app/crm", true), false);
});
