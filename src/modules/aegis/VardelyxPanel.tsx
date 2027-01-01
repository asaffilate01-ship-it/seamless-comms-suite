import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useTenant } from "@/hooks/useTenant";
import { getVardelyxSnapshot } from "./vardelyx.functions";

export function VardelyxPanel({ tenantId }: { tenantId: string }) {
  const tenant = useTenant();
  const read = useServerFn(getVardelyxSnapshot);
  const allowed =
    !!tenantId && tenant.tenantId === tenantId && ["owner", "admin"].includes(tenant.role ?? "");
  const q = useQuery({
    queryKey: ["vardelyx-control", tenantId],
    queryFn: () => read({ data: { tenantId } }),
    enabled: allowed,
    retry: false,
    refetchInterval: 60000,
    gcTime: 0,
  });
  if (!allowed) return null;
  const data = q.data;
  const app = import.meta.env.VITE_VARDELYX_URL;
  return (
    <section className="my-4 rounded-xl border p-5">
      <div className="flex flex-wrap justify-between gap-3">
        <h3 className="font-semibold">Vardelyx · Patrol &amp; facilities</h3>
        <button
          type="button"
          className="underline"
          disabled={q.isFetching}
          onClick={() => q.refetch()}
        >
          Refresh Vardelyx
        </button>
      </div>
      {q.error ? (
        <p role="status">Vardelyx summary unavailable. No counts inferred.</p>
      ) : !data ? (
        <p>Checking authorised records…</p>
      ) : (
        <>
          <div className="my-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {(
              [
                ["To review", data.pendingReviews],
                ["Rejected · 24 h", data.rejected24h],
                ["Devices waiting", data.pendingDevices],
                ["Jobs overdue", data.overdue],
                ["In progress", data.working],
                ["Missing clock-out", data.unclosed],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="rounded-lg bg-muted p-3">
                <strong className="block text-xl">{value}</strong>
                {label}
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Received records only · {new Date(data.snapshot).toLocaleString("en-GB")}. Unsent scans
            remain on the device.
          </p>
        </>
      )}
      {typeof app === "string" && /^https:\/\/[a-z0-9.-]+\/?$/i.test(app) && (
        <a className="mt-3 inline-block underline" href={app} target="_blank" rel="noreferrer">
          Open Vardelyx and select the same workspace
        </a>
      )}
    </section>
  );
}
