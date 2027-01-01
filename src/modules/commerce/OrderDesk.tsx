import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useServerFn } from "@tanstack/react-start";
import { createMarketplaceOrder, cancelMarketplaceDraft } from "./functions";

type Listing = {
  id: string;
  title: string;
  currency: string;
  priceMinor: number;
  available: number | null;
  vendor: string;
};
type Split = {
  id: string;
  vendor_id: string;
  commission_minor: number;
  net_minor: number;
  currency: string;
  status: string;
};
type Order = {
  id: string;
  reference: string;
  buyer_ref: string;
  currency: string;
  total_minor: number;
  status: string;
  settlements: Split[];
};
const money = (value: number, currency: string) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(
    value / 100,
  );
export function OrderDesk({
  tenantId,
  productKey,
  workspace,
  refresh,
  busy,
}: {
  tenantId: string;
  productKey: string;
  workspace: {
    listings: Listing[];
    orders: Order[];
    vendors: { name: string; id: string }[];
    canManage: boolean;
  };
  refresh: () => Promise<unknown>;
  busy: (value: boolean) => void;
}) {
  const create = useServerFn(createMarketplaceOrder),
    cancel = useServerFn(cancelMarketplaceDraft);
  const [basket, setBasket] = useState<
    { listing: Listing; quantity: number }[]
  >([]);
  const [choice, setChoice] = useState(""),
    [buyer, setBuyer] = useState(""),
    [ref, setRef] = useState(""),
    [confirm, setConfirm] = useState(""),
    [note, setNote] = useState(""),
    [pending, setPending] = useState(false);
  const [search, setSearch] = useState("");
  const currency = basket[0]?.listing.currency;
  const options = workspace.listings.filter(
    (l) =>
      (!currency || currency === l.currency) &&
      (l.available == null || l.available >= 1) &&
      !basket.some((x) => x.listing.id === l.id),
  );
  const selected = options.find((l) => l.id === choice);
  const orders = workspace.orders.filter((o) =>
    [o.buyer_ref, o.reference, o.status]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  const stale = basket.some(({ listing, quantity }) => {
    const live = workspace.listings.find((l) => l.id === listing.id);
    return (
      !live ||
      live.currency !== listing.currency ||
      live.priceMinor !== listing.priceMinor ||
      (live.available != null && live.available < quantity)
    );
  });
  const valid =
    basket.length > 0 &&
    !stale &&
    buyer.trim() &&
    /^[A-Za-z0-9_-]{3,64}$/.test(ref);
  async function submit(orderId?: string) {
    if (pending || (!orderId && !valid)) return;
    setPending(true);
    busy(true);
    setNote("");
    try {
      if (orderId) {
        await cancel({ data: { tenantId, productKey, orderId } });
        setNote("Draft cancelled. Reserved stock released.");
        setConfirm("");
      } else {
        const result = await create({
          data: {
            tenantId,
            productKey,
            buyerRef: buyer.trim(),
            idempotencyKey: "desk:" + productKey + ":" + ref,
            items: basket.map(({ listing, quantity }) => ({
              listingId: listing.id,
              quantity,
              expectedMinor: listing.priceMinor,
              currency: listing.currency,
            })),
          },
        });
        setNote(
          result.replayed
            ? "That order is already recorded. No duplicate created."
            : "Draft saved and stock reserved. No payment taken.",
        );
        setRef("");
        setBuyer("");
        setBasket([]);
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      setNote(
        /^(Stock changed|That reference|Only unpaid|A listing)/.test(message)
          ? message
          : "Action unconfirmed. Check the order history and reuse the reference if you retry.",
      );
    } finally {
      try {
        await refresh();
      } finally {
        setPending(false);
        busy(false);
      }
    }
  }
  return (
    <section className="mt-6 grid min-w-0 items-start gap-5 xl:grid-cols-[390px_1fr]">
      <div className="min-w-0 space-y-4 rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold">New order</h2>
        <div className="flex gap-2">
          <select
            className="h-11 min-w-0 flex-1 rounded-lg border bg-background px-2 text-sm"
            aria-label="Available listing"
            value={choice}
            onChange={(e) => setChoice(e.target.value)}
          >
            <option value="">Choose a listing</option>
            {options.map((l) => (
              <option key={l.id} value={l.id}>
                {l.vendor} · {l.title} · {money(l.priceMinor, l.currency)}
              </option>
            ))}
          </select>
          <Button
            className="min-h-11"
            variant="outline"
            disabled={!selected || basket.length >= 50}
            onClick={() => {
              if (selected) {
                setBasket([...basket, { listing: selected, quantity: 1 }]);
                setChoice("");
              }
            }}
          >
            Add
          </Button>
        </div>
        {!basket.length && (
          <p className="text-sm text-muted-foreground">
            {options.length
              ? "Combine listings from several vendors in one currency."
              : "No available listings. Check stock and vendor status."}
          </p>
        )}
        <ul className="divide-y">
          {basket.map(({ listing: l, quantity }) => {
            const live = workspace.listings.find((v) => v.id === l.id);
            function change(delta: number) {
              setBasket(
                basket.map((b) =>
                  b.listing.id === l.id
                    ? { ...b, quantity: quantity + delta }
                    : b,
                ),
              );
            }
            return (
              <li key={l.id} className="py-3 text-sm [overflow-wrap:anywhere]">
                <div className="flex flex-wrap justify-between gap-2">
                  <strong>{l.title}</strong>
                  <span>{money(l.priceMinor * quantity, l.currency)}</span>
                </div>
                <p>
                  {l.vendor}
                  {live?.available != null
                    ? " · " + live.available + " available"
                    : ""}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    aria-label={"Decrease " + l.title}
                    className="size-11"
                    disabled={quantity <= 1}
                    onClick={() => change(-1)}
                  >
                    −
                  </Button>
                  <span>{quantity}</span>
                  <Button
                    aria-label={"Increase " + l.title}
                    className="size-11"
                    variant="outline"
                    disabled={quantity >= Math.min(999, live?.available ?? 999)}
                    onClick={() => change(1)}
                  >
                    +
                  </Button>
                  <button
                    className="ml-auto min-h-11 underline"
                    onClick={() =>
                      setBasket(basket.filter((b) => b.listing.id !== l.id))
                    }
                  >
                    Remove
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        {currency && (
          <div className="flex justify-between border-t pt-3 font-semibold">
            <span>Total</span>
            <span>
              {money(
                basket.reduce(
                  (n, b) => n + b.listing.priceMinor * b.quantity,
                  0,
                ),
                currency,
              )}
            </span>
          </div>
        )}
        {stale && (
          <p role="alert">
            Availability or pricing changed. Adjust quantities or remove and
            re-add affected items.
          </p>
        )}
        <label className="block text-sm">
          Buyer reference
          <Input
            className="mt-1"
            value={buyer}
            maxLength={200}
            onChange={(e) => setBuyer(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          Order reference
          <Input
            className="mt-1"
            value={ref}
            maxLength={64}
            onChange={(e) => setRef(e.target.value)}
          />
        </label>
        <p className="text-xs text-muted-foreground">
          Use 3–64 letters, numbers, hyphens or underscores. Keep this reference
          for retries.
        </p>
        <Button
          className="min-h-11 w-full"
          disabled={!valid || pending}
          onClick={() => void submit()}
        >
          Save draft &amp; reserve stock
        </Button>
        <p className="text-sm">No payment or courier request is made.</p>
      </div>
      <div className="min-w-0 rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Recent orders and vendor splits</h2>
        <Input
          type="search"
          aria-label="Search recent orders"
          placeholder="Search buyer, reference or status"
          className="my-4"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <p role="status" className="text-sm font-medium">
          {pending ? "Updating order…" : note}
        </p>
        {!orders.length && (
          <p className="text-sm">
            {search ? "No matching orders." : "No orders yet."}
          </p>
        )}
        {orders.map((o) => (
          <article
            className="mt-3 space-y-2 border-t pt-4 text-sm [overflow-wrap:anywhere]"
            key={o.id}
          >
            <div className="flex flex-wrap justify-between gap-2">
              <strong>
                {o.reference?.replace("desk:" + productKey + ":", "") || o.id}
              </strong>
              <strong>{money(o.total_minor, o.currency)}</strong>
            </div>
            <p>
              {o.buyer_ref} · {o.status}
            </p>
            {(o.settlements ?? []).map((s) => (
              <p key={s.id} className="rounded-lg bg-muted p-3">
                {workspace.vendors.find((v) => v.id === s.vendor_id)?.name ??
                  "Vendor"}{" "}
                · {s.status}
                <br />
                Commission {money(s.commission_minor, s.currency)} · Net{" "}
                {money(s.net_minor, s.currency)}
              </p>
            ))}
            {workspace.canManage &&
              o.status === "draft" &&
              (confirm === o.id ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="destructive"
                    disabled={pending}
                    onClick={() => void submit(o.id)}
                  >
                    Cancel and release stock
                  </Button>
                  <Button variant="outline" onClick={() => setConfirm("")}>
                    Keep draft
                  </Button>
                </div>
              ) : (
                <button
                  className="min-h-11 underline"
                  onClick={() => setConfirm(o.id)}
                >
                  Cancel draft
                </button>
              ))}
          </article>
        ))}
      </div>
    </section>
  );
}
