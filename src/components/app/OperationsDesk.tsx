import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { desks } from "@/modules/dispatch/desks";
import { reviewAccess } from "@/modules/dispatch/service-review.functions";

export function OperationsDesk({ tenantId }: { tenantId: string }) {
  const review = useServerFn(reviewAccess);
  const [result, setResult] = useState<Record<string, boolean | null>>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false),
    [filter, setFilter] = useState("");
  const matches = desks.filter(([name, , path, description]) =>
    [name, path, description]
      .join(" ")
      .toLowerCase()
      .includes(filter.toLowerCase().trim()),
  );
  async function check() {
    if (busy) return;
    setBusy(true);
    setResult(undefined);
    setError(false);
    try {
      setResult(await review({ data: { tenantId } }));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="mb-6 overflow-hidden rounded-xl border bg-card"
      aria-labelledby="operations-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h2 className="text-lg font-semibold" id="operations-heading">
            Operations &amp; Marketplace
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            From the first enquiry to the final handover
          </p>
        </div>
        <div className="flex flex-wrap gap-4 text-sm font-medium text-primary">
          {desks.slice(0, 4).map(([name, , path]) => (
            <a
              className="py-3 hover:underline"
              key={path}
              href={"/app/" + path}
            >
              {name} →
            </a>
          ))}
        </div>
      </div>
      <details className="border-t">
        <summary className="cursor-pointer bg-muted/40 px-5 py-3 text-sm font-medium">
          Browse all services and check access
        </summary>
        <div className="p-5">
          <div className="flex flex-wrap gap-3">
            <input
              type="search"
              aria-label="Find a service"
              placeholder="Search services or tasks"
              className="min-h-11 min-w-0 flex-auto rounded-lg border bg-background px-3 text-sm"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <button
              className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"
              disabled={busy}
              onClick={check}
            >
              {busy ? "Checking…" : result ? "Refresh access" : "Check access"}
            </button>
          </div>
          <p className="mt-3 text-sm" role="status">
            {error
              ? "Cannot check service access. Verify administrator access and retry."
              : result
                ? "Workspace entitlements checked. Verify setup and live delivery separately."
                : "Check which services this workspace is entitled to use."}
          </p>
          <ul className="mt-4 grid gap-x-6 md:grid-cols-2">
            {matches.map(([name, key, path, desc]) => (
              <li key={key} className="border-t">
                <a
                  className="group block rounded-md py-4 focus-visible:ring-2"
                  href={"/app/" + path}
                >
                  <div className="flex flex-wrap justify-between gap-2 text-sm font-semibold group-hover:underline">
                    <span>{name} →</span>
                    {result && (
                      <span className="text-xs">
                        {result[key] === true
                          ? "Entitled"
                          : result[key] === false
                            ? "No entitlement"
                            : "Unavailable"}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
                </a>
              </li>
            ))}
          </ul>
          {!matches.length && (
            <p role="status">
              No matches.{" "}
              <button
                className="min-h-11 underline"
                onClick={() => setFilter("")}
              >
                Clear search
              </button>
            </p>
          )}
          <a
            className="inline-flex min-h-11 items-center text-sm font-medium underline"
            href="/app/tenant-factory"
          >
            Review product and service assignments
          </a>
        </div>
      </details>
    </section>
  );
}
