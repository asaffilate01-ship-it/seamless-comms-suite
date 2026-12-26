import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { brands, empty, expectedPhases, type State } from "./whatsapp";
import { update } from "./update";
import type { SupabaseClient } from "@supabase/supabase-js";
type Row = { tenant_id: string; state: State; revision: number; changed_by: string };
type PilotDB = SupabaseClient<{
  public: {
    Tables: { whatsapp_pilot_state: { Row: Row; Insert: Row; Update: Row; Relationships: [] } };
    Views: Record<never, never>;
    Functions: Record<never, never>;
  };
}>;
const field = z.string().max(125);
export const pilot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({
        tenantId: z.uuid(),
        revision: z.number().int().nonnegative(),
        change: z
          .object({ action: field, brand: field, item: field, value: field })
          .strict()
          .optional(),
      })
      .strict()
      .parse(v),
  )
  .handler(async ({ context, data }) => {
    const { tenantId, change } = data;
    const { data: member, error } = await context.supabase
      .from("tenant_members")
      .select("role")
      .eq("tenant_id", tenantId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error || !member || !["owner", "admin"].includes(member.role))
      throw Error("Administrator required");
    const base = {
      name: "Admin",
      workspace: "Omniqora",
      wid: tenantId,
      role: member.role,
      paused: false,
      detail: "",
    };
    if (process.env.OQ_WA_PILOT_STORAGE !== "true") {
      if (change) throw Error("Storage paused");
      return { ...base, temporary: true, revision: 0, state: empty() };
    }
    if (context.claims.aal !== "aal2")
      throw Error("Verify your authenticator before opening shared records.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const table = (supabaseAdmin as unknown as PilotDB).from("whatsapp_pilot_state");
    const { data: row, error: err } = await table
      .select("revision,state")
      .eq("tenant_id", tenantId)
      .maybeSingle();
    if (err) throw Error("Workspace storage unavailable");
    const state = row?.state ?? empty(),
      revision = row?.revision ?? 0;
    if (!change) return { ...base, temporary: false, state, revision };
    if (revision !== data.revision) throw Error("Refresh before editing this workspace.");
    // A failed browser probe cannot be overridden. Recheck any reported pass in isolation.
    if ((change.action === "test" || change.action === "probe") && change.item === "all") {
      const selected = brands.filter((b) => change.brand === "all" || change.brand === b.id);
      if (!/^run:[01]+$/.test(change.value) || change.value.length !== selected.length + 4)
        throw Error("Incomplete connection checks.");
      const { rehearse } = await import("../rehearsal.server");
      const flags = await Promise.all(
        selected.map(async (b, index) => {
          if (change.value[4 + index] !== "1") return "0";
          try {
            const r = await rehearse(b.id as Parameters<typeof rehearse>[0]);
            return r.live === false &&
              JSON.stringify(r.phases) === JSON.stringify(expectedPhases(b.id))
              ? "1"
              : "0";
          } catch {
            return "0";
          }
        }),
      );
      change.value = "run:" + flags.join("");
    }
    const result = update(state, member.role, change);
    const record = {
      tenant_id: tenantId,
      state: result.state,
      revision: revision + 1,
      changed_by: context.userId,
    };
    const { data: saved, error: failure } = await (
      row
        ? table.update(record).eq("tenant_id", tenantId).eq("revision", revision)
        : table.insert(record)
    )
      .select("revision")
      .single();
    if (failure || !saved) throw Error("Could not save. Refresh before retrying.");
    return { ...base, temporary: false, ...result, revision: saved.revision };
  });
