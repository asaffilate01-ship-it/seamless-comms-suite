import { nextSteps } from "@/modules/dispatch/next-step";
import {
  planAssignments,
  applyAssignments,
  validStop,
} from "@/modules/dispatch/operations";
/* eslint-disable @typescript-eslint/no-explicit-any -- Dispatch view models are returned by post-generation migrations. */
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState, useRef } from "react";
import { AppShell, StatusBadge } from "@/components/app/shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useTenant } from "@/hooks/useTenant";
import { getTenantControlPlane } from "@/lib/control-plane.functions";
import {
  assignDispatchJob,
  createDispatchAgent,
  createDispatchJob,
  createDispatchVehicle,
  createSlaPolicy,
  createTrackingToken,
  evaluateSlaOperations,
  generateOperationsIntelligence,
  listDispatch,
  listOperationsControl,
  listRoutingProposals,
  reviewDispatchException,
  reviewOperationsRecommendation,
  reviewRoutingProposal,
  updateDispatchStatus,
} from "@/modules/dispatch/functions";
import {
  AlertTriangle,
  BrainCircuit,
  MapPin,
  RefreshCw,
  Timer,
  Truck,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/app/dispatch")({
  component: DispatchWorkspace,
  head: () => ({
    meta: [
      { title: "Dispatch & Tracking — Omniqora" },
      { name: "robots", content: "noindex" },
    ],
  }),
});

