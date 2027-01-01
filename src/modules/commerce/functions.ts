import {
  requireService,
  requireWriteRole,
  requireAdminRole,
} from "@/modules/platform/access";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
async function assertCommerce(
  context: { supabase: any; userId: string },
  data: { tenantId: string; productKey: string },
  action: string,
) {
  const access = await requireService(
    context,
    data.tenantId,
    "omniqora.marketplace",
  );
  if (action === "order") requireWriteRole(access.role);
  else if (action !== "read") requireAdminRole(access.role);
  const product = await context.supabase
    .from("tenant_products")
    .select("product_key")
    .eq("tenant_id", data.tenantId)
    .eq("product_key", data.productKey)
    .eq("status", "active")
    .maybeSingle();
  if (product.error || !product.data)
    throw new Error("Active product required");
}
const uuid = z.string().uuid();
const scope = z.object({
  tenantId: uuid,
  productKey: z.string().min(2).max(80),
});
const vendor = scope.extend({
  name: z.string().trim().min(1).max(160),
  vendorKey: z.string().regex(/^[a-z0-9-]{1,100}$/),
  brandId: uuid.nullish(),
  commissionBps: z.number().int().min(0).max(10000).default(0),
});
const stock = scope.extend({
  name: z.string().min(1).max(160),
  locationName: z.string().min(1).max(160),
  externalRef: z.string().min(1).max(160),
  sku: z.string().max(100).nullish(),
  quantity: z.number().nonnegative(),
});
const listing = scope.extend({
  vendorId: uuid,
  inventoryItemId: uuid.nullish(),
  stockLocationId: uuid.nullish(),
  title: z.string().min(1).max(200),
  externalRef: z.string().max(160).nullish(),
  priceMinor: z.number().int().min(0),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .default("GBP"),
  trackInventory: z.boolean().default(false),
});
const order = scope.extend({
  buyerRef: z.string().min(1).max(200),
  items: z
    .array(
      z.object({
        listingId: uuid,
        expectedMinor: z.number().int().nonnegative(),
        currency: z.string().length(3),
        quantity: z.number().int().min(1).max(999),
      }),
    )
    .min(1)
    .max(50),
  idempotencyKey: z.string().min(8).max(160),
});
const programme = scope.extend({
  name: z.string().min(1).max(160),
  loyaltyCurrency: z.enum(["points", "stamps", "credit"]).default("points"),
});
const cancel = scope.extend({ orderId: uuid });
async function desk(
  context: { supabase: any; userId: string },
  data: { tenantId: string; productKey: string },
  action: string,
) {
  await assertCommerce(context, data, action);
  const { tenantId, productKey, ...input } = data;
  const { data: out, error } = await context.supabase.rpc("marketplace_desk", {
    _tenant: tenantId,
    _product: productKey,
    _action: action,
    _input: input,
  });
  if (error || !out) {
    const tips: Record<string, string> = {
      "Order reference conflict":
        "That reference already belongs to a different order. Check the original order before continuing.",
      "Insufficient stock":
        "Stock changed. Refresh availability and adjust quantities.",
      "Draft cancellation unavailable": "Only unpaid drafts can be cancelled.",
      "Listing unavailable":
        "A listing is no longer available. Refresh before continuing.",
    };
    throw new Error(
      tips[String(error?.message)] ??
        "Marketplace unavailable. Check product access and setup.",
    );
  }
  return out;
}
export const getCommerceWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof scope>) => scope.parse(input))
  .handler(({ context, data }) => desk(context, data, "read"));
export const createMarketplaceVendor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof vendor>) => vendor.parse(input))
  .handler(({ context, data }) => desk(context, data, "vendor"));
export const createStockItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof stock>) => stock.parse(input))
  .handler(({ context, data }) => desk(context, data, "stock"));
export const createMarketplaceListing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof listing>) => listing.parse(input))
  .handler(({ context, data }) => desk(context, data, "listing"));
export const createMarketplaceOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof order>) => order.parse(input))
  .handler(({ context, data }) => desk(context, data, "order"));
export const createLoyaltyProgramme = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof programme>) => programme.parse(input))
  .handler(({ context, data }) => desk(context, data, "rewards"));
export const cancelMarketplaceDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof cancel>) => cancel.parse(input))
  .handler(({ context, data }) => desk(context, data, "cancel"));
