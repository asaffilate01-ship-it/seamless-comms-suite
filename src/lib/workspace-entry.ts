import { z } from "zod";

export const newWorkspace = z
  .object({
    name: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .refine((s) => !/[\r\n\t]/.test(s)),
    confirmSeparateWorkspace: z.literal(true),
  })
  .strict();

export async function findWorkspace(context: { supabase: any; userId: string }) {
  const { data, error } = await context.supabase
    .from("tenant_members")
    .select("tenant_id, role, tenants(id, name, slug)")
    .eq("user_id", context.userId)
    .order("created_at")
    .order("tenant_id")
    .limit(1)
    .maybeSingle();
  if (error) throw Error("Unable to verify workspace membership");
  if (!data) return null;
  if (!data.tenant_id || !data.role || data.tenants?.id !== data.tenant_id)
    throw Error("Unable to verify the linked workspace");
  return {
    tenantId: data.tenant_id as string,
    role: data.role as string,
    tenant: data.tenants as { id: string; name: string; slug: string },
  };
}

export async function provisionWorkspace(
  context: { supabase: any; userId: string },
  input: unknown,
) {
  const { name } = newWorkspace.parse(input);
  const existing = await findWorkspace(context);
  if (existing) return existing;
  // The database serializes creation per user and rechecks membership under its lock.
  const { data, error } = await context.supabase.rpc("create_my_tenant", {
    _name: name,
    _slug: "workspace-" + crypto.randomUUID(),
  });
  if (error || !data?.id) throw Error("Workspace creation could not be confirmed");
  const membership = await findWorkspace(context);
  if (membership?.tenantId !== data.id) throw Error("Workspace membership could not be confirmed");
  return membership;
}
