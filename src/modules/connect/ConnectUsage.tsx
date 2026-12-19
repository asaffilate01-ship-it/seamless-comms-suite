import { useState } from "react";
import { reviewReason } from "./activity";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { getConnectUsage } from "@/modules/ecosystem/ecosystem.functions";

export function ConnectUsage({ tenantId }: { tenantId: string }) {
  return <ActivityReport key={tenantId} tenantId={tenantId} />;
}

function ActivityReport({ tenantId }: { tenantId: string }) {
  const [product, setProduct] = useState("");
  const [source, setSource] = useState("");
  const [review, setReview] = useState(false);
  const load = useServerFn(getConnectUsage);
  const report = useQuery({
    queryKey: ["connect-usage", tenantId],
    queryFn: () => load({ data: { tenantId } }),
    enabled: !!tenantId,
    retry: false,
  });
  const rows = report.data ?? [];
  const now = report.dataUpdatedAt;
  const visible = rows.filter(
    (row) =>
      (!product || row.product === product) &&
      (!source || row.source === source) &&
      (!review || reviewReason(row, now)),
  );
  const products = [...new Set(rows.map((row) => row.product))].sort();
  const sources = [...new Set(rows.map((row) => row.source))].sort();
  return (
    <section
      aria-label="Communications activity"
      className="mb-6 rounded-xl border bg-card p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Communications · last 30 days</h2>
        <Button variant="outline" disabled={report.isFetching} onClick={() => report.refetch()}>
          Refresh
        </Button>
      </div>
      <p className="my-3 text-sm text-muted-foreground">
        Meta counts tracked messages, Twilio counts reception sessions and Connect counts workflow
        events. One conversation may appear in all three. Billing is separate.
      </p>
      {rows.length > 0 && !report.error && (
        <div className="mb-3 flex flex-wrap items-end gap-3 text-sm">
          <label className="grid min-w-0 gap-1">
            Product
            <select
              className="h-11 max-w-full rounded-md border bg-background px-3"
              value={product}
              onChange={(e) => setProduct(e.target.value)}
            >
              <option value="">All products</option>
              {products.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1">
            Source
            <select
              className="h-11 rounded-md border bg-background px-3"
              value={source}
              onChange={(e) => setSource(e.target.value)}
            >
              <option value="">All sources</option>
              {sources.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={review} onChange={(e) => setReview(e.target.checked)} />
            Needs review
          </label>
          <span role="status" className="py-3 text-muted-foreground">
            {visible.length} of {rows.length} activity groups at last refresh
          </span>
        </div>
      )}
      {report.isPending ? (
        <p role="status">Loading activity…</p>
      ) : report.error ? (
        <p role="alert">{report.error.message}</p>
      ) : report.data.length === 0 ? (
        <p>No tracked activity for this workspace.</p>
      ) : !visible.length ? (
        <p>No activity matches these filters.</p>
      ) : (
        <ul className="divide-y">
          {visible.map((row, index) => {
            const attention = reviewReason(row, now);
            return (
              <li
                key={index}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <div className="min-w-0 break-words">
                  <strong>
                    {row.product} · {row.scope || "Workspace"}
                  </strong>
                  <p>
                    {row.source} · {row.activity.replaceAll("_", " ")} · {row.state || "unknown"}
                  </p>
                  {attention && (
                    <p className="font-medium text-destructive">
                      {attention}{" "}
                      {Number.isFinite(Date.parse(row.oldest)) && (
                        <>Oldest record {new Date(row.oldest).toLocaleString()}</>
                      )}
                    </p>
                  )}
                </div>
                <span className="text-lg font-semibold tabular-nums">
                  {row.units.toLocaleString()}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
