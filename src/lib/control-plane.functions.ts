import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const uuid = z.string().uuid();
const tenantInput = z.object({ tenantId: uuid });

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export type ControlPlaneCatalogue = {
  isPlatformAdmin: boolean;
  products: Array<{
    product_key: string;
    name: string;
    description?: string | null;
    category: string;
    deployment_mode: string;
    status: string;
    product_role?: string;
    parent_product_key?: string | null;
    implementation_status?: string;
  }>;
  services: Array<{
    service_key: string;
    name: string;
    description?: string | null;
    family: string;
    owner_product_key?: string | null;
    provisioning_mode: string;
    status: string;
    implementation_status?: string;
  }>;
  dependencies: Array<{ service_key: string; depends_on_service_key: string; required: boolean }>;
  blueprints: Array<{
    blueprint_key: string;
    name: string;
    description?: string | null;
    country_code?: string | null;
    category: string;
  }>;
  addonCatalogueAvailable?: boolean;
  ecosystemAddons: Array<{
    addon_key: string;
    host_product_key: string;
    addon_product_key?: string | null;
    addon_service_key?: string | null;
    name: string;
    category: string;
    description: string;
    integration_mode: string;
    data_boundary: string;
    capabilities: string[];
    default_enabled: boolean;
    status: string;
  }>;
};

export type PlatformTenantRow = {
  id: string;
  name: string;
  slug: string;
  status: string;
  countryCode: string;
  currency: string;
  timezone: string;
  organisationId: string;
  organisationName: string;
  products: number;
  services: number;
};

export type TenantControlPlane = {
  tenant: {
    id: string;
    name: string;
    slug: string;
    organisation_id: string;
    country_code: string;
    currency: string;
    timezone: string;
    status: string;
  };
  organisation: {
    id: string;
    name: string;
    slug: string;
    country_code: string;
    billing_currency: string;
  } | null;
  products: Array<{
    product_key: string;
    status: string;
    external_tenant_id?: string | null;
    base_url?: string | null;
    plan_key?: string | null;
    config?: JsonValue;
  }>;
  services: Array<{
    service_key: string;
    status: string;
    source: string;
    valid_until?: string | null;
    config?: JsonValue;
  }>;
  branding: JsonValue | null;
  brands: Array<{
    id: string;
    product_key?: string | null;
    name: string;
    slug: string;
    logo_url?: string | null;
    theme?: JsonValue;
    is_primary: boolean;
  }>;
  locations: Array<{
    id: string;
    brand_id?: string | null;
    name: string;
    code: string;
    timezone: string;
    address?: JsonValue;
    status: string;
  }>;
  domains: Array<{
    id: string;
    product_key?: string | null;
    domain: string;
    verification_status: string;
    ssl_status: string;
    is_primary: boolean;
    verification_method?: string;
    verification_record_name?: string;
    verification_record_value?: string;
    verification_attempts?: number;
    last_checked_at?: string | null;
    verified_at?: string | null;
    ssl_activated_at?: string | null;
    failure_reason?: string | null;
  }>;
  connections: Array<{
    id: string;
    product_key: string;
    external_tenant_id: string;
    base_url?: string | null;
    status: string;
    capabilities?: string[];
    credential_suffix?: string | null;
    credential_expires_at?: string | null;
  }>;
  provisioning: Array<{
    id: string;
    target_kind: string;
    target_key: string;
    action: string;
    status: string;
    attempts: number;
    last_error?: string | null;
    created_at: string;
  }>;
  addonCatalogueAvailable?: boolean;
  ecosystemAddons: Array<{
    addon_key: string;
    host_product_key: string;
    status: string;
    config?: JsonValue;
    external_connection_ref?: string | null;
    activated_at?: string | null;
    updated_at: string;
  }>;
};

