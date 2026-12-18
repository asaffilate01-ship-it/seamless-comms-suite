import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { getConnectUsage } from "@/modules/ecosystem/ecosystem.functions";

export function ConnectUsage({tenantId}: {tenantId: string}) {
  const load = useServerFn(getConnectUsage);
  const report = useQuery({
    queryKey: ["connect-usage", tenantId],
    queryFn: () => load({data: {tenantId}}),
    retry: false,
  });
  return <section aria-label="Communications activity" className="mb-6 rounded-xl border bg-card p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">Communications · last 30 days</h2>
      <Button variant="outline" disabled={report.isFetching} onClick={() => report.refetch()}>Refresh</Button>
    </div>
    <p className="my-3 text-sm text-muted-foreground">Meta counts tracked messages, Twilio counts reception sessions and Connect counts workflow events. One conversation may appear in all three. Billing is separate.</p>
    {report.isPending ? <p role="status">Loading activity…</p> : report.error ? <p role="alert">{report.error.message}</p>
      : report.data.length === 0 ? <p>No tracked activity for this workspace.</p>
      : <ul className="divide-y">{report.data.map((row, index) => {
        const attention = ["failed","blocked"].includes(row.state ?? "") ||
          (row.state === "processing" && Date.parse(row.oldest) < Date.now() - 900000);
        return <li key={index} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
          <div className="min-w-0 break-words"><strong>{row.product} · {row.scope || "Workspace"}</strong>
            <p>{row.source} · {row.activity.replaceAll("_"," ")} · {row.state || "unknown"}</p>
            {attention && <p className="font-medium text-destructive">Review history before retrying · oldest {new Date(row.oldest).toLocaleString()}</p>}
          </div>
          <span className="text-lg font-semibold tabular-nums">{row.units.toLocaleString()}</span>
        </li>;
      })}</ul>}
  </section>;
}
