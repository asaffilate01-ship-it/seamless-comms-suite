import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useTx } from "@/lib/i18n";
import {
  checkLaunch,
  checkCommercial,
} from "@/modules/connectors/launch.functions";

export function LaunchInventory({ tenantId }: { tenantId: string }) {
  const tx = useTx();
  const read = useServerFn(checkCommercial);
  const [report, setReport] = useState<Awaited<ReturnType<typeof read>>>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState(false);
  async function check() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    setReport(undefined);
    setFilter(false);
    try {
      setReport(await read({ data: { tenantId } }));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  const labels = {
    connections: tx(
      "Gestörte Produktionsverbindungen",
      "Failed or degraded production connections",
    ),
    sync: tx(
      "Gestörte Synchronisierungen (alle Umgebungen)",
      "Failed or degraded syncs across environments",
    ),
    payments: tx("Überfällige Abonnements", "Past-due subscriptions"),
    provisioning: tx(
      "Fehlgeschlagene Dienstaktivierungen",
      "Failed service activations",
    ),
    production: tx(
      "Aktive Produktionsverbindungen",
      "Active production connections",
    ),
    plans: tx(
      "Aktive Abonnements ohne Testphase",
      "Active subscriptions excluding trials",
    ),
    services: tx("Aktive Dienste", "Active service assignments"),
  };
  const actions = {
    connections: tx("Verbindungsstatus prüfen", "Inspect connection health"),
    sync: tx("Letzten Abgleich prüfen", "Review the last sync"),
    payments: tx("Rechnungen prüfen", "Check invoices by product"),
    provisioning: tx("Einrichtung prüfen", "Inspect service setup"),
    production: tx("Empfang bestätigen", "Verify a recent receipt"),
    plans: tx("Tarife je Produkt prüfen", "Review plans by product"),
    services: tx("Zugriff je Dienst prüfen", "Verify access by service"),
  };
  const states = {
    review: tx("Prüfen", "Review"),
    missing: tx("Keine sichtbar", "None visible"),
    unavailable: tx("Nicht verfügbar", "Unavailable"),
    clear: tx("Keine Hinweise sichtbar", "No flags visible"),
    visible: tx("Sichtbar", "Visible"),
  };
  const attention =
    report?.rows.filter((r) => r.state !== "clear" && r.state !== "visible") ??
    [];
  return (
    <section
      className="mb-6 min-w-0 [overflow-wrap:anywhere] rounded-xl border bg-card p-4 sm:p-6"
      aria-labelledby="launch-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-xl">
          <h2 id="launch-title" className="text-lg font-semibold">
            {tx("Startprüfung", "Launch checks")}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {tx(
              "Verbindungen, Abrechnung und Dienste prüfen. Es werden keine Nachrichten oder Zahlungen ausgelöst.",
              "Check connections, billing and service access without sending messages or taking payments.",
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={check}
          disabled={busy}
          className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90"
        >
          {busy
            ? tx("Prüfung läuft…", "Checking…")
            : report
              ? tx("Aktualisieren", "Refresh checks")
              : failed
                ? tx("Erneut versuchen", "Retry checks")
                : tx("Arbeitsbereich prüfen", "Check workspace")}
        </button>
      </div>
      <div role="status" className="text-sm">
        {failed ? (
          <p className="mt-4">
            {tx(
              "Adminzugriff prüfen und erneut versuchen.",
              "Check your administrator access and try again.",
            )}
          </p>
        ) : report ? (
          <p className="mt-4 font-medium">
            {tx("Prüfbedarf", "Checks to review")} · {attention.length} /{" "}
            {report.rows.length} · {new Date(report.checkedAt).toLocaleString()}
          </p>
        ) : null}
      </div>
      {report && (
        <>
          <p className="mt-2 text-sm text-muted-foreground">
            {tx(
              "Nur sichtbare Einträge. Fehlende Daten können an Berechtigungen liegen. Live-Betrieb und Zugriffsrechte separat testen.",
              "These counts reflect visible records only. If a check is unavailable, review permissions and retry. Confirm live delivery and user access separately.",
            )}
          </p>
          {attention.length > 0 && (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4"
                checked={filter}
                onChange={(e) => setFilter(e.target.checked)}
              />
              {tx("Nur Prüfbedarf", "Only show checks to review")}
            </label>
          )}
          <ul className="mt-2 divide-y border-y">
            {(filter ? attention : report.rows).map((r) => (
              <li key={r.id}>
                <a
                  href={r.path}
                  className="group flex flex-col items-start sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2 rounded-md px-2 py-3 text-sm hover:bg-muted focus-visible:ring-2"
                >
                  <div className="min-w-0">
                    <strong className="font-medium">{labels[r.id]}</strong>
                    <span className="mt-1 block text-xs underline-offset-4 group-hover:underline">
                      {actions[r.id]} →
                    </span>
                  </div>
                  <span
                    className={
                      "rounded-md px-2 py-1 text-xs font-semibold tabular-nums " +
                      (r.state === "review"
                        ? "bg-amber-100 text-amber-950"
                        : r.state === "unavailable"
                          ? "border border-current"
                          : "bg-muted text-foreground")
                    }
                  >
                    {states[r.state]}
                    {r.count !== null && " · " + r.count}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      <a
        href="/app/integrations"
        className="mt-2 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4"
      >
        {tx(
          "Bildungssysteme und Produktverbindungen prüfen",
          "Check education receivers and product connections",
        )}
      </a>
      <details className="mt-2 border-t">
        <summary className="cursor-pointer py-3 text-sm font-medium">
          {tx("Alle Bestände im Arbeitsbereich", "Full workspace inventory")}
        </summary>
        <Inventory tenantId={tenantId} />
      </details>
    </section>
  );
}

function Inventory({ tenantId }: { tenantId: string }) {
  const tx = useTx();
  const read = useServerFn(checkLaunch);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof read>>>([]);
  const [busy, setBusy] = useState(false);
  const [stamp, setStamp] = useState("");
  const [failed, setFailed] = useState(false);
  async function check() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    setRows([]);
    setStamp("");
    try {
      setRows(await read({ data: { tenantId } }));
      setStamp(new Date().toLocaleString());
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p className="text-sm">
        {tx(
          "Alle Status und Umgebungen, inklusive Tests.",
          "Includes all statuses and environments, including tests.",
        )}
      </p>
      <button
        type="button"
        disabled={busy}
        className="my-2 min-h-11 rounded-lg border px-4 text-sm font-medium hover:bg-muted"
        onClick={check}
      >
        {busy
          ? tx("Lädt…", "Loading…")
          : tx("Bestände abrufen", "Load inventory")}
      </button>
      <p role="status" className="text-sm">
        {failed
          ? tx(
              "Zugriff prüfen und erneut versuchen.",
              "Check access and try again.",
            )
          : stamp}
      </p>
      <div className="mt-2 grid gap-x-6 md:grid-cols-2">
        {rows.map((r) => (
          <a
            key={r.label}
            href={r.path}
            className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-t py-2 text-sm hover:underline"
          >
            <span>{r.label}</span>
            <strong>{r.count ?? tx("Nicht verfügbar", "Unavailable")} →</strong>
          </a>
        ))}
      </div>
    </>
  );
}