export const getControlPlaneCatalogue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = context.supabase as any;
    const [core, addons] = await Promise.all([
      db.rpc("get_control_plane_catalogue"),
      db
        .from("ecosystem_addon_catalogue")
        .select("*")
        .neq("status", "retired")
        .order("host_product_key")
        .order("name"),
    ]);
    if (core.error) throw new Error(core.error.message);
    // Optional add-ons are installed independently from the core Factory.
    if (addons.error && !["42P01","PGRST205"].includes(addons.error.code))
      throw new Error("Add-on catalogue unavailable");
    return {
      ...(core.data as unknown as Omit<ControlPlaneCatalogue, "ecosystemAddons">),
      addonCatalogueAvailable: !addons.error,
      ecosystemAddons: addons.data ?? [],
    } as ControlPlaneCatalogue;
  });

export const listPlatformTenants = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("platform_list_tenants" as never);
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as PlatformTenantRow[];
  });

export const getTenantControlPlane = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { tenantId: string }) => tenantInput.parse(input))
  .handler(async ({ context, data }) => {
    const db = context.supabase as any;
    const [core, addons] = await Promise.all([
      db.rpc("get_tenant_control_plane", { _tenant: data.tenantId }),
      db
        .from("tenant_ecosystem_addons")
        .select("*")
        .eq("tenant_id", data.tenantId)
        .order("host_product_key")
        .order("addon_key"),
    ]);
    if (core.error) throw new Error(core.error.message);
    // Optional add-ons are installed independently from the core Factory.
    if (addons.error && !["42P01","PGRST205"].includes(addons.error.code))
      throw new Error("Add-on catalogue unavailable");
    return {
      ...(core.data as unknown as Omit<TenantControlPlane, "ecosystemAddons">),
      addonCatalogueAvailable: !addons.error,
      ecosystemAddons: addons.data ?? [],
    } as TenantControlPlane;
  });

const createTenantSchema = z.object({
  organisationId: uuid.nullish(),
  organisationName: z.string().trim().max(160).default(""),
  tenantName: z.string().trim().min(1).max(160),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{1,100}$/),
  countryCode: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .default("GB"),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .default("GBP"),
  timezone: z.string().min(1).max(80).default("Europe/London"),
  blueprintKey: z.string().min(1).max(100).nullish(),
});

export const createPlatformTenant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof createTenantSchema>) => createTenantSchema.parse(input))
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_create_tenant" as never,
      {
        _organisation_id: data.organisationId ?? null,
        _organisation_name: data.organisationName,
        _tenant_name: data.tenantName,
        _slug: data.slug,
        _country_code: data.countryCode,
        _currency: data.currency,
        _timezone: data.timezone,
        _blueprint_key: data.blueprintKey ?? null,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return { tenantId: response.data as unknown as string };
  });

const toggleProductSchema = z.object({
  tenantId: uuid,
  productKey: z.string().min(2).max(80),
  enabled: z.boolean(),
});
export const setTenantProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof toggleProductSchema>) => toggleProductSchema.parse(input))
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_set_tenant_product" as never,
      {
        _tenant: data.tenantId,
        _product: data.productKey,
        _enabled: data.enabled,
        _config: {},
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return { ok: true };
  });

const toggleServiceSchema = z.object({
  tenantId: uuid,
  serviceKey: z.string().min(2).max(100),
  enabled: z.boolean(),
});
export const setTenantService = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof toggleServiceSchema>) => toggleServiceSchema.parse(input))
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_set_tenant_service" as never,
      {
        _tenant: data.tenantId,
        _service: data.serviceKey,
        _enabled: data.enabled,
        _config: {},
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return { ok: true };
  });

const linkProductSchema = z.object({
  tenantId: uuid,
  productKey: z.string().min(2).max(80),
  externalTenantId: z.string().trim().min(1).max(200),
  baseUrl: z.string().trim().max(1000).optional(),
  capabilities: z.array(z.string().min(1).max(100)).default([]),
});

export const linkTenantProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof linkProductSchema>) => linkProductSchema.parse(input))
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_link_product" as never,
      {
        _tenant: data.tenantId,
        _product: data.productKey,
        _external_tenant_id: data.externalTenantId,
        _base_url: data.baseUrl || null,
        _capabilities: data.capabilities,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return { connectionId: response.data as unknown as string };
  });

const rotateCredentialSchema = z.object({
  connectionId: uuid,
  validDays: z.number().int().min(1).max(730).default(365),
});

