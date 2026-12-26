import {
  brands,
  empty,
  roles,
  keys,
  locations,
  templates,
  chats,
  tasks,
  taskStates,
  suite,
  type State,
} from "./whatsapp";
export type Change = { action: string; brand: string; item: string; value: string };
function fail(msg: string, _code?: number): never {
  throw Error(msg);
}
export function update(state: State, role: string, input: Change) {
  if (!["owner", "admin"].includes(role)) fail("Administrator required");
  const s = structuredClone(state);
  const { action, brand, item, value } = input;
  if (![action, brand, item, value].every((x) => typeof x === "string")) fail("Invalid selection.");
  const b = brands.find((x) => x.id === brand);
  const at = new Date().toISOString();
  let detail = "";
  if (action === "probe" || action === "test") {
    if (!b && brand !== "all") fail("Choose a test scope.");
    const targets = b ? [b] : brands;
    const all = item === "all";
    if (all) {
      if (!/^run:[01]+$/.test(value) || value.length !== 4 + targets.length)
        fail("Complete the connection checks first.");
      for (const [index, x] of targets.entries()) {
        const pass = value[4 + index] === "1";
        const actual = pass
          ? "Synthetic service check passed"
          : "Connection test failed. Check the service deployment.";
        s.results[x.id + ".service"] = { at, actual, pass };
        if (!pass) {
          s.values[x.id + ".task.qa"] = "Blocked";
          s.failures.unshift({
            at,
            brand: x.id,
            title: "Service connection failed",
            detail: actual,
          });
        }
      }
    } else if (action === "probe" || value !== "run") fail("Choose a test scope.");
    const unavailable = all && value.includes("0");
    if (action === "probe") {
      detail = unavailable
        ? "Service check failed. Review the failure log."
        : "Synthetic service check passed";
    } else {
      const checks = (b ? [b] : brands).flatMap((x) =>
        suite(x)
          .filter((c) => item === "all" || c.key === item)
          .map((c) => ({ ...c, brand: x.id })),
      );
      if (!checks.length) fail("Unknown test.");
      for (const c of checks) {
        s.results[c.key] = { at, pass: c.pass, actual: c.actual };
        if (!c.pass)
          s.failures.unshift({
            at,
            brand: c.brand,
            title: c.title,
            detail: c.actual + " • Expected " + c.expected,
          });
      }
      detail = unavailable
        ? "Service check failed. Review the failure log."
        : checks.filter((c) => c.pass).length +
          " of " +
          checks.length +
          " synthetic checks passed" +
          (checks.length === 1 ? " · " + checks[0].title : "");
    }
  } else {
    if (!b) fail("Unknown brand.");
    const isAdmin = ["owner", "admin"].includes(role);
    const task = tasks(b).find((x) => x.id === item);
    const flow = b.flows.find((x) => x[0] === item);
    let label = "",
      allowed: string[] = [];
    if (action === "incident" && item === "simulate") {
      allowed = [
        "Webhook timeout",
        "Account mismatch",
        "Duplicate receipt",
        "Failed handoff",
        "Missing opt-in",
      ];
      label = "Simulated failure";
      s.failures.unshift({
        at,
        brand,
        title: "Simulated · " + value,
        detail:
          value === "Webhook timeout"
            ? "Check the callback owner before retrying with the same event ID."
            : value === "Duplicate receipt"
              ? "Ignore the repeat and reconcile with the first receipt."
              : value === "Missing opt-in"
                ? "Suppress the reply until consent is verified."
                : "Pause this route and reconcile in the source system.",
      });
    }
    if (task && (action === "role" || action === "task")) {
      if (
        !isAdmin &&
        (action === "role" ||
          [
            "portfolio",
            "phone",
            "app",
            "waba",
            "sim",
            "consent",
            "map",
            "scope",
            "route",
            "hook",
          ].includes(item))
      )
        fail("Administrator review required.", 403);
      if (
        action === "task" &&
        item === "qa" &&
        value === "Done" &&
        (!s.results[b.id + ".service"]?.pass || !suite(b).every((c) => s.results[c.key]?.pass))
      )
        fail("Run all brand checks successfully first.");
      allowed = action === "role" ? roles : taskStates;
      label = task.name;
    }
    if (action === "chat" && flow) {
      allowed = chats;
      label = flow[0] + " conversation";
    }
    if (action === "template" && flow && item !== "Transfer request" && isAdmin) {
      allowed = templates;
      label = flow[0] + " template";
    }
    if (action === "vault" && keys.includes(item) && isAdmin) {
      allowed = locations;
      label = item + " location";
    }
    if (!allowed.includes(value)) fail("This update is unavailable.", 403);
    if (action !== "incident") s.values[brand + "." + action + "." + item] = value;
    detail = label + " · " + value;
  }
  s.history.unshift({ brand, at, detail: role + " · " + detail });
  s.history = s.history.slice(0, 150);
  s.failures = s.failures.slice(0, 100);
  return { state: s, detail };
}
