import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { serviceActivity } from "./dashboard.functions";
import { products, brands, advice, predict, type Product } from "./policy";
import { Button } from "@/components/ui/button";
type Activity = Awaited<ReturnType<typeof serviceActivity>>;
export function ServiceDesk({ tenantId }: { tenantId: string }) {
  const load = useServerFn(serviceActivity);
  const [activity, setActivity] = useState<Activity>();
  const [version, refresh] = useState(0);
  const [failed, fail] = useState(false);
  useEffect(() => {
    let stale = false;
    async function get() {
      try {
        const value = await load({ data: { tenantId } });
        if (!stale) {
          setActivity(value);
          fail(false);
        }
      } catch {
        if (!stale) {
          setActivity(undefined);
          fail(true);
        }
      }
    }
    void get();
    return () => {
      stale = true;
    };
  }, [load, tenantId, version]);
  useEffect(() => {
    if (!activity?.enabled) return;
    const id = setInterval(() => refresh((v) => v + 1), 30000);
    return () => clearInterval(id);
  }, [activity?.enabled]);
  return <ServicePanel activity={activity} failed={failed} retry={() => refresh((v) => v + 1)} />;
}
export function ServicePanel({
  activity,
  failed,
  retry,
}: {
  activity?: Activity;
  failed: boolean;
  retry: () => void;
}) {
  const [product, select] = useState<Product>("mealdeck");
  const [query, setQuery] = useState("");
  const rows = activity?.events.filter((x) => x.product === product) ?? [];
  const b = brands[product],
    intent = predict(query),
    draft = advice(product, intent);
  return (
    <details className="mb-5 min-w-0 rounded-xl border bg-card p-4">
      <summary className="cursor-pointer font-semibold">
        WhatsApp service desk ·{" "}
        {failed
          ? "Check access"
          : !activity
            ? "Loading"
            : activity.enabled
              ? "Activity feed"
              : "Paused"}
      </summary>
      <div className="mt-4 grid min-w-0 gap-5 text-sm md:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <label className="block font-medium">
            Business
            <select
              value={product}
              onChange={(e) => {
                select(e.target.value as Product);
                setQuery("");
              }}
              className="mt-1 block min-h-11 w-full min-w-0 rounded-md border bg-background px-2"
            >
              {products.map((p) => (
                <option key={p} value={p}>
                  {brands[p].name}
                </option>
              ))}
            </select>
          </label>
          <p>
            <strong>{b.owner}</strong> · {b.actions}
          </p>
          <label className="block font-medium">
            Try a sample enquiry
            <input
              maxLength={250}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoComplete="off"
              placeholder="Use fictional details only"
              className="mt-1 block min-h-11 w-full rounded-md border bg-background px-3"
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Local AI preview only. No message, booking or charge is sent. Customer confirmations and
            payments belong to the originating service.
          </p>
          {query.trim() && (
            <div
              role="status"
              className="space-y-1 rounded-lg bg-muted p-3 [overflow-wrap:anywhere]"
            >
              <strong>Suggested next step · {draft.action}</strong>
              <p>{draft.text || "Suppress further replies."}</p>
            </div>
          )}
        </div>
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>Recent service events</strong>
            <Button type="button" variant="outline" className="min-h-11" onClick={retry}>
              Refresh
            </Button>
          </div>
          <p role="status">
            {failed
              ? "Check administrator access, two-step verification and database setup."
              : !activity
                ? "Checking access…"
                : !activity.enabled
                  ? "New service API paused. Sender registration, connection and provider approval are separate steps."
                  : !rows.length
                    ? "No activity for this business in the last 100 workspace events."
                    : "Showing recent updates. Checkout means a link was prepared. Only a verified receipt indicates payment."}
          </p>
          <ol className="max-h-60 space-y-2 overflow-auto">
            {rows.map((r, i) => (
              <li key={i} className="rounded-md border p-2 [overflow-wrap:anywhere]">
                <strong>{r.stage.replaceAll("_", " ")}</strong> · {r.ref} · v{r.revision}
                <br />
                <time dateTime={r.at}>{new Date(r.at).toLocaleString()}</time>
              </li>
            ))}
          </ol>
          <a
            href="/app/inbox"
            className="inline-flex min-h-11 items-center font-medium text-foreground underline"
          >
            Open team inbox
          </a>
        </div>
      </div>
    </details>
  );
}