export const rotateProductCredential = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof rotateCredentialSchema>) =>
    rotateCredentialSchema.parse(input),
  )
  .handler(async ({ context, data }) => {
    const random = crypto.getRandomValues(new Uint8Array(32));
    const token =
      "oqcp_" + Array.from(random, (byte) => byte.toString(16).padStart(2, "0")).join("");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    const credentialHash = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    const suffix = token.slice(-8);

    const response = await context.supabase.rpc(
      "platform_set_product_credential" as never,
      {
        _connection: data.connectionId,
        _credential_hash: credentialHash,
        _suffix: suffix,
        _valid_days: data.validDays,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);

    const stored = response.data as unknown as {
      connectionId: string;
      suffix: string;
      expiresAt: string;
    };
    return { ...stored, token };
  });


export type ProductLocationLink={
  id:string;
  connectionId:string;
  productKey:string;
  tenantLocationId:string;
  externalLocationId:string;
  status:string;
  lastVerifiedAt?:string|null;
  metadata?:JsonValue;
};

export const getProductLocationLinks=createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator((input:{tenantId:string})=>tenantInput.parse(input))
  .handler(async({context,data})=>{
    const response=await context.supabase.rpc(
      "get_product_location_links" as never,
      {_tenant:data.tenantId} as never,
    );
    if(response.error)throw new Error(response.error.message);
    return (response.data??[]) as unknown as ProductLocationLink[];
  });

const productLocationLinkSchema=z.object({
  connectionId:uuid,
  tenantLocationId:uuid,
  externalLocationId:z.string().trim().min(1).max(200),
});

export const upsertProductLocationLink=createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator((input:z.infer<typeof productLocationLinkSchema>)=>productLocationLinkSchema.parse(input))
  .handler(async({context,data})=>{
    const response=await context.supabase.rpc(
      "platform_upsert_product_location_link" as never,
      {
        _connection:data.connectionId,
        _tenant_location:data.tenantLocationId,
        _external_location:data.externalLocationId,
        _metadata:{source:"tenant-factory"},
      } as never,
    );
    if(response.error)throw new Error(response.error.message);
    return{linkId:response.data as unknown as string};
  });

const brandingSchema = z.object({
  tenantId: uuid,
  brandName: z.string().trim().max(160).optional(),
  logoUrl: z.string().trim().max(1000).optional(),
  darkLogoUrl: z.string().trim().max(1000).optional(),
  faviconUrl: z.string().trim().max(1000).optional(),
  primaryColour: z.string().trim().max(32).optional(),
  secondaryColour: z.string().trim().max(32).optional(),
  fontFamily: z.string().trim().max(120).optional(),
  supportEmail: z.string().trim().max(320).optional(),
  supportPhone: z.string().trim().max(64).optional(),
  termsUrl: z.string().trim().max(1000).optional(),
  privacyUrl: z.string().trim().max(1000).optional(),
  emailFromName: z.string().trim().max(160).optional(),
  emailFromAddress: z.string().trim().max(320).optional(),
  smsSender: z.string().trim().max(64).optional(),
  whatsappSender: z.string().trim().max(64).optional(),
});

export const saveTenantBranding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof brandingSchema>) => brandingSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { tenantId, ...branding } = data;
    const response = await context.supabase.rpc(
      "platform_set_branding" as never,
      {
        _tenant: tenantId,
        _branding: branding,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return { ok: true };
  });

const domainSchema = z.object({
  tenantId: uuid,
  productKey: z.string().min(2).max(80).nullish(),
  domain: z.string().trim().min(4).max(253),
  primary: z.boolean().default(true),
});

export const upsertTenantDomain = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof domainSchema>) => domainSchema.parse(input))
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_upsert_domain" as never,
      {
        _tenant: data.tenantId,
        _product: data.productKey ?? null,
        _domain: data.domain,
        _primary: data.primary,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return { domainId: response.data as unknown as string };
  });

const domainVerificationSchema = z.object({
  tenantId: uuid,
  domain: z.string().trim().min(4).max(253),
});

