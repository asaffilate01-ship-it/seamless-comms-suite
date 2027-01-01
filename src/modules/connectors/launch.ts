import {
  requireAdminRole,
  requireTenantMembership,
} from "../platform/access.ts";

const checks = [
  ["Factory products", "tenant_products", "/app/tenant-factory"],
  ["Service assignments", "tenant_services", "/app/tenant-factory"],
  ["Provider bindings", "provider_bindings", "/app/connector-hub"],
  ["Messaging staff assignments", "connect_staff_access", "/app/whatsapp"],
  ["Order channels", "order_intake_channels", "/app/order-intake"],
  ["WhatsApp channels", "whatsapp_channel_status", "/app/whatsapp"],
  ["Growth brands", "growth_studio_brands", "/app/growth"],
  ["Creative brand kits", "creative_brand_kits", "/app/creative-studio"],
  ["Growth campaigns", "growth_studio_campaigns", "/app/growth"],
  ["Campaign evidence", "growth_studio_campaign_evidence", "/app/growth"],
  ["Practice engagements", "practice_engagements", "/app/practice"],
  ["Practice audit entries", "practice_work_audit", "/app/practice"],
  [
    "Signed finance receipts",
    "treasury_signed_source_receipts",
    "/app/treasury-analyst",
  ],
  ["AI team", "ai_employees", "/app/ai-employees"],
  ["Analytics runs", "bi_powerbi_runs", "/app/analytics"],
] as const;

// Never read payloads, credentials or personal records. RLS remains authoritative.
export async function launchInventory(
  context: { supabase: any; userId: string },
  tenant: string,
) {
  const { role } = await requireTenantMembership(context, tenant);
  requireAdminRole(role);
  return Promise.all(
    checks.map(async ([label, table, path]) => {
      try {
        const { count, error } = await context.supabase
          .from(table)
          .select("tenant_id", { count: "exact", head: true })
          .eq("tenant_id", tenant);
        if (error || !Number.isSafeInteger(count) || count < 0) throw Error();
        return { label, path, count: count as number };
      } catch {
        return { label, path, count: null };
      }
    }),
  );
}

// These are independent signals. An active plan does not imply service access.
const signals = [
  [
    "connections",
    "provider_bindings",
    ["failed", "degraded"],
    "/app/connector-hub",
    true,
  ],
  [
    "sync",
    "connector_sync_state",
    ["failed", "degraded"],
    "/app/connector-hub",
    true,
  ],
  [
    "payments",
    "billing_subscriptions",
    ["past_due"],
    "/app/platform-depth",
    true,
  ],
  ["provisioning", "tenant_services", ["failed"], "/app/tenant-factory", true],
  ["production", "provider_bindings", ["active"], "/app/connector-hub", false],
  ["plans", "billing_subscriptions", ["active"], "/app/platform-depth", false],
  ["services", "tenant_services", ["active"], "/app/tenant-factory", false],
] as const;

export async function commercialSignals(
  context: { supabase: any; userId: string },
  tenant: string,
) {
  const { role } = await requireTenantMembership(context, tenant);
  requireAdminRole(role);
  async function read([
    id,
    table,
    statuses,
    path,
    flag,
  ]: (typeof signals)[number]) {
    let count: number | null = null;
    try {
      let query = context.supabase
        .from(table)
        .select("tenant_id", { count: "exact", head: true })
        .eq("tenant_id", tenant)
        .in("status", [...statuses]);
      if (table === "provider_bindings")
        query = query.eq("environment", "production");
      const result = await query;
      if (
        !result.error &&
        Number.isSafeInteger(result.count) &&
        result.count >= 0
      )
        count = result.count;
    } catch {
      // Never return database messages or treat unavailable evidence as zero.
    }
    const state =
      count === null
        ? "unavailable"
        : flag
          ? count
            ? "review"
            : "clear"
          : count
            ? "visible"
            : "missing";
    return { id, path, count, state } as const;
  }
  const rows: Awaited<ReturnType<typeof read>>[] = [];
  for (let i = 0; i < signals.length; i += 3)
    rows.push(...(await Promise.all(signals.slice(i, i + 3).map(read))));
  const priority = {
    review: 0,
    unavailable: 1,
    missing: 2,
    visible: 3,
    clear: 4,
  };
  return {
    checkedAt: new Date().toISOString(),
    rows: rows.sort((a, b) => priority[a.state] - priority[b.state]),
  };
}
