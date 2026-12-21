import Stripe from "stripe";
import { pathToFileURL } from "node:url";

// The platform supplies a verified mapping. Never infer a tenant or quota from Stripe metadata.
export function evaluate(row, sub, live, now = Date.now()) {
  const item = sub.items?.data?.[0];
  if (
    sub.id !== row.subscription_ref ||
    sub.customer !== row.customer_ref ||
    sub.livemode !== live
  )
    throw Error("Subscription mapping mismatch");
  const end = Math.min(
    (item?.current_period_end || 0) * 1000,
    (sub.cancel_at ?? Infinity) * 1000,
    now + 3600000,
  );
  const enabled = Boolean(
    ["trialing", "active"].includes(sub.status) &&
    !sub.pause_collection &&
    sub.items.data.length === 1 &&
    !sub.items.has_more &&
    item?.price?.id === row.price_ref &&
    item?.quantity === 1 &&
    end > now,
  );
  return {
    enabled,
    valid_until: new Date(enabled ? end : now).toISOString(),
    synced_at: new Date(now).toISOString(),
  };
}
export async function reconcile(env, write = false) {
  const {
    SCREENS_STRIPE_KEY: key,
    SCREENS_DB_URL: url,
    SCREENS_DB_KEY: service,
    SCREENS_MODE: mode,
  } = env;
  if (
    !["sandbox", "live"].includes(mode) ||
    !key?.startsWith(mode === "live" ? "rk_live_" : "rk_test_") ||
    !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url || "") ||
    !service
  )
    throw Error("Configuration unavailable");
  const stripe = new Stripe(key, { maxNetworkRetries: 1, timeout: 10000 });
  async function db(params, body) {
    const response = await fetch(
      url + "/rest/v1/oq_screen_plans?" + new URLSearchParams(params),
      {
        method: body ? "PATCH" : "GET",
        redirect: "error",
        headers: {
          apikey: service,
          ...(service.startsWith("sb_secret_")
            ? {}
            : { Authorization: "Bearer " + service }),
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok) throw Error("Plan service unavailable");
    return response.json();
  }
  let cursor = null,
    checked = 0,
    failed = 0,
    active = 0;
  while (true) {
    const rows = await db({
      select: "tenant_id,subscription_ref,customer_ref,price_ref,synced_at",
      order: "tenant_id.asc",
      limit: "100",
      subscription_ref: "not.is.null",
      ...(cursor ? { tenant_id: "gt." + cursor } : {}),
    });
    if (!rows.length) break;
    for (const row of rows) {
      cursor = row.tenant_id;
      try {
        const sub = await stripe.subscriptions.retrieve(row.subscription_ref);
        const patch = evaluate(row, sub, mode === "live");
        if (write) {
          const result = await db(
            {
              tenant_id: "eq." + row.tenant_id,
              subscription_ref: "eq." + row.subscription_ref,
              customer_ref: "eq." + row.customer_ref,
              price_ref: "eq." + row.price_ref,
              synced_at: row.synced_at ? "eq." + row.synced_at : "is.null",
              select: "tenant_id",
            },
            patch,
          );
          if (result.length !== 1) throw Error("Mapping changed");
        }
        checked++;
        if (patch.enabled) active++;
      } catch {
        failed++;
      }
    }
  }
  return { write, checked, active, failed };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const stats = await reconcile(process.env, process.argv[2] === "--apply");
    console.log(stats);
    if (stats.failed) process.exitCode = 1;
  } catch {
    console.error(
      "Reconciliation unavailable. Check isolated service configuration.",
    );
    process.exitCode = 1;
  }
}