export const requestTenantDomainVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof domainVerificationSchema>) =>
    domainVerificationSchema.parse(input),
  )
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_request_domain_verification" as never,
      { _tenant: data.tenantId, _domain: data.domain } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return { jobId: response.data as unknown as string };
  });

export type DishbeeFamilyReadiness={
  tenant:{id:string;name:string;slug:string;countryCode:string;status:string};
  factoryReady:boolean;
  productionAccepted:boolean;
  productionAcceptanceNote:string;
  blockers:string[];
  warnings:string[];
  locations:{active:number;dishbeeMapped:number;haccoraMapped:number;dishbeePlusMapped:number};
  connections:{
    dishbee:null|{id:string;status:string;externalTenantId:string;baseUrl?:string|null;lastVerifiedAt?:string|null};
    haccora:null|{id:string;status:string;externalTenantId:string;baseUrl?:string|null;lastVerifiedAt?:string|null;runtimeBound:boolean};
    dishbeePlus:null|{id:string;status:string;externalTenantId:string;baseUrl?:string|null;lastVerifiedAt?:string|null};
  };
  products:Record<string,{status:string;externalTenantId?:string|null;baseUrl?:string|null;planKey?:string|null;config?:JsonValue}>;
  modules:Record<string,Record<string,string>>;
  provisioning:{
    pending:number;blocked:number;failed:number;
    recent:Array<{id:string;targetKind:string;targetKey:string;action:string;status:string;lastError?:string|null;createdAt:string}>;
  };
  externalProviders:Array<{providerKey:string;name:string;family:string;status:string;mode:string;countries:string[]}>;
};

export const getDishbeeFamilyReadiness=createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator((input:{tenantId:string})=>tenantInput.parse(input))
  .handler(async({context,data})=>{
    const response=await context.supabase.rpc(
      "platform_dishbee_family_readiness" as never,
      {_tenant:data.tenantId} as never,
    );
    if(response.error)throw new Error(response.error.message);
    return response.data as unknown as DishbeeFamilyReadiness;
  });

export type HaccoraReadiness = {
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  countryPack: string;
  productStatus: string;
  mode: string;
  connectionStatus: string;
  externalTenantId?: string | null;
  baseUrl?: string | null;
  lastVerifiedAt?: string | null;
  services: {
    requested: number;
    active: number;
    failed: number;
    requiredTotal: number;
    aiRequested: boolean;
    aiTotal: number;
  };
  jobs: { pending: number; blocked: number; failed: number };
  controlPlaneReady: boolean;
  operationalRuntime: {
    required: boolean;
    fresh: boolean;
    eventAt?: string|null;
    ready: boolean;
    enabled: boolean;
    configured: boolean;
    activeLocations: number;
    passedLocations: number;
    failedLocations: number;
    unprobedLocations: number;
    deadEvents: number;
    pendingEvents: number;
    lastVerifiedAt?: string|null;
  };
  ready: boolean;
  aiReady: boolean;
};

export const getHaccoraReadiness = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { tenantId: string }) => tenantInput.parse(input))
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_haccora_readiness" as never,
      {
        _tenant: data.tenantId,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return response.data as unknown as HaccoraReadiness;
  });

const haccoraEnableSchema = z.object({
  tenantId: uuid,
  enableAi: z.boolean().default(true),
});

export const enableHaccoraForDishbee = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof haccoraEnableSchema>) => haccoraEnableSchema.parse(input))
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_enable_haccora_for_dishbee" as never,
      {
        _tenant: data.tenantId,
        _enable_ai: data.enableAi,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return response.data as unknown as {
      tenantId: string;
      tenantSlug: string;
      countryPack: string;
      product: string;
      mode: string;
      aiEnabled: boolean;
      requestedServices: string[];
    };
  });

export const runHaccoraSmokeTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { tenantId: string }) => tenantInput.parse(input))
  .handler(async ({ context, data }) => {
    const permission = await context.supabase.rpc(
      "platform_haccora_readiness" as never,
      {
        _tenant: data.tenantId,
      } as never,
    );
    if (permission.error) throw new Error(permission.error.message);
    const [{ supabaseAdmin }, { runHaccoraReadOnlySmoke }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("@/modules/haccora/haccora-smoke.server"),
    ]);
    return runHaccoraReadOnlySmoke(supabaseAdmin as any, data.tenantId);
  });