function DispatchWorkspace() {
  const tenant = useTenant();
  return (
    <DispatchBoard key={tenant.tenantId} tenantId={tenant.tenantId ?? ""} />
  );
}
function DispatchBoard({ tenantId }: { tenantId: string }) {
  const tenantFn = useServerFn(getTenantControlPlane),
    listFn = useServerFn(listDispatch),
    proposalFn = useServerFn(listRoutingProposals),
    opsFn = useServerFn(listOperationsControl),
    reviewProposalFn = useServerFn(reviewRoutingProposal),
    createPolicyFn = useServerFn(createSlaPolicy),
    evaluateSlaFn = useServerFn(evaluateSlaOperations),
    generateIntelligenceFn = useServerFn(generateOperationsIntelligence),
    reviewExceptionFn = useServerFn(reviewDispatchException),
    reviewRecommendationFn = useServerFn(reviewOperationsRecommendation),
    jobFn = useServerFn(createDispatchJob),
    agentFn = useServerFn(createDispatchAgent),
    vehicleFn = useServerFn(createDispatchVehicle),
    assignFn = useServerFn(assignDispatchJob),
    statusFn = useServerFn(updateDispatchStatus),
    trackFn = useServerFn(createTrackingToken);
  const detail = useQuery({
    queryKey: ["dispatch-tenant", tenantId],
    queryFn: () => tenantFn({ data: { tenantId } }),
    enabled: !!tenantId,
    retry: false,
  });
  const data = useQuery({
    queryKey: ["dispatch-data", tenantId],
    queryFn: () => listFn({ data: { tenantId } }),
    enabled: !!tenantId,
    retry: false,
  });
  const proposals = useQuery({
    queryKey: ["routing-proposals", tenantId],
    queryFn: () => proposalFn({ data: { tenantId } }),
    enabled: !!tenantId,
    retry: false,
  });
  const operations = useQuery({
    queryKey: ["operations-control", tenantId],
    queryFn: () => opsFn({ data: { tenantId } }),
    enabled: !!tenantId,
    retry: false,
  });
  const products = (detail.data?.products ?? []).filter(
    (p) => p.status === "active",
  );
  const [choice, setProductKey] = useState("");
  const productKey = products.some((p) => p.product_key === choice)
    ? choice
    : (products[0]?.product_key ?? "");
  const [saving, setSaving] = useState(false);
  const [agentName, setAgentName] = useState(""),
    [registration, setRegistration] = useState("");
  const [pickup, setPickup] = useState({ address: "", lat: "", lng: "" }),
    [dropoff, setDropoff] = useState({ address: "", lat: "", lng: "" });
  const [priority, setPriority] = useState<
    "low" | "normal" | "high" | "urgent"
  >("normal");
  const [jobType, setJobType] = useState("food_delivery"),
    [externalRef, setExternalRef] = useState("");
  const [trackingToken, setTrackingToken] = useState("");
  const [slaName, setSlaName] = useState("FleetPulse delivery SLA"),
    [acceptMinutes, setAcceptMinutes] = useState("10"),
    [arriveMinutes, setArriveMinutes] = useState("45"),
    [completeMinutes, setCompleteMinutes] = useState("120");
  const jobs = useMemo(
      () =>
        ((data.data?.jobs ?? []) as any[]).filter(
          (j) => j.product_key === productKey,
        ),
      [data.data?.jobs, productKey],
    ),
    agents = ((data.data?.agents ?? []) as any[]).filter(
      (a) => a.product_key === productKey,
    ),
    vehicles = ((data.data?.vehicles ?? []) as any[]).filter(
      (v) => v.product_key === productKey,
    );
  const plan = useMemo(
    () =>
      planAssignments(
        { tenant_id: tenantId, product_key: productKey },
        jobs,
        data.data?.agents ?? [],
        data.data?.vehicles ?? [],
      ),
    [tenantId, productKey, jobs, data.data?.agents, data.data?.vehicles],
  );
  const [review, setReview] = useState<{
    product: string;
    picks: typeof plan.picks;
  } | null>(null);
  const applying = useRef(false);
  async function confirmAllocation() {
    if (
      !review ||
      !review.picks.length ||
      review.product !== productKey ||
      applying.current ||
      saving
    )
      return;
    applying.current = true;
    setSaving(true);
    try {
      const latest = await data.refetch({ throwOnError: true });
      if (!latest.isSuccess || !latest.data || latest.data.stopsUnavailable)
        throw Error("Board unavailable");
      const current = planAssignments(
        { tenant_id: tenantId, product_key: productKey },
        latest.data.jobs ?? [],
        latest.data.agents ?? [],
        latest.data.vehicles ?? [],
      );
      const outcome = await applyAssignments(
        review.picks,
        current.picks,
        ({ jobId, agentId, vehicleId }) =>
          assignFn({ data: { tenantId, jobId, agentId, vehicleId } }),
      );
      if (outcome.status === "changed")
        toast.error(
          "The plan changed. Review the refreshed board before assigning.",
        );
      else if (outcome.status === "interrupted")
        toast.error(
          outcome.confirmed +
            " confirmed. Check the refreshed board before retrying.",
        );
      else toast.success(outcome.confirmed + " assignments confirmed");
    } catch {
      toast.error("Could not verify the board. Refresh to check assignments.");
    } finally {
      setReview(null);
      await refresh().catch(() =>
        toast.error("Refresh the board before continuing."),
      );
      applying.current = false;
      setSaving(false);
    }
  }
  const exceptions = (operations.data?.exceptions ?? []) as any[],
    recommendations = (operations.data?.recommendations ?? []) as any[],
    externalJobs = (operations.data?.jobs ?? []) as any[];
  const active = useMemo(
    () =>
      jobs.filter(
        (j) => !["completed", "failed", "cancelled"].includes(j.status),
      ),
    [jobs],
  );
  async function refresh() {
    await Promise.all([
      data.refetch(),
      detail.refetch(),
      proposals.refetch(),
      operations.refetch(),
    ]);
  }
  async function run(fn: () => Promise<unknown>, ok: string) {
    if (saving) return;
    setSaving(true);
    try {
      await fn();
      toast.success(ok);
      await refresh();
    } catch (e) {
      toast.error(
        "Action unavailable. Check the selected product and refresh before retrying.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <AppShell
      title="Dispatch, Fleet & Tracking"
      subtitle="Reusable delivery/field-service operations shared across MealDeck, Courier Connect and other SaaS products."
      actions={
        <Button variant="outline" size="sm" onClick={refresh}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      }
    >
      <nav
        className="mb-5 flex flex-wrap gap-x-6 text-sm font-medium"
        aria-label="Operations"
      >
        <a className="py-3 underline" href="/app/commerce">
          Commerce
        </a>
        <a className="py-3 underline" href="/app/agent">
          Field agent
        </a>
        <a className="py-3 underline" href="/app/routing">
          Route planning
        </a>
      </nav>
      {!tenantId || detail.isError || data.isError ? (
        <p className="mb-5 rounded-xl border p-4" role="alert">
          Dispatch unavailable. Check workspace access, service activation and
          database setup, then refresh.
        </p>
      ) : detail.isPending || data.isPending ? (
        <p role="status">Loading dispatch…</p>
      ) : !productKey ? (
        <p>
          No active product.{" "}
          <a className="underline" href="/app/tenant-factory">
            Check product access
          </a>
        </p>
      ) : (
        <>
          {data.data.stopsUnavailable && (
            <p className="mb-4 rounded-xl border p-4" role="alert">
              Stop details unavailable. New jobs and assignment are paused until
              the stops service is restored.
            </p>
          )}
          <fieldset
            disabled={saving || data.isFetching || detail.isFetching}
            className="min-w-0"
          >
            <div className="grid gap-4 md:grid-cols-4">
              <Metric label="Active jobs" value={String(active.length)} />
              <Metric label="Agents" value={String(agents.length)} />
              <Metric label="Vehicles" value={String(vehicles.length)} />
              <Metric
                label="Completed"
                value={String(
                  jobs.filter((j) => j.status === "completed").length,
                )}
              />
            </div>
            <div className="mt-6 grid gap-6 xl:grid-cols-[380px_1fr]">
              <div className="space-y-6">
                <Card>
                  <CardContent className="p-5">
                    <h2 className="font-semibold">New delivery / job</h2>
                    <select
                      className="mt-3 h-10 w-full rounded-md border bg-background px-3 text-sm"
                      aria-label="Dispatch product"
                      value={productKey}
                      onChange={(e) => {
                        setReview(null);
                        setProductKey(e.target.value);
                        setPickup({ address: "", lat: "", lng: "" });
                        setDropoff({ address: "", lat: "", lng: "" });
                        setExternalRef("");
                        setPriority("normal");
                        setTrackingToken("");
                        setAgentName("");
                        setRegistration("");
                      }}
                    >
                      {products.map((p) => (
                        <option key={p.product_key}>{p.product_key}</option>
                      ))}
                    </select>
                    <Input
                      className="mt-3"
                      value={jobType}
                      onChange={(e) => setJobType(e.target.value)}
                      placeholder="food_delivery"
                      aria-label="Job type"
                    />
                    <label className="mt-3 block text-sm">
                      Job priority
                      <select
                        className="mt-1 min-h-11 w-full rounded-md border bg-background px-3"
                        value={priority}
                        onChange={(e) =>
                          setPriority(e.target.value as typeof priority)
                        }
                      >
                        <option value="low">Low</option>
                        <option value="normal">Normal</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </select>
                    </label>
                    <Input
                      className="mt-3"
                      value={externalRef}
                      onChange={(e) => setExternalRef(e.target.value)}
                      placeholder="External order/reference"
                    />
                    <p className="mt-4 text-xs font-medium text-muted-foreground">
                      Pickup
                    </p>
                    <Input
                      className="mt-2"
                      value={pickup.address}
                      onChange={(e) =>
                        setPickup((v) => ({ ...v, address: e.target.value }))
                      }
                      placeholder="Pickup address"
                    />
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <Input
                        aria-label="Pickup latitude"
                        placeholder="latitude"
                        inputMode="decimal"
                        value={pickup.lat}
                        onChange={(e) =>
                          setPickup((v) => ({ ...v, lat: e.target.value }))
                        }
                      />
                      <Input
                        aria-label="Pickup longitude"
                        placeholder="longitude"
                        inputMode="decimal"
                        value={pickup.lng}
                        onChange={(e) =>
                          setPickup((v) => ({ ...v, lng: e.target.value }))
                        }
                      />
                    </div>
                    <p className="mt-4 text-xs font-medium text-muted-foreground">
                      Drop-off
                    </p>
                    <Input
                      className="mt-2"
                      value={dropoff.address}
                      onChange={(e) =>
                        setDropoff((v) => ({ ...v, address: e.target.value }))
                      }
                      placeholder="Drop-off address"
                    />
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <Input
                        aria-label="Drop-off latitude"
                        placeholder="latitude"
                        inputMode="decimal"
                        value={dropoff.lat}
                        onChange={(e) =>
                          setDropoff((v) => ({ ...v, lat: e.target.value }))
                        }
                      />
                      <Input
                        aria-label="Drop-off longitude"
                        placeholder="longitude"
                        inputMode="decimal"
                        value={dropoff.lng}
                        onChange={(e) =>
                          setDropoff((v) => ({ ...v, lng: e.target.value }))
                        }
                      />
                    </div>
                    <Button
                      className="mt-3 w-full"
                      disabled={
                        data.data.stopsUnavailable ||
                        !validStop(pickup) ||
                        !validStop(dropoff) ||
                        !jobType.trim()
                      }
                      onClick={() =>
                        run(async () => {
                          await jobFn({
                            data: {
                              tenantId,
                              productKey,
                              locationId: null,
                              jobType,
                              priority,
                              externalRef: externalRef || null,
                              stops: [
                                {
                                  kind: "pickup",
                                  lat: Number(pickup.lat),
                                  lng: Number(pickup.lng),
                                  address: pickup.address,
                                },
                                {
                                  kind: "dropoff",
                                  lat: Number(dropoff.lat),
                                  lng: Number(dropoff.lng),
                                  address: dropoff.address,
                                },
                              ],
                            },
                          });
                          setExternalRef("");
                          setPriority("normal");
                        }, "Job created")
                      }
                    >
                      Create job
                    </Button>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-5">
                    <h2 className="font-semibold">Fleet setup</h2>
                    <Input
                      className="mt-3"
                      value={agentName}
                      onChange={(e) => setAgentName(e.target.value)}
                      placeholder="Agent / driver name"
                    />
                    <Button
                      className="mt-2"
                      variant="outline"
                      disabled={!agentName}
                      onClick={() =>
                        run(async () => {
                          await agentFn({
                            data: {
                              tenantId,
                              productKey,
                              name: agentName,
                              agentRole: "food_delivery",
                              skills: ["delivery"],
                              phone: null,
                            },
                          });
                          setAgentName("");
                        }, "Driver created. Link a staff member in Field agent to make them available.")
                      }
                    >
                      <UserRound className="mr-2 h-4 w-4" />
                      Add agent
                    </Button>
                    <Input
                      className="mt-4"
                      value={registration}
                      onChange={(e) => setRegistration(e.target.value)}
                      placeholder="Vehicle registration"
                    />
                    <Button
                      className="mt-2"
                      variant="outline"
                      disabled={!registration}
                      onClick={() =>
                        run(async () => {
                          await vehicleFn({
                            data: {
                              tenantId,
                              productKey,
                              registration,
                              vehicleType: "car",
                              capacity: null,
                            },
                          });
                          setRegistration("");
                        }, "Vehicle created")
                      }
                    >
                      <Truck className="mr-2 h-4 w-4" />
                      Add vehicle
                    </Button>
                  </CardContent>
                </Card>
              </div>
              <Card>
                <CardContent className="p-0">
                  <div className="border-b p-5">
                    <h2 className="font-semibold">Dispatch board</h2>
                  </div>
                  {!data.data.stopsUnavailable &&
                    (plan.picks.length + plan.missingStops + plan.unmatched >
                      0 ||
                      review?.product === productKey) && (
                      <section
                        aria-label="Driver allocation"
                        className="space-y-3 border-b bg-muted/30 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h3 className="font-semibold">Driver allocation</h3>
                            <p className="text-sm">
                              {plan.picks.length} matched · {plan.unmatched}{" "}
                              waiting for resources · {plan.missingStops}{" "}
                              missing stops
                            </p>
                          </div>
                          {review?.product !== productKey &&
                            plan.picks.length > 0 && (
                              <Button
                                variant="outline"
                                className="min-h-11"
                                onClick={() =>
                                  setReview({
                                    product: productKey,
                                    picks: plan.picks,
                                  })
                                }
                              >
                                Review matches
                              </Button>
                            )}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          Priority first, then scheduled time. Each linked
                          driver and vehicle appears once in the plan.
                        </p>
                        {review?.product === productKey && (
                          <>
                            <ul className="max-h-80 divide-y overflow-auto rounded-xl border bg-background">
                              {review.picks.map((p) => (
                                <li
                                  className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm [overflow-wrap:anywhere]"
                                  key={p.jobId}
                                >
                                  <div className="min-w-0">
                                    <strong>{p.reference}</strong> ·{" "}
                                    {p.priority}
                                    <p>
                                      {p.driver}
                                      {p.vehicle ? " · " + p.vehicle : ""}
                                    </p>
                                  </div>
                                  <Button
                                    variant="outline"
                                    className="min-h-11"
                                    aria-label={"Exclude " + p.reference}
                                    onClick={() =>
                                      setReview({
                                        ...review,
                                        picks: review.picks.filter(
                                          (x) => x.jobId !== p.jobId,
                                        ),
                                      })
                                    }
                                  >
                                    Exclude
                                  </Button>
                                </li>
                              ))}
                            </ul>
                            <p className="text-sm">
                              Confirming assigns each job in order. If one
                              fails, earlier assignments remain in place.
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <Button
                                className="min-h-11"
                                disabled={!review.picks.length}
                                onClick={() => void confirmAllocation()}
                              >
                                Confirm {review.picks.length}{" "}
                                {review.picks.length === 1
                                  ? "assignment"
                                  : "assignments"}
                              </Button>
                              <Button
                                className="min-h-11"
                                variant="outline"
                                onClick={() => setReview(null)}
                              >
                                Cancel review
                              </Button>
                            </div>
                          </>
                        )}
                      </section>
                    )}
                  <div className="divide-y">
                    {jobs.map((job) => {
                      const match = plan.picks.find((p) => p.jobId === job.id);
                      return (
                        <div key={job.id} className="p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <b>{job.job_type}</b>{" "}
                              <span className="text-xs font-medium capitalize">
                                {job.priority}
                              </span>
                              <p className="text-xs text-muted-foreground">
                                {job.product_key} · {job.external_ref || job.id}
                              </p>
                            </div>
                            <StatusBadge status={job.status} />
                            {job.position && (
                              <p className="text-sm">
                                Last manual position ·{" "}
                                {new Date(
                                  job.position.observedAt,
                                ).toLocaleString()}{" "}
                                · {job.position.latitude.toFixed(4)},{" "}
                                {job.position.longitude.toFixed(4)}
                              </p>
                            )}
                            {job.status === "arrived_dropoff" &&
                              !job.attested && (
                                <p className="text-sm">
                                  Waiting for driver attestation.
                                </p>
                              )}
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {(job.stops ?? [])
                              .sort((a: any, b: any) => a.position - b.position)
                              .map((s: any) => (
                                <Badge key={s.id} variant="outline">
                                  <MapPin className="mr-1 h-3 w-3" />
                                  {s.stop_kind}:{" "}
                                  {s.address || s.latitude + "," + s.longitude}
                                </Badge>
                              ))}
                          </div>
                          {job.status === "unassigned" &&
                            (match &&
                            !data.data?.stopsUnavailable &&
                            job.stops?.length ? (
                              <Button
                                className="mt-3 h-auto min-h-11 max-w-full whitespace-normal"
                                variant="outline"
                                onClick={() =>
                                  run(
                                    () =>
                                      assignFn({
                                        data: {
                                          tenantId,
                                          jobId: job.id,
                                          agentId: match.agentId,
                                          vehicleId: match.vehicleId,
                                        },
                                      }),
                                    "Job assigned",
                                  )
                                }
                              >
                                Assign {match.driver}
                                {match.vehicle ? " · " + match.vehicle : ""}
                              </Button>
                            ) : (
                              <p className="mt-3 text-sm text-muted-foreground">
                                {job.stops?.length
                                  ? "No free match in this plan. Check driver links, capacity, skills and vehicle availability."
                                  : "Stop details required for assignment."}
                              </p>
                            ))}
                          <div className="mt-3 flex flex-wrap gap-2">
                            {nextSteps(job).map((nextStatus) => (
                              <Button
                                key={nextStatus}
                                size="sm"
                                variant="outline"
                                disabled={
                                  job.status === nextStatus ||
                                  ["completed", "failed", "cancelled"].includes(
                                    job.status,
                                  )
                                }
                                onClick={() =>
                                  run(
                                    () =>
                                      statusFn({
                                        data: {
                                          tenantId,
                                          jobId: job.id,
                                          status: nextStatus as any,
                                        },
                                      }),
                                    "Status: " + nextStatus,
                                  )
                                }
                              >
                                {nextStatus}
                              </Button>
                            ))}
                            {data.data?.trackingAvailable && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={async () => {
                                  try {
                                    const result = await trackFn({
                                      data: {
                                        tenantId,
                                        subjectType: "dispatch_job",
                                        subjectId: job.id,
                                        hours: 24,
                                      },
                                    });
                                    setTrackingToken(result.token);
                                    toast.success(
                                      "Tracking link token generated",
                                    );
                                  } catch (error) {
                                    toast.error(
                                      error instanceof Error
                                        ? error.message
                                        : String(error),
                                    );
                                  }
                                }}
                              >
                                Tracking link
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {!jobs.length && (
                      <p className="p-5 text-sm text-muted-foreground">
                        No dispatch jobs yet.
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </fieldset>
        </>
      )}
      {proposals.isError ? (
        <p className="my-5" role="alert">
          Route proposals unavailable. Refresh to retry.
        </p>
      ) : proposals.isPending ? (
        <p role="status">Loading routes…</p>
      ) : (
        <Card className="mt-6">
          <CardContent className="p-0">
            <div className="border-b p-5">
              <h2 className="font-semibold">
                Native routing proposal approvals
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Review persisted Fleetora/FleetPulse route plans. Approval never
                applies or dispatches a route by itself.
              </p>
            </div>
            <div className="divide-y">
              {((proposals.data ?? []) as any[]).map((proposal) => (
                <div key={proposal.id} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <b>{proposal.external_route_id}</b>
                      <p className="text-xs text-muted-foreground">
                        {proposal.product_key} · {proposal.engine} ·{" "}
                        {proposal.plan?.assignedStopCount ?? 0} stops ·{" "}
                        {Number(proposal.plan?.totalDistanceKm ?? 0).toFixed(1)}{" "}
                        km
                      </p>
                    </div>
                    <StatusBadge status={proposal.status} />
                  </div>
                  {proposal.plan?.unassigned?.length > 0 && (
                    <p className="mt-2 text-xs text-destructive">
                      {proposal.plan.unassigned.length} unassigned stop(s);
                      approval is blocked.
                    </p>
                  )}
                  {proposal.status === "review" && (
                    <div className="mt-3 flex gap-2">
                      <Button
                        size="sm"
                        disabled={proposal.plan?.unassigned?.length > 0}
                        onClick={() =>
                          run(
                            () =>
                              reviewProposalFn({
                                data: {
                                  proposalId: proposal.id,
                                  decision: "approved",
                                  note: "Dispatcher reviewed native constrained route",
                                },
                              }),
                            "Routing proposal approved",
                          )
                        }
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          run(
                            () =>
                              reviewProposalFn({
                                data: {
                                  proposalId: proposal.id,
                                  decision: "rejected",
                                  note: "Dispatcher rejected route proposal",
                                },
                              }),
                            "Routing proposal rejected",
                          )
                        }
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              {!proposals.data?.length && (
                <p className="p-5 text-sm text-muted-foreground">
                  No route proposals awaiting review.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}
      {operations.isError ? (
        <p role="alert">Service levels and exceptions unavailable.</p>
      ) : operations.isPending ? (
        <p role="status">Loading exceptions…</p>
      ) : (
        <>
          <div className="mt-6 grid gap-6 xl:grid-cols-[380px_1fr]">
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center gap-2">
                  <Timer className="h-4 w-4" />
                  <h2 className="font-semibold">Reusable SLA policy</h2>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Tenant/product policy; blank scopes apply to all delivery
                  jobs.
                </p>
                <Input
                  className="mt-3"
                  value={slaName}
                  onChange={(e) => setSlaName(e.target.value)}
                  placeholder="Policy name"
                />
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <Input
                    type="number"
                    min="1"
                    value={acceptMinutes}
                    onChange={(e) => setAcceptMinutes(e.target.value)}
                    aria-label="Accept minutes"
                  />
                  <Input
                    type="number"
                    min="1"
                    value={arriveMinutes}
                    onChange={(e) => setArriveMinutes(e.target.value)}
                    aria-label="Arrive minutes"
                  />
                  <Input
                    type="number"
                    min="1"
                    value={completeMinutes}
                    onChange={(e) => setCompleteMinutes(e.target.value)}
                    aria-label="Complete minutes"
                  />
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Accept · arrive · complete (minutes)
                </p>
                <Button
                  className="mt-3 w-full"
                  disabled={
                    !tenantId || !productKey || !slaName || detail.isError
                  }
                  onClick={() =>
                    run(
                      () =>
                        createPolicyFn({
                          data: {
                            tenantId,
                            productKey,
                            name: slaName,
                            jobType: "delivery",
                            priority: null,
                            acceptSeconds: Number(acceptMinutes) * 60,
                            arriveSeconds: Number(arriveMinutes) * 60,
                            completeSeconds: Number(completeMinutes) * 60,
                          },
                        }),
                      "SLA policy created",
                    )
                  }
                >
                  Create SLA policy
                </Button>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    onClick={() =>
                      run(
                        () => evaluateSlaFn({ data: { tenantId, productKey } }),
                        "SLA evaluation complete",
                      )
                    }
                  >
                    Evaluate SLA
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      run(
                        () =>
                          generateIntelligenceFn({
                            data: { tenantId, productKey },
                          }),
                        "Recommendations refreshed",
                      )
                    }
                  >
                    <BrainCircuit className="mr-1 h-4 w-4" />
                    Generate
                  </Button>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  {operations.data?.policies?.length ?? 0} policies ·{" "}
                  {externalJobs.length} projected jobs
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-0">
                <div className="border-b p-5">
                  <h2 className="font-semibold">
                    SLA and operational exceptions
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Opaque FleetPulse job evidence only. Resolution is
                    human-reviewed and audited.
                  </p>
                </div>
                <div className="divide-y">
                  {exceptions.map((exception) => (
                    <div key={exception.id} className="p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <b className="flex items-center gap-2">
                            <AlertTriangle className="h-4 w-4" />
                            {exception.exception_type}
                          </b>
                          <p className="text-xs text-muted-foreground">
                            {exception.product_key ?? "native"} ·{" "}
                            {exception.external_job_id ??
                              exception.job_id ??
                              exception.id}{" "}
                            · due{" "}
                            {exception.detail?.dueAt
                              ? new Date(
                                  exception.detail.dueAt,
                                ).toLocaleString()
                              : "—"}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <StatusBadge status={exception.severity} />
                          <StatusBadge status={exception.status} />
                        </div>
                      </div>
                      {exception.status === "open" && (
                        <div className="mt-3 flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              run(
                                () =>
                                  reviewExceptionFn({
                                    data: {
                                      exceptionId: exception.id,
                                      decision: "acknowledged",
                                      note: "Operations team acknowledged SLA exception",
                                    },
                                  }),
                                "Exception acknowledged",
                              )
                            }
                          >
                            Acknowledge
                          </Button>
                          <Button
                            size="sm"
                            onClick={() =>
                              run(
                                () =>
                                  reviewExceptionFn({
                                    data: {
                                      exceptionId: exception.id,
                                      decision: "resolved",
                                      note: "Operations team reviewed and resolved exception",
                                    },
                                  }),
                                "Exception resolved",
                              )
                            }
                          >
                            Resolve
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                  {!exceptions.length && (
                    <p className="p-5 text-sm text-muted-foreground">
                      No SLA or dispatch exceptions.
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
          <Card className="mt-6">
            <CardContent className="p-0">
              <div className="border-b p-5">
                <h2 className="font-semibold">
                  Omniqora Operations Intelligence
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Deterministic and AI-assisted proposals use structured
                  evidence. Approval records a decision only; no recommendation
                  can auto-dispatch, apply a route or change authority.
                </p>
              </div>
              <div className="divide-y">
                {recommendations.map((item) => (
                  <div key={item.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <b>{item.recommendation_type}</b>
                        <p className="text-xs text-muted-foreground">
                          {item.source_kind} · {item.subject_type}:
                          {item.subject_id} · confidence{" "}
                          {item.confidence == null
                            ? "—"
                            : Math.round(Number(item.confidence) * 100) + "%"}
                        </p>
                        <p className="mt-1 text-xs">
                          Action: {item.recommendation?.action} ·{" "}
                          {(item.recommendation?.reasonCodes ?? []).join(", ")}
                        </p>
                      </div>
                      <StatusBadge status={item.status} />
                    </div>
                    {item.status === "review" && (
                      <div className="mt-3 flex gap-2">
                        <Button
                          size="sm"
                          onClick={() =>
                            run(
                              () =>
                                reviewRecommendationFn({
                                  data: {
                                    recommendationId: item.id,
                                    decision: "approved",
                                    note: "Human-reviewed operational recommendation",
                                  },
                                }),
                              "Recommendation approved for separate operator action",
                            )
                          }
                        >
                          Approve recommendation
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            run(
                              () =>
                                reviewRecommendationFn({
                                  data: {
                                    recommendationId: item.id,
                                    decision: "dismissed",
                                    note: "Human reviewer dismissed recommendation",
                                  },
                                }),
                              "Recommendation dismissed",
                            )
                          }
                        >
                          Dismiss
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
                {!recommendations.length && (
                  <p className="p-5 text-sm text-muted-foreground">
                    No recommendations awaiting review.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </>
      )}
      {trackingToken && (
        <Card className="mt-6">
          <CardContent className="p-5">
            <h2 className="font-semibold">Customer delivery tracking</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Share this expiring signed link only with the intended recipient.
              It reveals status, ETA and location when shared by the driver.
            </p>
            <a
              href={"/track/" + encodeURIComponent(trackingToken)}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
              className="mt-3 block break-all text-sm font-medium text-primary underline"
            >
              {typeof window !== "undefined" ? window.location.origin : ""}
              {"/track/" + trackingToken}
            </a>
          </CardContent>
        </Card>
      )}
    </AppShell>
  );
}
function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-5">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className="mt-2 font-display text-2xl font-semibold">{value}</p>
      </CardContent>
    </Card>
  );
}
