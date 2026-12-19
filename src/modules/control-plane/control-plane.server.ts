import { createClient } from "@supabase/supabase-js";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { snapshotAssignmentCurrent, snapshotDomains, snapshotServiceKeys, snapshotCredentialCurrent, snapshotEntitlementEnabled, confirmSnapshotConnection } from "./snapshot-authority";

const requestSchema = z
  .object({
    productKey: z.string().min(2).max(80).optional(),
    externalTenantId: z.string().min(1).max(200).optional(),
  })
  .strict();

function safeEqual(a: string, b: string) {
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}
function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function serveTenantSnapshot(request: Request) {
  try {
    const auth = request.headers.get("authorization") ?? "";
    if (!auth.startsWith("Bearer ") || auth.length > 256)
      return json({ error: "Invalid control-plane credential" }, 401);
    const token = auth.slice(7);
    if (!token.startsWith("oqcp_") || token.length < 40)
      return json({ error: "Invalid control-plane credential" }, 401);

    const body =
      request.headers.get("content-type")?.split(";")[0] === "application/json"
        ? requestSchema.parse(await request.json())
        : {};

    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return json({ error: "Control plane is not configured" }, 503);

    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const digest = createHash("sha256").update(token).digest("hex");

    const { data: connection, error: connectionError } = await client
      .from("product_connections")
      .select(
        "id, tenant_id, product_key, external_tenant_id, base_url, status, capabilities, credential_hash, credential_expires_at",
      )
      .eq("credential_hash", digest)
      .maybeSingle();

    if (
      connectionError ||
      !connection?.credential_hash ||
      !safeEqual(connection.credential_hash, digest)
    ) {
      return json({ error: "Invalid control-plane credential" }, 401);
    }
    if (!["configured", "connected", "degraded"].includes(connection.status))
      return json({ error: "Connection is inactive" }, 403);
    if (!snapshotCredentialCurrent(connection.credential_expires_at))
      return json({ error: "Control-plane credential expired" }, 401);
    if (body.productKey && body.productKey !== connection.product_key)
      return json({ error: "Product binding mismatch" }, 403);
    if (body.externalTenantId && body.externalTenantId !== connection.external_tenant_id)
      return json({ error: "Tenant binding mismatch" }, 403);

    const [
      tenantResult,
      productResult,
      servicesResult,
      brandingResult,
      domainsResult,
      brandsResult,
      locationsResult,
      roots, dependencies,
      migrationResult,
    ] = await Promise.all([
      client
        .from("tenants")
        .select("id,name,slug,status,country_code,currency,timezone,organisation_id")
        .eq("id", connection.tenant_id)
        .maybeSingle(),
      client
        .from("tenant_products")
        .select("product_key,external_tenant_id,status,plan_key,config,activated_at")
        .eq("tenant_id", connection.tenant_id)
        .eq("product_key", connection.product_key)
        .maybeSingle(),
      client
        .from("tenant_services")
        .select("service_key,status,valid_from,valid_until,config,updated_at")
        .eq("tenant_id", connection.tenant_id),
      client
        .from("tenant_branding")
        .select("*")
        .eq("tenant_id", connection.tenant_id)
        .maybeSingle(),
      client
        .from("tenant_domains")
        .select(
          "product_key,domain,verification_status,ssl_status,is_primary,verification_method,verification_record_name,verification_record_value,verification_attempts,last_checked_at,verified_at,ssl_activated_at,failure_reason",
        )
        .eq("tenant_id", connection.tenant_id),
      client
        .from("tenant_brands")
        .select("id,product_key,name,slug,logo_url,theme,is_primary,updated_at")
        .eq("tenant_id", connection.tenant_id),
      client
        .from("tenant_locations")
        .select("id,brand_id,name,code,timezone,address,status,metadata,updated_at")
        .eq("tenant_id", connection.tenant_id),
      client.from("product_services").select("service_key").eq("product_key",connection.product_key),
      client.from("service_dependencies").select("service_key,depends_on_service_key,required").eq("required",true),
      connection.product_key === "fleetpulse-uae"
        ? client.rpc("get_fleetora_migration_readiness", {
            _tenant: connection.tenant_id,
            _product: connection.product_key,
          })
        : Promise.resolve({ data: null, error: null }),
    ]);

    if (tenantResult.error || !tenantResult.data)
      return json({ error: "Tenant is unavailable" }, 404);
    if (productResult.error || !productResult.data)
      return json({ error: "Product is unavailable" }, 404);
    if (productResult.data.external_tenant_id !== connection.external_tenant_id)
      return json({ error: "Assignment binding changed" }, 403);
    // A provisioning handshake proves possession without releasing workspace data.
    if (tenantResult.data.status === "active" && productResult.data.status === "provisioning") {
      if (!body.productKey || !body.externalTenantId)
        return json({ error: "Explicit product and workspace required" }, 422);
      if (!(await confirmSnapshotConnection(client, connection, digest)))
        return json({ error: "Connection changed during verification" }, 409);
      return json({ verified: true, activationPending: true }, 202);
    }
    if (!snapshotAssignmentCurrent(tenantResult.data.status, productResult.data.status))
      return json({ error: "Inactive workspace or assignment" }, 403);
    if (roots.error || dependencies.error || !roots.data || !dependencies.data)
      return json({ error: "Service scope unavailable" }, 503);
    const allowed = snapshotServiceKeys(roots.data, dependencies.data);
    if (servicesResult.error) return json({ error: "Entitlements are unavailable" }, 503);
    if (brandingResult.error || domainsResult.error)
      return json({ error: "Brand configuration is unavailable" }, 503);
    if (brandsResult.error || locationsResult.error)
      return json({ error: "Operating hierarchy is unavailable" }, 503);
    if (migrationResult.error) return json({ error: "Migration readiness is unavailable" }, 503);

    // Recheck the exact current connection in the write; never resurrect a
    // credential revoked or rebound while the tenant data was being read.
    if (!(await confirmSnapshotConnection(client, connection, digest)))
      return json({ error: "Connection changed during snapshot verification" }, 409);
    const snapshotTime = Date.now();
    if (!snapshotCredentialCurrent(connection.credential_expires_at, snapshotTime))
      return json({ error: "Control-plane credential expired" }, 401);

    const services = (servicesResult.data ?? []).filter(row => allowed.has(row.service_key));
    const entitlementMap = Object.fromEntries(
      services.map((service) => [
        service.service_key,
        {
          status: service.status,
          enabled: snapshotEntitlementEnabled(service, snapshotTime),
          validFrom: service.valid_from,
          validUntil: service.valid_until,
          config: service.config ?? {},
        },
      ]),
    );
    const brands = (brandsResult.data ?? []).filter(
      (brand) => !brand.product_key || brand.product_key === connection.product_key,
    );
    const brandIds = new Set(brands.map((brand) => brand.id));
    const locations = (locationsResult.data ?? []).filter(
      (location) => !location.brand_id || brandIds.has(location.brand_id),
    );

    return json({
      schemaVersion: 4,
      generatedAt: new Date(snapshotTime).toISOString(),
      internalTenantId: connection.tenant_id,
      externalTenantId: connection.external_tenant_id,
      productKey: connection.product_key,
      capabilities: connection.capabilities ?? [],
      tenant: tenantResult.data,
      product: productResult.data,
      entitlements: entitlementMap,
      branding: brandingResult.data ?? null,
      domains: snapshotDomains(domainsResult.data ?? [],connection.product_key),
      brands,
      locations,
      migration: migrationResult.data ?? null,
    });
  } catch (error) {
    if (error instanceof z.ZodError) return json({ error: "Invalid snapshot request" }, 422);
    return json({ error: "Control-plane snapshot unavailable" }, 503);
  }
}