export const runHaccoraPilotSmokeTest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const readiness = await context.supabase.rpc("platform_haccora_pilot_readiness" as never);
    if (readiness.error) throw new Error(readiness.error.message);
    const pilot = readiness.data as unknown as {
      tenants?: Array<{
        tenantId?: string;
        tenantSlug?: string;
        tenantName?: string;
        missing?: boolean;
      }>;
    };
    const targets = (pilot.tenants ?? []).filter(
      (
        tenant,
      ): tenant is {
        tenantId: string;
        tenantSlug?: string;
        tenantName?: string;
        missing?: boolean;
      } => !tenant.missing && typeof tenant.tenantId === "string",
    );
    const [{ supabaseAdmin }, { runHaccoraReadOnlySmoke }] = await Promise.all([
      import("@/integrations/supabase/client.server"),
      import("@/modules/haccora/haccora-smoke.server"),
    ]);
    const tenants = [];
    for (const target of targets) {
      const result = await runHaccoraReadOnlySmoke(supabaseAdmin as any, target.tenantId);
      tenants.push({
        ...result,
        tenantSlug: target.tenantSlug ?? target.tenantId,
        tenantName: target.tenantName ?? target.tenantSlug ?? target.tenantId,
      });
    }
    return {
      checkedAt: new Date().toISOString(),
      overall:
        tenants.length === 3 && tenants.every((tenant) => tenant.overall === "pass")
          ? ("pass" as const)
          : ("fail" as const),
      tenants,
    };
  });

export const retryHaccoraProvisioning = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { tenantId: string }) => tenantInput.parse(input))
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_retry_haccora_provisioning" as never,
      {
        _tenant: data.tenantId,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return { queued: Number(response.data ?? 0) };
  });

export const enableHaccoraDishbeePilot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const response = await context.supabase.rpc(
      "platform_enable_haccora_dishbee_pilot" as never,
      {
        _enable_ai: true,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return response.data as unknown as {
      pilot: string;
      aiEnabled: boolean;
      tenants: Array<{ tenantId: string; tenantSlug: string }>;
    };
  });

export const bootstrapDishbeePilot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const response = await context.supabase.rpc("platform_bootstrap_dishbee_pilot" as never);
    if (response.error) throw new Error(response.error.message);
    return response.data as unknown as {
      organisationId: string;
      organisationSlug: string;
      landlordProductKey: string;
      tenants: Array<{
        tenantId: string;
        tenantName: string;
        tenantSlug: string;
        blueprint: string;
      }>;
    };
  });

const brandSchema = z.object({
  tenantId: uuid,
  productKey: z.string().min(2).max(80).nullish(),
  name: z.string().trim().min(1).max(160),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{1,100}$/),
  primary: z.boolean().default(false),
  logoUrl: z.string().trim().max(1000).nullish(),
  theme: z.record(z.string(), z.unknown()).default({}),
});

export const upsertTenantBrand = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof brandSchema>) => brandSchema.parse(input))
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_upsert_tenant_brand" as never,
      {
        _tenant: data.tenantId,
        _product: data.productKey ?? null,
        _name: data.name,
        _slug: data.slug,
        _primary: data.primary,
        _logo_url: data.logoUrl ?? null,
        _theme: data.theme,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return { brandId: response.data as unknown as string };
  });

const locationSchema = z.object({
  tenantId: uuid,
  brandId: uuid.nullish(),
  name: z.string().trim().min(1).max(200),
  code: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{1,100}$/),
  timezone: z.string().trim().min(1).max(80).default("Europe/London"),
  address: z.record(z.string(), z.unknown()).default({}),
  status: z.enum(["active", "inactive", "opening", "closed"]).default("active"),
});

export const upsertTenantLocation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof locationSchema>) => locationSchema.parse(input))
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_upsert_tenant_location" as never,
      {
        _tenant: data.tenantId,
        _brand: data.brandId ?? null,
        _name: data.name,
        _code: data.code,
        _timezone: data.timezone,
        _address: data.address,
        _status: data.status,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return { locationId: response.data as unknown as string };
  });

