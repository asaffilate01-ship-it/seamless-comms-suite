import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
const input = z.object({
  tenantId: z.string().uuid(),
  domain: z.string().trim().min(3).max(240),
});
export const researchAudience = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: z.input<typeof input>) => input.parse(value))
  .handler(async ({ data, context }) => {
    const { assertGrowthAccess } = await import("./studio.runtime.server");
    await assertGrowthAccess(
      context,
      { tenantId: data.tenantId, productKey: "omniqora" },
      "review",
    );
    const { analyse } = await import("./audience.server");
    try {
      return await analyse(data.domain, data.tenantId);
    } catch {
      throw Error("Check the approved website origin and public metadata.");
    }
  });
