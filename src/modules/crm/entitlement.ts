/** Service credentials never override a suspended product or a future entitlement. */
export async function requireCrmSource(db: any, tenantId: string, productKey: string, now = Date.now()) {
  const [tenant, product, service] = await Promise.all([
    db.from("tenants").select("status").eq("id", tenantId).maybeSingle(),
    db.from("tenant_products").select("status").eq("tenant_id", tenantId)
      .eq("product_key", productKey).maybeSingle(),
    db.from("tenant_services").select("status,valid_from,valid_until").eq("tenant_id", tenantId)
      .eq("service_key", "omniqora.crm").maybeSingle(),
  ]);
  const grant = service.data;
  if (tenant.error || product.error || service.error || tenant.data?.status !== "active" ||
      product.data?.status !== "active" || !grant || !["active", "trial"].includes(grant.status) ||
      !(Date.parse(grant.valid_from) <= now) ||
      !(grant.valid_until === null || Date.parse(grant.valid_until) > now)) {
    throw new Error("Active CRM source and entitlement required");
  }
}
