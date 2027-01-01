import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireTenantMembership, requireAdminRole } from "@/modules/platform/access";

const input = z.object({ tenantId: z.string().uuid() }).strict();
const count = z.number().int().nonnegative();
const snapshot = z
  .object({
    snapshot: z.string(),
    pendingReviews: count,
    rejected24h: count,
    pendingDevices: count,
    overdue: count,
    working: count,
    unclosed: count,
  })
  .strict();
export const getVardelyxSnapshot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: z.input<typeof input>) => input.parse(value))
  .handler(async ({ context, data }) => {
    const access = await requireTenantMembership(context, data.tenantId);
    requireAdminRole(access.role);
    const result = await (context.supabase as any).rpc("vx_control_snapshot", { t: data.tenantId });
    if (result.error)
      throw new Error("Vardelyx records unavailable. Check tenant entitlement and schema.");
    return snapshot.parse(result.data);
  });
