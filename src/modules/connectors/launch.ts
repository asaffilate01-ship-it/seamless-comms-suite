import { requireAdminRole, requireTenantMembership } from "../platform/access.ts";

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
  ["Signed finance receipts", "treasury_signed_source_receipts", "/app/treasury-analyst"],
  ["AI team", "ai_employees", "/app/ai-employees"],
  ["Analytics runs", "bi_powerbi_runs", "/app/analytics"],
] as const;

// Never read payloads, credentials or personal records. RLS remains authoritative.
export async function launchInventory(context: { supabase: any; userId: string }, tenant: string) {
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
