import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { findWorkspace, provisionWorkspace, newWorkspace } from "./workspace-entry";

export const getMyWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => findWorkspace(context));

export const createPersonalWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => newWorkspace.parse(value))
  .handler(({ context, data }) => provisionWorkspace(context, data));

export const listInboxWorkspaces = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context: { supabase, userId } }) => {
    const { data, error } = await supabase
      .from("tenant_members")
      .select("tenant_id, role, tenants(name,slug)")
      .eq("user_id", userId)
      .order("tenant_id");
    if (error) throw new Error("Unable to load authorised inboxes");
    return (data ?? []).map((row) => ({
      id: row.tenant_id,
      role: row.role,
      userId,
      name: (row.tenants as { name: string } | null)?.name || row.tenant_id,
      slug: (row.tenants as { slug: string } | null)?.slug || row.tenant_id,
    }));
  });