export type FleetoraOperatorState = {
  featureAuthority: {
    authoritative: boolean;
    entitlements: string[];
  } | null;
  readiness: {
    ready: boolean;
    landlordBound: boolean;
    migrationMode: "disabled" | "shadow" | "read" | "write";
    shadowPassed: number;
    shadowFailed: number;
    requiredShadowPasses: number;
    blockingCriticalExceptions: number;
    readApprovalGranted: boolean;
    writeApprovalGranted: boolean;
    readCutoverEligible: boolean;
    writeCutoverEligible: boolean;
    blockers?: string[];
    warnings?: string[];
  };
  binding: {
    landlord_instance_id: string;
    tenant_id: string;
    variant_product_key: string;
    status: string;
    migration_mode: string;
    config: JsonValue;
  } | null;
  landlords: Array<{
    id: string;
    instanceKey: string;
    name: string;
    productKey: string;
    organisationId: string;
    regionKey: string;
    status: string;
    branding: JsonValue;
  }>;
  approvals: Array<{
    id: string;
    targetMode: "read" | "write";
    status: string;
    reason: string;
    requestedAt: string;
    reviewedAt?: string | null;
    reviewNote?: string | null;
  }>;
};

const fleetoraTenantSchema = z.object({
  tenantId: uuid,
  productKey: z.string().min(2).max(80).default("fleetpulse-uae"),
});

export const getFleetoraOperatorState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof fleetoraTenantSchema>) =>
    fleetoraTenantSchema.parse(input),
  )
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "get_fleetora_operator_state" as never,
      {
        _tenant: data.tenantId,
        _product: data.productKey,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return response.data as unknown as FleetoraOperatorState;
  });

const landlordSchema = z.object({
  instanceKey: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9-]{1,99}$/),
  organisationId: uuid,
  name: z.string().trim().min(2).max(160),
  regionKey: z.string().trim().min(2).max(80).default("ae"),
  branding: z.record(z.string(), z.unknown()).default({}),
});

export const createFleetoraLandlord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof landlordSchema>) => landlordSchema.parse(input))
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_create_landlord_instance" as never,
      {
        _instance_key: data.instanceKey,
        _product: "fleetora",
        _organisation: data.organisationId,
        _name: data.name,
        _region: data.regionKey,
        _branding: data.branding,
        _policy: { humanApprovalRequired: true, autonomousDispatch: false },
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return { landlordInstanceId: response.data as unknown as string };
  });

const bindFleetoraSchema = z.object({
  landlordInstanceId: uuid,
  tenantId: uuid,
  externalTenantId: z.string().trim().min(1).max(200),
  baseUrl: z.string().url().max(1000),
  brandName: z.string().trim().min(1).max(160),
  brandSlug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{1,100}$/),
  blueprintKey: z
    .enum(["fleetpulse-ae-starter", "fleetpulse-ae-growth"])
    .default("fleetpulse-ae-starter"),
});

export const bindFleetoraTenant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof bindFleetoraSchema>) => bindFleetoraSchema.parse(input))
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_bind_fleetora_tenant" as never,
      {
        _landlord_instance: data.landlordInstanceId,
        _tenant: data.tenantId,
        _variant: "fleetpulse-uae",
        _external_tenant_id: data.externalTenantId,
        _base_url: data.baseUrl,
        _brand_name: data.brandName,
        _brand_slug: data.brandSlug,
        _blueprint: data.blueprintKey,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return response.data as unknown as JsonValue;
  });

const cutoverRequestSchema = fleetoraTenantSchema.extend({
  targetMode: z.enum(["read", "write"]),
  reason: z.string().trim().min(10).max(2000),
});
export const requestFleetoraCutover = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof cutoverRequestSchema>) =>
    cutoverRequestSchema.parse(input),
  )
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_request_fleetora_cutover" as never,
      {
        _tenant: data.tenantId,
        _product: data.productKey,
        _target_mode: data.targetMode,
        _reason: data.reason,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return { approvalId: response.data as unknown as string };
  });

