import { pathToFileURL } from "node:url";
import { directoryRequest } from "./directory-live.server.mjs";

// Run once per scheduler invocation. The database owns the exclusive claim.
export async function sweep(env = process.env, send = fetch, dispatch = false) {
  const configs = JSON.parse(env.GROWTH_DIRECTORY_CONFIG || "[]");
  const origins = JSON.parse(env.GROWTH_DIRECTORY_ORIGINS || "[]");
  if (!Array.isArray(configs) || !Array.isArray(origins))
    throw Error("Invalid configuration");
  const totals = {
    configured: 0,
    blocked: 0,
    dispatched: 0,
    idle: 0,
    review: 0,
  };
  const seen = new Set(),
    queue = [];
  for (const c of configs) {
    if (!c.tenant || !c.brand || seen.has(c.tenant))
      throw Error("Ambiguous workspace");
    seen.add(c.tenant);
    for (const p of c.partners || []) {
      if (p.enabled !== true) continue;
      totals.configured++;
      if (
        !/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(p.host) ||
        !origins.includes(p.origin) ||
        c.partners.filter((x) => x.host === p.host).length !== 1 ||
        !(
          env.GROWTH_WORKER_KEY?.length >= 32 &&
          env.SUPABASE_SERVICE_ROLE_KEY &&
          env.SUPABASE_URL
        ) ||
        !(
          p.apiToken?.length >= 24 &&
          p.eventKey?.length >= 32 &&
          p.apiToken !== p.eventKey
        )
      ) {
        totals.blocked++;
        continue;
      }
      queue.push(
        new URLSearchParams({
          directory: "tick",
          tenant: c.tenant,
          host: p.host,
        }),
      );
    }
  }
  if (!dispatch) return totals;
  for (const query of queue) {
    const req = new Request(
      "https://worker.invalid/api/platform/growth?" + query,
      {
        method: "POST",
        body: "{}",
        headers: { "x-growth-worker": env.GROWTH_WORKER_KEY },
      },
    );
    const res = await directoryRequest(req, env, send);
    const status = (await res.json()).result;
    if (!res.ok || status === "disabled") totals.blocked++;
    else if (status === "idle") totals.idle++;
    else if (["verification", "submitted", "review"].includes(status))
      totals.dispatched++;
    else totals.review++;
  }
  return totals;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const dispatch =
      process.argv.length === 3 && process.argv[2] === "--dispatch";
    const summary = await sweep(process.env, fetch, dispatch);
    console.log(JSON.stringify({ dispatch, ...summary }));
    if (summary.review || summary.blocked || !summary.configured)
      process.exitCode = 2;
  } catch {
    console.error("Directory configuration unavailable");
    process.exitCode = 1;
  }
}
