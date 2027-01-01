import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { AppShell, StatusBadge } from "@/components/app/shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useTenant } from "@/hooks/useTenant";
import { getTenantControlPlane } from "@/lib/control-plane.functions";
import {
  createLoyaltyProgramme,
  createMarketplaceListing,
  createMarketplaceOrder,
  createMarketplaceVendor,
  createStockItem,
  getCommerceWorkspace,
} from "@/modules/commerce/functions";
import { Boxes, RefreshCw, ShoppingCart, Store } from "lucide-react";
import { toast } from "sonner";
export const Route = createFileRoute("/_authenticated/app/commerce")({
  component: Commerce,
  head: () => ({
    meta: [
      { title: "Commerce & Marketplace — Omniqora" },
      { name: "robots", content: "noindex" },
    ],
  }),
});
function Commerce() {
  const t = useTenant();
  return <CommerceDesk key={t.tenantId} tenantId={t.tenantId ?? ""} />;
}
function CommerceDesk({ tenantId }: { tenantId: string }) {
  const tenantFn = useServerFn(getTenantControlPlane),
    getFn = useServerFn(getCommerceWorkspace),
    vendorFn = useServerFn(createMarketplaceVendor),
    stockFn = useServerFn(createStockItem),
    listingFn = useServerFn(createMarketplaceListing),
    orderFn = useServerFn(createMarketplaceOrder),
    loyaltyFn = useServerFn(createLoyaltyProgramme);
  const td = useQuery({
    queryKey: ["commerce-tenant", tenantId],
    queryFn: () => tenantFn({ data: { tenantId } }),
    enabled: !!tenantId,
    retry: false,
  });
  const [choice, setProductKey] = useState("");
  const products = (td.data?.products ?? []).filter(
    (p) => p.status === "active",
  );
  const productKey = products.some((p) => p.product_key === choice)
    ? choice
    : (products[0]?.product_key ?? "");
  const [buyer, setBuyer] = useState(""),
    [reference, setReference] = useState(""),
    [quantity, setQuantity] = useState("1"),
    [commission, setCommission] = useState("0"),
    [pending, setPending] = useState(false),
    [location, setLocation] = useState(""),
    [keyEdited, editKey] = useState(false);
  const bps = Math.round(Number(commission) * 100);

  const data = useQuery({
    queryKey: ["commerce", tenantId, productKey],
    queryFn: () => getFn({ data: { tenantId, productKey } }),
    enabled: !!tenantId && !!productKey,
    retry: false,
  });
  const [vName, setVName] = useState(""),
    [vKey, setVKey] = useState(""),
    [stockName, setStockName] = useState(""),
    [stockQty, setStockQty] = useState("10"),
    [listingTitle, setListingTitle] = useState(""),
    [listingPrice, setListingPrice] = useState(""),
    [selectedVendor, setSelectedVendor] = useState(""),
    [selectedItem, setSelectedItem] = useState(""),
    [selectedListing, setSelectedListing] = useState("");
  const d = data.data;
  async function run(fn: () => Promise<unknown>, m: string) {
    if (pending) return;
    setPending(true);
    try {
      await fn();
      toast.success(m);
      await data.refetch();
    } catch (e) {
      toast.error("Action unavailable. Check the records before retrying.");
    } finally {
      setPending(false);
    }
  }
  return (
    <AppShell
      title="Syndriva Commerce"
      subtitle="Marketplace, inventory, bookings, payments and Zoryn Rewards shared across entitled SaaS products."
      actions={
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() => {
            void td.refetch();
            if (productKey) void data.refetch();
          }}
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      }
    >
      <Card className="mt-6">
        <CardContent className="p-5">
          <label className="text-xs text-muted-foreground">
            Tenant product
          </label>
          <select
            className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm"
            aria-label="Tenant product"
            disabled={pending}
            value={productKey}
            onChange={(e) => {
              setProductKey(e.target.value);
              setSelectedVendor("");
              setSelectedListing("");
              setSelectedItem("");
              setReference("");
              setBuyer("");
              setQuantity("1");
              setLocation("");
              setCommission("0");
              setVName("");
              setVKey("");
              editKey(false);
              setListingTitle("");
              setListingPrice("");
              setStockName("");
              setStockQty("10");
            }}
          >
            {products.map((p) => (
              <option key={p.product_key}>{p.product_key}</option>
            ))}
          </select>
        </CardContent>
      </Card>
      {!tenantId || td.isError ? (
        <p role="alert">
          Workspace unavailable. Check your access and refresh.
        </p>
      ) : td.isPending ? (
        <p role="status">Loading products…</p>
      ) : !productKey ? (
        <p className="mt-4">
          No active product.{" "}
          <a className="underline" href="/app/tenant-factory">
            Review product access
          </a>
        </p>
      ) : data.isError ? (
        <p role="alert" className="mt-4 rounded-lg border p-4">
          Commerce data unavailable. Check the marketplace service and database
          setup before creating records.
        </p>
      ) : data.isPending ? (
        <p role="status">Loading commerce…</p>
      ) : (
        <fieldset
          className="mt-5 min-w-0"
          disabled={pending || data.isFetching || td.isFetching}
        >
          <div className="grid gap-4 md:grid-cols-4">
            <Metric label="Vendors" value={d?.vendors?.length ?? 0} />
            <Metric label="Listings" value={d?.listings?.length ?? 0} />
            <Metric label="Orders" value={d?.orders?.length ?? 0} />
            <Metric label="Payments" value={d?.payments?.length ?? 0} />
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-3">
            <Card>
              <CardContent className="p-5">
                <Store className="h-4 w-4" />
                <h2 className="mt-2 font-semibold">Vendor / brand</h2>
                <Input
                  className="mt-3"
                  placeholder="Vendor name"
                  value={vName}
                  onChange={(e) => {
                    setVName(e.target.value);
                    if (!keyEdited)
                      setVKey(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, "-")
                          .replace(/^-|-$/g, ""),
                      );
                  }}
                />
                <Input
                  className="mt-2"
                  placeholder="vendor-key"
                  value={vKey}
                  onChange={(e) => {
                    editKey(true);
                    setVKey(e.target.value);
                  }}
                />
                <label className="mt-3 block text-sm">
                  Commission (%)
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={commission}
                    onChange={(e) => setCommission(e.target.value)}
                  />
                </label>
                <Button
                  className="mt-3"
                  disabled={
                    !vName.trim() ||
                    !vKey ||
                    !/^\d{1,3}(\.\d{1,2})?$/.test(commission) ||
                    bps > 10000
                  }
                  onClick={() =>
                    run(async () => {
                      await vendorFn({
                        data: {
                          tenantId,
                          productKey,
                          name: vName,
                          vendorKey: vKey,
                          brandId: null,
                          commissionBps: bps,
                        },
                      });
                      setVName("");
                      setVKey("");
                      editKey(false);
                      setCommission("0");
                    }, "Vendor created")
                  }
                >
                  Create vendor
                </Button>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <Boxes className="h-4 w-4" />
                <h2 className="mt-2 font-semibold">Stock item</h2>
                <Input
                  className="mt-3"
                  placeholder="Item name"
                  value={stockName}
                  onChange={(e) => setStockName(e.target.value)}
                />
                <Input
                  className="mt-2"
                  type="number"
                  min="0"
                  value={stockQty}
                  onChange={(e) => setStockQty(e.target.value)}
                />
                <Button
                  className="mt-3"
                  disabled={!stockName}
                  onClick={() =>
                    run(async () => {
                      await stockFn({
                        data: {
                          tenantId,
                          productKey,
                          name: stockName,
                          locationName: "Main Kitchen",
                          externalRef: "item-" + crypto.randomUUID(),
                          sku: null,
                          quantity: Number(stockQty),
                        },
                      });
                      setStockName("");
                    }, "Stock item created")
                  }
                >
                  Add stock
                </Button>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <ShoppingCart className="h-4 w-4" />
                <h2 className="mt-2 font-semibold">Listing</h2>
                <select
                  className="mt-3 h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={selectedVendor}
                  onChange={(e) => setSelectedVendor(e.target.value)}
                >
                  <option value="">Choose vendor</option>
                  {(d?.vendors ?? []).map((v: any) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
                <select
                  className="mt-2 h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={selectedItem}
                  aria-label="Inventory item"
                  onChange={(e) => {
                    setSelectedItem(e.target.value);
                    setLocation("");
                  }}
                >
                  <option value="">No stock link</option>
                  {(d?.items ?? []).map((i: any) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
                {selectedItem && (
                  <select
                    className="mt-2 h-11 w-full rounded-md border bg-background"
                    aria-label="Stock location"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  >
                    <option value="">Choose stock location</option>
                    {(d?.stockLocations ?? []).map((l: any) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                )}
                <Input
                  className="mt-2"
                  placeholder="Listing title"
                  value={listingTitle}
                  onChange={(e) => setListingTitle(e.target.value)}
                />
                <Input
                  className="mt-2"
                  type="number"
                  step=".01"
                  placeholder="Price £"
                  value={listingPrice}
                  onChange={(e) => setListingPrice(e.target.value)}
                />
                <Button
                  className="mt-3"
                  disabled={
                    !selectedVendor ||
                    !listingTitle.trim() ||
                    !listingPrice ||
                    Number(listingPrice) < 0 ||
                    (!!selectedItem && !location)
                  }
                  onClick={() =>
                    run(async () => {
                      const item = (d?.items ?? []).find(
                        (i: any) => i.id === selectedItem,
                      );
                      const loc = item
                        ? (d?.stockLocations ?? []).find(
                            (l: any) => l.id === location,
                          )
                        : null;
                      if (selectedItem && (!item || !loc)) throw Error();
                      await listingFn({
                        data: {
                          tenantId,
                          productKey,
                          vendorId: selectedVendor,
                          inventoryItemId: item?.id ?? null,
                          stockLocationId: loc?.id ?? null,
                          title: listingTitle,
                          externalRef: null,
                          priceMinor: Math.round(Number(listingPrice) * 100),
                          currency: "GBP",
                          trackInventory: !!item,
                        },
                      });
                      setListingTitle("");
                      setListingPrice("");
                    }, "Listing created")
                  }
                >
                  Create listing
                </Button>
              </CardContent>
            </Card>
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-[360px_1fr]">
            <Card>
              <CardContent className="p-5">
                <h2 className="font-semibold">Create a marketplace order</h2>
                <select
                  className="mt-3 h-10 w-full rounded-md border bg-background px-3 text-sm"
                  aria-label="Listing"
                  value={selectedListing}
                  onChange={(e) => setSelectedListing(e.target.value)}
                >
                  <option value="">Choose listing</option>
                  {(d?.listings ?? []).map((l: any) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>
                <label className="mt-3 block text-sm">
                  Buyer reference
                  <Input
                    value={buyer}
                    onChange={(e) => setBuyer(e.target.value)}
                  />
                </label>
                <label className="mt-3 block text-sm">
                  Unique order reference
                  <Input
                    value={reference}
                    maxLength={64}
                    onChange={(e) => setReference(e.target.value)}
                  />
                </label>
                <label className="mt-3 block text-sm">
                  Quantity
                  <Input
                    type="number"
                    min="1"
                    max="999"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </label>
                <p className="mt-2 text-sm">
                  This creates an order. Reuse the same reference for a retry.
                </p>
                <Button
                  className="mt-3"
                  disabled={
                    !selectedListing ||
                    !buyer.trim() ||
                    !/^[A-Za-z0-9_-]{3,64}$/.test(reference) ||
                    !Number.isInteger(+quantity) ||
                    +quantity < 1 ||
                    +quantity > 999
                  }
                  onClick={() =>
                    run(
                      () =>
                        orderFn({
                          data: {
                            tenantId,
                            productKey,
                            buyerRef: buyer.trim(),
                            items: [
                              {
                                listingId: selectedListing,
                                quantity: Number(quantity),
                              },
                            ],
                            idempotencyKey:
                              "desk:" + productKey + ":" + reference,
                          },
                        }).then(() => {
                          setReference("");
                          setBuyer("");
                          setSelectedListing("");
                          setQuantity("1");
                        }),
                      "Order created",
                    )
                  }
                >
                  Create order
                </Button>
                <Button
                  className="mt-2"
                  variant="outline"
                  onClick={() =>
                    run(
                      () =>
                        loyaltyFn({
                          data: {
                            tenantId,
                            productKey,
                            name: "Zoryn Rewards",
                            loyaltyCurrency: "points",
                          },
                        }),
                      "Loyalty programme created",
                    )
                  }
                >
                  Enable Zoryn Rewards
                </Button>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-0">
                <div className="border-b p-5">
                  <h2 className="font-semibold">Orders & vendor splits</h2>
                </div>
                <div className="divide-y">
                  {(d?.orders ?? []).map((o: any) => (
                    <div key={o.id} className="p-4">
                      <div className="flex justify-between">
                        <div>
                          <b>{o.buyer_ref}</b>
                          <p className="text-xs text-muted-foreground">
                            {o.id}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Badge variant="outline">
                            {money(o.total_minor, o.currency)}
                          </Badge>
                          <StatusBadge status={o.status} />
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(o.settlements ?? []).map((s: any) => (
                          <Badge key={s.id} variant="secondary">
                            {d?.vendors?.find((v: any) => v.id === s.vendor_id)
                              ?.name ?? s.vendor_id.slice(0, 8)}{" "}
                            · net {money(s.net_minor, s.currency)}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ))}
                  {!(d?.orders ?? []).length && (
                    <p className="p-5 text-sm text-muted-foreground">
                      No orders yet.
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </fieldset>
      )}
    </AppShell>
  );
}
function Metric({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className="mt-2 font-display text-2xl font-semibold">{value}</p>
      </CardContent>
    </Card>
  );
}
function money(minor: number, currency: string) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: currency || "GBP",
  }).format(Number(minor || 0) / 100);
}
