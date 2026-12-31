import { StudioAccess } from "@/components/StudioAccess";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/app/shell";
import { Button } from "@/components/ui/button";
import { useTenant } from "@/hooks/useTenant";
import { getTenantControlPlane } from "@/lib/control-plane.functions";
import { getEducationOverview } from "@/modules/education-factory/functions";

export const Route = createFileRoute("/_authenticated/app/education")({ component: Education });
const destinations = [
  "skillfinch",
  "unipathway",
  "unipathways",
  "traindirekt",
  "ilmvero",
  "aldermere",
  "aviation",
  "dispatchdeck",
  "lessonahead",
  "stemcoach",
  "quantminster",
];
function Education() {
  const t = useTenant();
  return (
    <AppShell title="Education & LMS" subtitle="Institutions, programmes and upcoming teaching">
      {!t.loading && <StudioAccess key={t.tenantId ?? "account"} />}
      <h2 className="mb-3 text-lg font-semibold">Workspace academic records</h2>
      {t.loading ? (
        <p role="status">Loading workspace…</p>
      ) : t.tenantId ? (
        <Schools key={t.tenantId} tenantId={t.tenantId} />
      ) : (
        <p role="status">Workspace records require separate membership. <a href="/app" className="underline">Check workspace access</a></p>
      )}
    </AppShell>
  );
}
function Schools({ tenantId }: { tenantId: string }) {
  const load = useServerFn(getTenantControlPlane),
    overview = useServerFn(getEducationOverview);
  const tenant = useQuery({
    queryKey: ["education-products", tenantId],
    queryFn: () => load({ data: { tenantId } }),
    retry: false,
  });
  const products = [
    ...new Set(
      (tenant.data?.products ?? [])
        .filter(
          (p) =>
            destinations.includes(p.product_key) && !["cancelled", "failed"].includes(p.status),
        )
        .map((p) => p.product_key),
    ),
  ];
  const [selected, setSelected] = useState("");
  const productKey = products.includes(selected) ? selected : products[0];
  const q = useQuery({
    queryKey: ["education-overview", tenantId, productKey],
    queryFn: () => overview({ data: { tenantId, productKey } }),
    enabled: !!productKey,
    retry: false,
  });
  if (tenant.isError)
    return <Button onClick={() => tenant.refetch()}>Retry workspace lookup</Button>;
  if (tenant.isPending) return <p role="status">Finding institutions…</p>;
  if (!productKey)
    return (
      <p>
        No separate academic records product assigned to this workspace.{" "}
        <Link className="underline" to="/app/tenant-factory">
          Review products
        </Link>
      </p>
    );
  const d = q.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <label>
          Product{" "}
          <select
            className="rounded-lg border bg-background p-3"
            value={productKey}
            onChange={(e) => setSelected(e.target.value)}
          >
            {products.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <Button variant="outline" disabled={q.isFetching} onClick={() => q.refetch()}>
          Refresh
        </Button>
        <Link className="underline" to="/app/cases">
          Student support
        </Link>
        <Link className="underline" to="/app/connector-hub">
          Connections
        </Link>
      </div>
      {q.isError ? (
        <p role="alert">Records unavailable. Check the education entitlement and retry.</p>
      ) : !d ? (
        <p role="status">Loading academic records…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {["Institutions", "Programmes", "Cohorts", "Enrolments"].map((title, i) => (
              <div key={title} className="rounded-xl border bg-card p-4">
                <p className="text-sm text-muted-foreground">{title}</p>
                <strong className="text-2xl">{d.counts[i]}</strong>
              </div>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Up to 100 records per list. Programme status does not establish approval of a particular
            course edition.
          </p>
          <div className="grid items-start gap-4 xl:grid-cols-3">
            {[d.institutions, d.programmes, d.cohorts].map((rows, i) => (
              <section className="min-w-0 rounded-xl border bg-card p-4" key={i}>
                <h2 className="mb-3 font-semibold">
                  {["Institutions", "Programmes", "Cohorts"][i]}
                </h2>
                {!rows.length && <p>No records yet.</p>}
                {rows.map((row) => (
                  <div key={row.id} className="break-words border-t py-3">
                    <strong>{row.name}</strong>
                    <p className="text-sm text-muted-foreground">
                      {row.status} {"programme_ref" in row ? String(row.programme_ref) : ""}{" "}
                      {"starts_on" in row ? String(row.starts_on ?? "Date pending") : ""}
                    </p>
                  </div>
                ))}
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
