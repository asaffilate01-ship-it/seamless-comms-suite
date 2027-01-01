import {
  requireTenantMembership,
  requireAdminRole,
} from "../platform/access.ts";
import { desks } from "./desks.ts";
export async function reviewServices(
  context: { supabase: any; userId: string },
  tenantId: string,
) {
  const { role } = await requireTenantMembership(context, tenantId);
  requireAdminRole(role);
  const results: Record<string, boolean | null> = {};
  for (let start = 0; start < desks.length; start += 3) {
    await Promise.all(
      desks.slice(start, start + 3).map(async ([, key]) => {
        try {
          const { data, error } = await context.supabase.rpc(
            "has_tenant_entitlement",
            { _tenant: tenantId, _service: "omniqora." + key },
          );
          results[key] = !error && typeof data === "boolean" ? data : null;
        } catch {
          results[key] = null;
        }
      }),
    );
  }
  return results;
}
