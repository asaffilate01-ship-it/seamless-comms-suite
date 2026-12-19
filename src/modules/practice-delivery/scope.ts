// Check references again at the server boundary even when the UI has filtered them.
type Command = {
  tenantId: string;
  productKey?: string;
  clientId?: string;
  templateId?: string | null;
  engagementId?: string | null;
  proposalId?: string | null;
  phaseId?: string;
  submissionId?: string;
  requestId?: string;
};

export async function assertPracticeScope(db: any, data: Command) {
  const tenant = await db.from("tenants").select("status").eq("id", data.tenantId).maybeSingle();
  if (tenant.error || tenant.data?.status !== "active")
    throw new Error("Active workspace required");
  let product = data.productKey;
  const refs = [
    ["practice_clients", data.clientId],
    ["practice_service_templates", data.templateId],
    ["practice_engagements", data.engagementId],
    ["practice_proposals", data.proposalId],
    ["practice_job_phases", data.phaseId],
    ["practice_submissions", data.submissionId],
    ["practice_document_requests", data.requestId],
  ] as const;
  for (const [table, id] of refs) {
    if (!id) continue;
    const linked = table === "practice_engagements" || table === "practice_proposals";
    const fields = linked ? "product_key,client_id,template_id" : "product_key";
    const result = await db
      .from(table)
      .select(fields)
      .eq("tenant_id", data.tenantId)
      .eq("id", id)
      .maybeSingle();
    const row = result.data;
    if (
      result.error ||
      !row?.product_key ||
      (product && row.product_key !== product) ||
      (linked && data.clientId && row.client_id !== data.clientId) ||
      (linked && data.templateId && row.template_id !== data.templateId)
    )
      throw new Error("Practice reference outside selected scope");
    product = row.product_key;
  }
  if (!product) throw new Error("Product required");
  const result = await db
    .from("tenant_products")
    .select("status")
    .eq("tenant_id", data.tenantId)
    .eq("product_key", product)
    .maybeSingle();
  if (result.error || result.data?.status !== "active") throw new Error("Active product required");
}
