import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { checkLaunch } from "@/modules/connectors/launch.functions";

export function LaunchInventory({ tenantId }: { tenantId: string }) {
  const read = useServerFn(checkLaunch);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof read>>>([]);
  const [busy, wait] = useState(false);
  const [status, say] = useState("");
  async function check() {
    if (busy) return;
    wait(true);
    setRows([]);
    say("Checking workspace records…");
    try {
      const result = await read({ data: { tenantId } });
      setRows(result);
      say(
        "Visible records as of " +
          new Date().toLocaleTimeString() +
          ". Verify live provider receipts separately.",
      );
    } catch {
      say("Could not check this workspace. Verify administrator access and retry.");
    } finally {
      wait(false);
    }
  }
  return (
    <section aria-label="Launch checks" className="mb-6 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Launch checks</h2>
          <p className="text-sm text-muted-foreground">
            Review tenant records. Counts alone cannot confirm a live connection.
          </p>
        </div>
        <button
          disabled={busy}
          className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"
          onClick={check}
        >
          {busy ? "Checking…" : rows.length ? "Refresh checks" : "Check workspace"}
        </button>
      </div>
      <p role="status" className="mt-2 text-sm">
        {status}
      </p>
      <a href="/app/integrations" className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4">
        Check education receivers and product connections
      </a>
      {rows.length > 0 && (
        <div className="mt-3 grid gap-x-6 md:grid-cols-2">
          {rows.map((r) => (
            <a
              href={r.path}
              key={r.label}
              className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-t py-2 text-sm hover:underline"
            >
              <span>{r.label}</span>
              <strong>
                {r.count === null
                  ? "Unavailable"
                  : r.count === 0
                    ? "None visible"
                    : r.count + " visible"}{" "}
                ↗
              </strong>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
