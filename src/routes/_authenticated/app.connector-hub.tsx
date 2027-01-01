import { OrderReview } from "@/modules/connectors/OrderReview";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  lastObservation,
  selectedProduct,
} from "@/modules/connectors/evidence";
import { useState } from "react";
import { AppShell, StatusBadge } from "@/components/app/shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useTenant } from "@/hooks/useTenant";
import { getTenantControlPlane } from "@/lib/control-plane.functions";
import {
  getConnectorHub,
  recordConnectorObservation,
  saveReceptionSettings,
  upsertCommunicationIdentity,
} from "@/modules/connectors/functions";
import { Cable, HeartPulse, Inbox, RefreshCw, Radio } from "lucide-react";
import { connectorSetupCatalogue } from "@/modules/connectors/onboarding-catalogue";
import { ConnectorIntelligenceWorkbench } from "@/modules/connectors/ConnectorIntelligenceWorkbench";
import { WebIntelligencePanel } from "@/modules/web-intelligence/WebIntelligencePanel";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/app/connector-hub")({
  component: ConnectorHub,
  head: () => ({
    meta: [
      { title: "Connector Hub — Omniqora" },
      { name: "robots", content: "noindex" },
    ],
  }),
});

function ConnectorHub() {
  const t = useTenant();
  return <ScopedHub key={t.tenantId ?? "pending"} t={t} />;
}
function ScopedHub({ t }: { t: ReturnType<typeof useTenant> }) {
  const tenantId = t.tenantId ?? "";
  const tenantFn = useServerFn(getTenantControlPlane),
    getFn = useServerFn(getConnectorHub),
    observationFn = useServerFn(recordConnectorObservation),
    identityFn = useServerFn(upsertCommunicationIdentity),
    receptionFn = useServerFn(saveReceptionSettings);
  const tenant = useQuery({
    queryKey: ["connector-tenant", tenantId],
    queryFn: () => tenantFn({ data: { tenantId } }),
    enabled: !!tenantId,
    retry: false,
  });
  const products = [
    ...new Set(
      (tenant.data?.products ?? [])
        .filter((p) => !["cancelled", "failed"].includes(p.status))
        .map((p) => p.product_key),
    ),
  ];
  const [requested, setRequested] = useState("");
  const productKey = selectedProduct(products, requested);
  const q = useQuery({
    queryKey: ["connector-hub", tenantId, productKey],
    queryFn: () => getFn({ data: { tenantId, productKey } }),
    enabled: !!tenantId && !!productKey,
    retry: false,
  });
  const [form, setForm] = useState({
    product: "",
    channel: "whatsapp" as "whatsapp" | "sms" | "email" | "voice" | "push",
    address: "",
    provider: "",
  });
  const current =
    form.product === productKey
      ? form
      : {
          product: productKey,
          channel: "whatsapp" as const,
          address: "",
          provider: "",
        };
  const { channel, address, provider } = current;
  async function run(fn: () => Promise<unknown>, msg: string) {
    try {
      await fn();
      toast.success(msg);
      await q.refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <AppShell
      title="Connector & Communications Hub"
      subtitle="Provider connections, independent health evidence, webhook receipts, reconciliation and reception. Operator observations do not activate integrations."
      actions={
        <Button
          size="sm"
          variant="outline"
          disabled={tenant.isFetching || q.isFetching}
          onClick={() =>
            productKey && !tenant.isError
              ? q.refetch()
              : tenant.refetch().then(() => undefined)
          }
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      }
    >
      {t.loading || (!tenant.isError && tenantId && tenant.isPending) ? (
        <p role="status">Loading products…</p>
      ) : !tenantId || tenant.isError ? (
        <p role="alert">Workspace unavailable. Check access and retry.</p>
      ) : !productKey ? (
        <p>No products are assigned to this workspace.</p>
      ) : (
        <>
          <Card>
            <CardContent className="p-5">
              <select
                aria-label="Product"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={productKey}
                onChange={(e) => setRequested(e.target.value)}
              >
                {products.map((p: string) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </CardContent>
          </Card>
          {q.isError ? (
            <p role="alert">
              Connector data unavailable. Refresh to try again.
            </p>
          ) : q.isPending ? (
            <p role="status">Checking bindings…</p>
          ) : (
            <div key={productKey}>
              {[
                q.data.bindings,
                q.data.requirements,
                q.data.health,
                q.data.sync,
                q.data.webhookCount,
                ...(q.data.admin
                  ? [
                      q.data.settings,
                      q.data.communicationIdentities,
                      q.data.receptionRequests,
                    ]
                  : []),
              ].includes(null) && (
                <p role="status" className="mb-4 rounded-lg border p-4 text-sm">
                  Some sources are unavailable. Check workspace access and
                  database setup, then refresh. Available results are shown
                  below.
                </p>
              )}
              <ConnectorIntelligenceWorkbench />
              {tenantId && productKey && (
                <WebIntelligencePanel
                  tenantId={tenantId}
                  productKey={productKey}
                  tenantRole={t.role}
                />
              )}
              <div className="mt-6 grid gap-4 md:grid-cols-4">
                <Metric
                  icon={Cable}
                  label="Bindings"
                  value={q.data.bindings?.length}
                />
                <Metric
                  icon={HeartPulse}
                  label="Health · latest 100"
                  value={q.data.health?.length}
                />
                <Metric
                  icon={Inbox}
                  label="Webhooks · latest 100"
                  value={q.data.webhookCount}
                />
                <Metric
                  icon={Radio}
                  label={q.data.admin ? "Channel IDs" : "Channel IDs · admin only"}
                  value={q.data.communicationIdentities?.length}
                />
              </div>
              <div className="mt-6 grid gap-6 xl:grid-cols-2">
                <Card>
                  <CardContent className="p-5">
                    <h2 className="font-semibold">Provider bindings</h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Binding status describes configuration, not current
                      external provider success. Historical manually entered
                      health checks are not accepted as verified receipts.
                    </p>
                    <div className="mt-3 space-y-2">
                      {!q.data.bindings ? (
                        <p>Bindings unavailable</p>
                      ) : !q.data.bindings.length ? (
                        <p>No visible bindings for this product.</p>
                      ) : null}
                      {(q.data?.bindings ?? []).map((b: any) => {
                        const last = lastObservation(b, q.data?.health ?? []);
                        return (
                          <div
                            key={b.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                          >
                            <div>
                              <b>{b.provider_key}</b>
                              <p className="text-xs text-muted-foreground">
                                {b.environment} · {b.status}
                              </p>
                              <p className="text-xs">
                                {last?.checked_at
                                  ? "Observed " +
                                    new Date(last.checked_at).toLocaleString()
                                  : q.data?.health
                                    ? "No recent observation for this binding"
                                    : "Health checks unavailable"}
                              </p>
                            </div>
                            <div className="flex gap-2">
                              <StatusBadge
                                status={
                                  last?.status === "healthy"
                                    ? "unverified"
                                    : (last?.status ?? "unverified")
                                }
                              />
                              <Button
                                size="sm"
                                disabled={
                                  !q.data?.admin ||
                                  !q.data.health ||
                                  q.isFetching
                                }
                                variant="outline"
                                onClick={() =>
                                  run(
                                    () =>
                                      observationFn({
                                        data: {
                                          tenantId,
                                          productKey,
                                          providerKey: b.provider_key,
                                          bindingId: b.id,
                                          status: "unverified",
                                          note: "Operator requested provider-side verification",
                                        },
                                      }),
                                    "Verification-needed observation recorded",
                                  )
                                }
                              >
                                Flag unverified
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {!q.data.requirements && <p>Requirements unavailable</p>}
                      {(q.data?.requirements ?? []).map((r: any) => (
                        <Badge
                          key={r.provider_key}
                          variant={r.required ? "default" : "outline"}
                        >
                          {r.provider_key}
                          {r.required ? " · required" : ""}
                        </Badge>
                      ))}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-5">
                    <h2 className="font-semibold">Synchronisation</h2>
                    {!q.data.sync ? (
                      <p className="mt-3 text-sm">Sync history unavailable</p>
                    ) : !q.data.sync.length ? (
                      <p className="mt-3 text-sm">No visible sync history.</p>
                    ) : (
                      q.data.sync.map((item: any) => (
                        <div
                          key={item.provider_key}
                          className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm"
                        >
                          <div className="min-w-0 [overflow-wrap:anywhere]">
                            <strong>{item.provider_key}</strong>
                            <p>
                              {item.last_completed_at
                                ? "Last completed · " +
                                  new Date(
                                    item.last_completed_at,
                                  ).toLocaleString()
                                : "No completion recorded"}
                            </p>
                          </div>
                          <Badge variant="outline">{item.status}</Badge>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </div>
              {q.data.admin && (
                <>
                  <Card className="mt-6">
                    <CardContent className="p-5">
                      <h2 className="font-semibold">Communication identity</h2>
                      {!q.data.communicationIdentities && (
                        <p className="mt-2 text-sm">
                          Channel identities unavailable
                        </p>
                      )}
                      <fieldset
                        disabled={
                          !q.data.communicationIdentities || q.isFetching
                        }
                        className="min-w-0"
                      >
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <select
                            className="h-10 rounded-md border bg-background px-3 text-sm"
                            aria-label="Communication channel"
                            value={channel}
                            onChange={(e) =>
                              setForm({
                                ...current,
                                channel: e.target.value as typeof channel,
                              })
                            }
                          >
                            {["whatsapp", "sms", "email", "voice", "push"].map(
                              (x) => (
                                <option key={x}>{x}</option>
                              ),
                            )}
                          </select>
                          <Input
                            aria-label="Provider key"
                            placeholder="Provider key"
                            value={provider}
                            onChange={(e) =>
                              setForm({ ...current, provider: e.target.value })
                            }
                          />
                        </div>
                        <Input
                          className="mt-2"
                          aria-label="Number, email or channel address"
                          placeholder="Number, email or channel address"
                          value={address}
                          onChange={(e) =>
                            setForm({ ...current, address: e.target.value })
                          }
                        />
                        <Button
                          className="mt-3"
                          disabled={!address.trim()}
                          onClick={() =>
                            run(
                              () =>
                                identityFn({
                                  data: {
                                    tenantId,
                                    productKey,
                                    channel,
                                    providerKey: provider || null,
                                    address,
                                    displayName: null,
                                    config: {},
                                  },
                                }),
                              "Communication identity saved",
                            )
                          }
                        >
                          Save identity
                        </Button>
                        <div className="mt-4 space-y-2">
                          {(q.data?.communicationIdentities ?? []).map(
                            (x: any) => (
                              <div
                                key={x.id}
                                className="flex items-center justify-between rounded-lg bg-muted p-3 text-sm"
                              >
                                <div>
                                  <b>{x.channel}</b>
                                  <p className="text-xs text-muted-foreground">
                                    {x.address}
                                  </p>
                                </div>
                                <StatusBadge status={x.status} />
                              </div>
                            ),
                          )}
                        </div>
                      </fieldset>
                    </CardContent>
                  </Card>
                  <Card className="mt-6">
                    <CardContent className="p-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="font-semibold">
                            Reception / AI front door
                          </h2>
                          <p className="text-xs text-muted-foreground">
                            Channel intake can create a reception request;
                            consequential actions remain limited to the
                            configured allow-list.
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          disabled={
                            !q.data.settings ||
                            !!q.data.settings.length ||
                            !q.data.receptionRequests ||
                            q.isFetching
                          }
                          onClick={() =>
                            run(
                              () =>
                                receptionFn({
                                  data: {
                                    tenantId,
                                    productKey,
                                    enabled: true,
                                    greeting: "",
                                    businessHours: {},
                                    escalationRules: {},
                                    allowedActions: ["crm.note", "task.create"],
                                    config: {},
                                  },
                                }),
                              "Reception enabled",
                            )
                          }
                        >
                          {!q.data.settings
                            ? "Settings unavailable"
                            : q.data.settings.length
                              ? q.data.settings[0].enabled
                                ? "Reception enabled"
                                : "Existing settings · disabled"
                              : "Enable controlled reception"}
                        </Button>
                      </div>
                      <div className="mt-4 grid gap-2 md:grid-cols-2">
                        {!q.data.receptionRequests && (
                          <p>Reception requests unavailable</p>
                        )}
                        {(q.data?.receptionRequests ?? [])
                          .slice(0, 12)
                          .map((x: any) => (
                            <div
                              key={x.id}
                              className="rounded-lg border p-3 text-sm"
                            >
                              <div className="flex justify-between">
                                <b>{x.intent || "Unclassified"}</b>
                                <StatusBadge status={x.status} />
                              </div>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {x.channel} · {x.summary || "No summary"}
                              </p>
                            </div>
                          ))}
                      </div>
                    </CardContent>
                  </Card>
                </>
              )}
            </div>
          )}
        </>
      )}
      {tenant.isSuccess && (t.role === "owner" || t.role === "admin") && (
        <>
          <OrderReview key={productKey} />
          <Card className="mt-6">
            <CardContent className="p-5">
              <h2 className="font-semibold">
                Third-party accounts and setup links
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                This is a setup directory, not a live connection monitor. A link
                or a saved API key never means the provider is active. Actual
                product/tenant status is shown in the bindings and independent
                receipts above.
              </p>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {(
                  [
                    "Infrastructure",
                    "AI and agents",
                    "Communications",
                    "Payments",
                    "Geo and delivery",
                    "Business data",
                    "Media and knowledge",
                    "Travel suppliers",
                  ] as const
                ).map((family) => (
                  <details key={family} className="rounded-lg border p-3">
                    <summary className="cursor-pointer text-sm font-semibold">
                      {family} ·{" "}
                      {
                        connectorSetupCatalogue.filter(
                          (item) => item.family === family,
                        ).length
                      }{" "}
                      integrations
                    </summary>
                    <div className="mt-3 space-y-3">
                      {connectorSetupCatalogue
                        .filter((item) => item.family === family)
                        .map((item) => (
                          <div className="border-t pt-3 text-sm" key={item.key}>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noreferrer noopener"
                                className="font-medium text-primary underline underline-offset-2"
                              >
                                {item.name} ↗
                              </a>
                              <Badge variant="outline">
                                {item.priority === "pilot"
                                  ? "First pilot"
                                  : item.priority === "next"
                                    ? "Next phase"
                                    : "Optional"}
                              </Badge>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {item.required}
                            </p>
                          </div>
                        ))}
                    </div>
                  </details>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Do not paste provider secrets into this interface or the
                repository. Configure secrets only in the appropriate server
                vault and record binding references in the control plane.
              </p>
            </CardContent>
          </Card>
        </>
      )}
    </AppShell>
  );
}
function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Cable;
  label: string;
  value: number | null | undefined;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center justify-between text-xs uppercase tracking-wide text-muted-foreground">
          <span>{label}</span>
          <Icon className="h-4 w-4" />
        </div>
        <div className="mt-2 font-display text-lg font-semibold">
          {value ?? "Unavailable"}
        </div>
      </CardContent>
    </Card>
  );
}
