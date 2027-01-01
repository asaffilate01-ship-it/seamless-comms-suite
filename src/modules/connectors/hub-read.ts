import { requireTenantMembership } from "../platform/access.ts";

// A failed source must never look like an empty queue. Keep reads independent,
// return only displayed fields and preserve the caller's RLS context.
async function rows(
  query: PromiseLike<{ data: any; error: any }>,
): Promise<any[] | null> {
  try {
    const { data, error } = await query;
    return !error && Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}
export async function readHub(
  context: { supabase: any; userId: string },
  scope: { tenantId: string; productKey: string },
) {
  const { tenantId, productKey } = scope;
  const { role } = await requireTenantMembership(context, tenantId);
  const admin = ["owner", "admin", "platform_admin"].includes(role);
  const db = context.supabase;
  const scoped = (table: string, fields: string) =>
    db
      .from(table)
      .select(fields)
      .eq("tenant_id", tenantId)
      .eq("product_key", productKey);
  const [
    requirements,
    bindings,
    health,
    webhooks,
    communicationIdentities,
    settings,
    receptionRequests,
    sync,
  ] = await Promise.all([
    rows(
      db
        .from("product_provider_requirements")
        .select("provider_key,required")
        .eq("product_key", productKey)
        .order("provider_key"),
    ),
    rows(
      scoped(
        "provider_bindings",
        "id,tenant_id,product_key,provider_key,environment,status,last_verified_at",
      ).order("provider_key"),
    ),
    rows(
      scoped(
        "connector_health_checks",
        "id,provider_key,binding_id,status,latency_ms,checked_at",
      )
        .order("checked_at", { ascending: false })
        .limit(100),
    ),
    rows(
      scoped("connector_webhook_inbox", "status")
        .order("received_at", { ascending: false })
        .limit(100),
    ),
    admin
      ? rows(
          db
            .from("communication_identities")
            .select("id,channel,address,status")
            .eq("tenant_id", tenantId)
            .or(`product_key.eq.${productKey},product_key.is.null`)
            .order("channel"),
        )
      : null,
    admin ? rows(scoped("reception_settings", "enabled").limit(1)) : null,
    admin
      ? rows(
          scoped("reception_requests", "intent,status,channel,summary,id")
            .order("created_at", { ascending: false })
            .limit(12),
        )
      : null,
    rows(
      scoped(
        "connector_sync_state",
        "provider_key,status,last_completed_at",
      ).order("provider_key"),
    ),
  ]);
  return {
    requirements,
    bindings,
    health,
    webhookCount: webhooks?.length ?? null,
    communicationIdentities,
    settings,
    receptionRequests,
    sync,
    admin,
  };
}
