import type { ServiceDB } from "./database";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { products } from "./policy";

export const serviceActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: { tenantId: string }) => z.object({ tenantId: z.uuid() }).strict().parse(v))
  .handler(async ({ context, data }) => {
    const { data: member, error } = await context.supabase
      .from("tenant_members")
      .select("role")
      .eq("tenant_id", data.tenantId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error || !member || !["owner", "admin"].includes(member.role))
      throw Error("Administrator required");
    if (process.env.OQ_WA_SERVICES_ENABLED !== "true") return { enabled: false, events: [] };
    if (context.claims.aal !== "aal2") throw Error("Verify your authenticator first");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error: failed } = await (supabaseAdmin as unknown as ServiceDB)
      .from("connect_service_journal")
      .select("product,session_id,revision,recorded_at,snapshot")
      .eq("tenant_id", data.tenantId)
      .order("recorded_at", { ascending: false })
      .limit(100);
    if (failed) throw Error("Service history is unavailable");
    const events = z
      .array(
        z.object({
          product: z.enum(products),
          session_id: z.uuid(),
          revision: z.number(),
          recorded_at: z.string(),
          snapshot: z.object({ stage: z.string().regex(/^[a-z_]+$/) }),
        }),
      )
      .parse(rows);
    return {
      enabled: true,
      events: events.map((r) => ({
        product: r.product,
        ref: r.session_id.slice(0, 8),
        revision: r.revision,
        at: r.recorded_at,
        stage: r.snapshot.stage,
      })),
    };
  });