const cutoverReviewSchema = z.object({
  approvalId: uuid,
  decision: z.enum(["approved", "rejected"]),
  note: z.string().trim().min(3).max(2000),
});
export const reviewFleetoraCutover = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof cutoverReviewSchema>) => cutoverReviewSchema.parse(input))
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_review_fleetora_cutover" as never,
      {
        _approval: data.approvalId,
        _decision: data.decision,
        _note: data.note,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return { ok: true };
  });

const migrationModeSchema = fleetoraTenantSchema.extend({
  mode: z.enum(["disabled", "shadow", "read", "write"]),
});
export const setFleetoraMigrationMode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof migrationModeSchema>) => migrationModeSchema.parse(input))
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_set_fleetora_migration_mode" as never,
      {
        _tenant: data.tenantId,
        _product: data.productKey,
        _mode: data.mode,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return response.data as unknown as FleetoraOperatorState["readiness"];
  });

const fleetoraFeatureAuthoritySchema = fleetoraTenantSchema.extend({
  entitlements: z
    .array(
      z.enum([
        "advanced_scheduling",
        "advanced_reporting",
        "compliance_suite",
        "wps_payroll",
        "white_label",
        "custom_domain",
        "audit",
        "api_access",
        "multi_branch",
      ]),
    )
    .max(9),
  authoritative: z.boolean(),
});
export const setFleetoraFeatureAuthority = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof fleetoraFeatureAuthoritySchema>) =>
    fleetoraFeatureAuthoritySchema.parse(input),
  )
  .handler(async ({ context, data }) => {
    const response = await context.supabase.rpc(
      "platform_set_fleetora_feature_authority" as never,
      {
        _tenant: data.tenantId,
        _product: data.productKey,
        _entitlements: data.entitlements,
        _authoritative: data.authoritative,
      } as never,
    );
    if (response.error) throw new Error(response.error.message);
    return response.data as unknown as FleetoraOperatorState["featureAuthority"];
  });

const ecosystemAddonSchema = z.object({
  tenantId: uuid,
  hostProductKey: z.string().min(2).max(80),
  addonKey: z.string().min(3).max(120),
  enabled: z.boolean(),
});
export const setTenantEcosystemAddon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.infer<typeof ecosystemAddonSchema>) =>
    ecosystemAddonSchema.parse(input),
  )
  .handler(async ({ context, data }) => {
    const db = context.supabase as any;
    const { data: addon, error: addonError } = await db
      .from("ecosystem_addon_catalogue")
      .select("*")
      .eq("addon_key", data.addonKey)
      .eq("host_product_key", data.hostProductKey)
      .maybeSingle();
    if (addonError) throw new Error(addonError.message);
    if (!addon) throw new Error("Ecosystem add-on not found");

    if (data.enabled) {
      const { error } = await db.from("tenant_ecosystem_addons").upsert(
        {
          tenant_id: data.tenantId,
          host_product_key: data.hostProductKey,
          addon_key: data.addonKey,
          status: "requested",
          config: {},
          updated_at: new Date().toISOString(),
        },
        { onConflict: "tenant_id,host_product_key,addon_key" },
      );
      if (error) throw new Error(error.message);
      if (addon.addon_product_key) {
        const r = await db.rpc(
          "platform_set_tenant_product" as never,
          {
            _tenant: data.tenantId,
            _product: addon.addon_product_key,
            _enabled: true,
            _config: { ecosystemAddon: data.addonKey },
          } as never,
        );
        if (r.error) throw new Error(r.error.message);
      } else if (addon.addon_service_key) {
        const r = await db.rpc(
          "platform_set_tenant_service" as never,
          {
            _tenant: data.tenantId,
            _service: addon.addon_service_key,
            _enabled: true,
            _config: { ecosystemAddon: data.addonKey },
          } as never,
        );
        if (r.error) throw new Error(r.error.message);
      }
    } else {
      const { error } = await db
        .from("tenant_ecosystem_addons")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("tenant_id", data.tenantId)
        .eq("host_product_key", data.hostProductKey)
        .eq("addon_key", data.addonKey);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });
