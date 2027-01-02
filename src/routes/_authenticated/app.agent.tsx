import { supabase } from "@/integrations/supabase/client";
import {
  nextSteps,
  canSaveProgress,
  saveProgress,
  readProgress,
  reviewProgress,
  type ProgressDraft,
} from "@/modules/dispatch/next-step";
/* eslint-disable @typescript-eslint/no-explicit-any -- Fleetora data is typed at API/SQL boundary. */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AppShell } from "@/components/app/shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTenant } from "@/hooks/useTenant";
import { listDispatch } from "@/modules/dispatch/functions";
import {
  listMyAgentJobs,
  progressAgentJob,
  shareAgentLocation,
  attestAgentDelivery,
  linkAgentToUser,
} from "@/modules/dispatch/agent-portal.functions";
import { MapPin, ShieldCheck, Truck } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/app/agent")({
  component: FieldAgentWorkspace,
  head: () => ({
    meta: [
      { title: "Field Agent · Omniqora" },
      { name: "robots", content: "noindex" },
    ],
  }),
});
type AgentJob = {
  assigned_agent_id?: string | null;
  attested?: boolean;
  id: string;
  product_key: string;
  job_type: string;
  status: string;
  priority: string;
  external_ref?: string | null;
  scheduled_at?: string | null;
  stops?: Array<{
    id: string;
    position: number;
    stop_kind: string;
    address?: string | null;
    latitude: number;
    longitude: number;
    instructions?: string | null;
  }>;
};
function FieldAgentWorkspace() {
  const tenant = useTenant();
  const [actor, setActor] = useState("");
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) =>
      setActor(session?.user.id ?? ""),
    );
    return () => subscription.unsubscribe();
  }, []);
  return actor ? (
    <AgentDesk key={actor + tenant.tenantId} actor={actor} tenant={tenant} />
  ) : (
    <p role="status" className="p-6">
      Checking your driver account…
    </p>
  );
}
function AgentDesk({
  actor,
  tenant,
}: {
  actor: string;
  tenant: ReturnType<typeof useTenant>;
}) {
  const tenantId = tenant.tenantId ?? "";
  const storageKey = "oq.field.v1." + actor + "." + tenantId;
  const [drafts, setDrafts] = useState<ProgressDraft[]>([]);
  const active = useRef(false);
  const sending = useRef(false);
  useEffect(() => {
    active.current = true;
    try {
      const restored = readProgress(sessionStorage.getItem(storageKey));
      setDrafts(restored);
      if (restored.length)
        sessionStorage.setItem(storageKey, JSON.stringify(restored));
      else sessionStorage.removeItem(storageKey);
    } catch {
      /* Storage may be unavailable. */
    }
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || session?.user.id !== actor) {
        active.current = false;
        try {
          sessionStorage.removeItem(storageKey);
        } catch {
          /* No persistent fallback. */
        }
      }
    });
    return () => {
      active.current = false;
      subscription.unsubscribe();
    };
  }, [actor, storageKey]);
  function persist(next: ProgressDraft[]) {
    const raw = JSON.stringify(next);
    if (raw.length > 64000) {
      toast.error("Review your existing updates first.");
      return;
    }
    try {
      if (next.length) sessionStorage.setItem(storageKey, raw);
      else sessionStorage.removeItem(storageKey);
      setDrafts(next);
    } catch {
      toast.error(
        "This tab cannot save changes. Keep it open and refresh when online.",
      );
    }
  }
  useEffect(() => {
    if (!drafts.length) return;
    const timer = window.setTimeout(
      () => {
        if (!active.current) return;
        const fresh = readProgress(JSON.stringify(drafts));
        if (fresh.length !== drafts.length) {
          setDrafts(fresh);
          try {
            if (fresh.length)
              sessionStorage.setItem(storageKey, JSON.stringify(fresh));
            else sessionStorage.removeItem(storageKey);
          } catch {
            /* Expired drafts cannot be submitted. */
          }
          toast.error(
            "An unsent update expired. Check your current assignment.",
          );
        }
      },
      Math.max(
        0,
        Math.min(...drafts.map((d) => d.savedAt)) + 7200000 - Date.now(),
      ) + 10,
    );
    return () => window.clearTimeout(timer);
  }, [drafts, storageKey]);
  const [online, setOnline] = useState(true),
    [filter, setFilter] = useState("all"),
    [search, setSearch] = useState("");
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  const admin = ["owner", "admin", "platform_admin"].includes(
    tenant.role ?? "",
  );
  const listFn = useServerFn(listMyAgentJobs),
    statusFn = useServerFn(progressAgentJob);
  const positionFn = useServerFn(shareAgentLocation),
    podFn = useServerFn(attestAgentDelivery);
  const linkFn = useServerFn(linkAgentToUser),
    allFn = useServerFn(listDispatch);
  const jobs = useQuery({
    queryKey: ["my-field-agent-jobs", tenantId, actor],
    enabled: !!tenantId,
    queryFn: () => listFn({ data: { tenantId } }),
    retry: false,
  });
  const all = useQuery({
    queryKey: ["admin-field-agents", tenantId, actor],
    enabled: !!tenantId && admin,
    queryFn: () => allFn({ data: { tenantId } }),
    retry: false,
  });
  const [busy, setBusy] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState("");
  const [userId, setUserId] = useState("");

  async function act(fn: () => Promise<unknown>, description: string) {
    if (!active.current || busy || sending.current || !navigator.onLine) return;
    sending.current = true;
    try {
      setBusy(true);
      await fn();
      await Promise.all([
        jobs.refetch(),
        admin ? all.refetch() : Promise.resolve(),
      ]);
      toast.success(description);
    } catch (e) {
      toast.error("Action not confirmed. Refresh before retrying.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  function discard(d: ProgressDraft) {
    persist(drafts.filter((x) => x.jobId !== d.jobId));
  }
  async function sendDraft(d: ProgressDraft) {
    if (!active.current || sending.current || !navigator.onLine) return;
    sending.current = true;
    setBusy(true);
    try {
      const check = await jobs.refetch({
        cancelRefetch: true,
        throwOnError: true,
      });
      if (!check.isSuccess || !active.current || !navigator.onLine) return;
      const latest = (check.data?.jobs as AgentJob[] | undefined)?.find(
        (j) => j.id === d.jobId,
      );
      const decision = reviewProgress(d, latest);
      if (decision === "conflict") {
        toast.error(
          "This update expired or the assignment changed. Review the job and discard the draft.",
        );
        return;
      }
      if (decision === "ready") {
        await statusFn({
          data: {
            tenantId,
            jobId: d.jobId,
            status: d.status,
            expectedActor: actor,
          },
        });
      }
      if (!active.current) return;
      discard(d);
      toast.success(
        decision === "confirmed" ? "Already confirmed" : "Progress sent",
      );
      void jobs.refetch();
    } catch {
      toast.error("Could not confirm this update. Your draft is still here.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  function shareGps(jobId: string) {
    if (!navigator.geolocation) {
      toast.error("Location not supported on this device");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords, timestamp }) => {
        void act(
          () =>
            positionFn({
              data: {
                tenantId,
                jobId,
                latitude: coords.latitude,
                longitude: coords.longitude,
                accuracy: coords.accuracy,
                observedAt: new Date(timestamp).toISOString(),
              },
            }),
          "One location update shared",
        );
      },
      () => toast.error("Location was not shared"),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 },
    );
  }
  const rows = (jobs.data?.jobs ?? []) as AgentJob[];
  const visible = rows.filter(
    (j) =>
      (filter === "all" ||
        (filter === "new"
          ? j.status === "assigned"
          : j.status !== "assigned")) &&
      [j.job_type, j.product_key, j.external_ref ?? j.id]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase().trim()),
  );
  return (
    <AppShell
      title="Field Agent"
      subtitle="Assigned jobs, route stops and manual GPS sharing."
    >
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">
          My active jobs {jobs.isSuccess && "(" + rows.length + ")"}
        </h2>
        <Button
          variant="outline"
          disabled={!online || jobs.isFetching}
          onClick={() => void jobs.refetch()}
        >
          Refresh
        </Button>
      </div>
      {tenant.error && (
        <p role="alert" className="mt-3 text-destructive">
          {tenant.error}
        </p>
      )}
      {jobs.error && (
        <p role="alert" className="mt-3 text-destructive">
          Field agent access unavailable. Check your connection and driver
          access, then refresh.
        </p>
      )}
      {!online ? (
        <p className="mt-3 rounded-lg border p-4" role="status">
          Offline · Save progress in this tab for up to two hours. Reconnect to
          review and send it. GPS, acceptance, collection and handover require a
          connection.
        </p>
      ) : (
        jobs.isFetching && <p role="status">Updating jobs…</p>
      )}
      {drafts.length > 0 && (
        <section
          aria-label="Unsent updates"
          className="mt-4 space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4"
        >
          <h2 className="font-semibold" role="status">
            {drafts.length} unsent {drafts.length === 1 ? "update" : "updates"}
          </h2>
          <p className="text-sm">
            Saved in this tab for two hours. Each send checks your current
            assignment first.
          </p>
          {drafts.map((d) => {
            const current = rows.find((j) => j.id === d.jobId);
            const state = reviewProgress(d, current);
            return (
              <div
                key={d.jobId}
                className="flex flex-wrap items-center justify-between gap-3 border-t pt-3"
              >
                <div className="min-w-0 text-sm [overflow-wrap:anywhere]">
                  <strong>{current?.external_ref || d.jobId.slice(-8)}</strong>{" "}
                  · {d.status.replace(/_/g, " ")}
                  <p>
                    {new Date(d.savedAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    ·{" "}
                    {state === "conflict"
                      ? "Check assignment or expiry"
                      : state === "confirmed"
                        ? "Already recorded"
                        : "Awaiting confirmation"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    className="min-h-11"
                    variant="outline"
                    disabled={busy}
                    onClick={() => discard(d)}
                  >
                    Discard
                  </Button>
                  <Button
                    className="min-h-11"
                    disabled={
                      busy ||
                      !online ||
                      jobs.isFetching ||
                      jobs.isError ||
                      state === "conflict"
                    }
                    onClick={() => void sendDraft(d)}
                  >
                    {state === "confirmed"
                      ? "Verify and clear"
                      : "Check and send"}
                  </Button>
                </div>
              </div>
            );
          })}
        </section>
      )}
      {rows.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap rounded-xl bg-muted p-1">
            {[
              ["all", "All"],
              ["new", "Assigned"],
              ["active", "In progress"],
            ].map(([id, label]) => (
              <button
                key={id}
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className="min-h-11 rounded-lg px-3 text-sm font-medium aria-pressed:bg-primary aria-pressed:text-primary-foreground"
              >
                {label}
              </button>
            ))}
          </div>
          <Input
            className="min-h-11 sm:max-w-xs"
            type="search"
            aria-label="Search jobs"
            placeholder="Search product, job or reference"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <span role="status" className="text-sm">
            {visible.length} shown
          </span>
        </div>
      )}
      <fieldset
        disabled={busy || jobs.isError || jobs.isFetching}
        className="min-w-0"
      >
        <div className="mt-4 grid gap-4 lg:grid-cols-2 [overflow-wrap:anywhere]">
          {visible.map((job) => (
            <JobPanel
              key={job.id}
              job={job}
              online={online}
              busy={busy || drafts.some((d) => d.jobId === job.id)}
              onStatus={(status) => {
                if (!navigator.onLine) {
                  const draft = saveProgress(job, status);
                  if (draft) persist([...drafts, draft]);
                  else toast.error("Reconnect before taking this action.");
                  return;
                }
                void act(
                  () =>
                    statusFn({
                      data: {
                        tenantId,
                        jobId: job.id,
                        expectedActor: actor,
                        status: status as
                          | "accepted"
                          | "en_route"
                          | "arrived"
                          | "in_progress"
                          | "collected"
                          | "en_route_dropoff"
                          | "arrived_dropoff"
                          | "completed"
                          | "failed",
                      },
                    }),
                  "Status updated",
                );
              }}
              onGps={() => shareGps(job.id)}
              onProof={(recipient, note) =>
                void act(
                  () =>
                    podFn({
                      data: { tenantId, jobId: job.id, recipient, note },
                    }),
                  "Driver attestation saved",
                )
              }
            />
          ))}
          {!jobs.isLoading && !jobs.error && rows.length === 0 && (
            <Card>
              <CardContent className="p-5 text-sm text-muted-foreground">
                No assigned work found. Your operator must link your account to
                a driver record and enable the Agent service.
              </CardContent>
            </Card>
          )}
        </div>
      </fieldset>
      {admin && (
        <Card className="mt-8">
          <CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">
              Administrator: link a driver account
            </h2>
            <p className="text-sm text-muted-foreground">
              Link a driver only when available for assignment. Enter an
              existing staff member's user UUID. Cross-tenant mappings are
              rejected.
            </p>
            <select
              aria-label="Driver agent"
              className="w-full rounded-md border bg-background p-2"
              value={selectedAgent}
              onChange={(e) => setSelectedAgent(e.target.value)}
            >
              <option value="">Select driver</option>
              {(all.data?.agents ?? [])
                .filter(
                  (a: any) =>
                    !a.linked && ["available", "offline"].includes(a.status),
                )
                .map((a: any) => (
                  <option value={a.id} key={a.id}>
                    {a.name} · {a.product_key}
                  </option>
                ))}
            </select>
            <Input
              aria-label="Existing tenant member UUID"
              placeholder="Existing tenant member UUID"
              value={userId}
              onChange={(e) => setUserId(e.target.value.trim())}
            />
            <Button
              disabled={!online || !selectedAgent || !userId || busy}
              onClick={() =>
                void act(
                  () =>
                    linkFn({
                      data: { tenantId, agentId: selectedAgent, userId },
                    }),
                  "Driver linked",
                )
              }
            >
              Link account
            </Button>
          </CardContent>
        </Card>
      )}
      <p className="mt-6 flex items-start gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        Tap Share GPS once to share a location. There is no background tracking.
        Delivery confirmation is a driver attestation, not a verified recipient
        signature, PIN or photograph.
      </p>
    </AppShell>
  );
}

function JobPanel({
  job,
  online,
  busy,
  onStatus,
  onGps,
  onProof,
}: {
  job: AgentJob;
  online: boolean;
  busy: boolean;
  onStatus: (status: string) => void;
  onGps: () => void;
  onProof: (recipient: string, note: string) => void;
}) {
  const [recipient, setRecipient] = useState(""),
    [note, setNote] = useState("");
  const hasDropoff = (job.stops ?? []).some((s) => s.stop_kind === "dropoff");
  const eligibleProof = hasDropoff
    ? job.status === "arrived_dropoff"
    : ["arrived", "in_progress"].includes(job.status);
  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold">{job.job_type.replace(/_/g, " ")}</h3>
            <p className="text-xs text-muted-foreground">
              {job.product_key} · {job.external_ref ?? job.id}
            </p>
          </div>
          <span className="rounded-full border px-3 py-1 text-sm">
            {job.status.replace(/_/g, " ")}
          </span>
        </div>
        <ol className="space-y-2">
          {(job.stops ?? [])
            .slice()
            .sort((a, b) => a.position - b.position)
            .map((s) => {
              const latitude = Number(s.latitude),
                longitude = Number(s.longitude);
              const url =
                "https://www.openstreetmap.org/?mlat=" +
                encodeURIComponent(String(latitude)) +
                "&mlon=" +
                encodeURIComponent(String(longitude));
              return (
                <li key={s.id} className="rounded-md bg-muted/50 p-3 text-sm">
                  <b>
                    {s.position + 1}. {s.stop_kind.replace(/_/g, " ")}
                  </b>{" "}
                  · {s.address || "Coordinates available"}
                  {s.instructions && (
                    <p className="mt-1 text-muted-foreground">
                      {s.instructions}
                    </p>
                  )}
                  {s.latitude != null &&
                    s.longitude != null &&
                    Math.abs(latitude) <= 90 &&
                    Math.abs(longitude) <= 180 && (
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        referrerPolicy="no-referrer"
                        className="mt-2 inline-flex min-h-11 items-center gap-1 text-primary underline"
                      >
                        <MapPin className="h-4 w-4" />
                        Open navigation map
                      </a>
                    )}
                </li>
              );
            })}
        </ol>
        <div className="flex flex-wrap gap-2">
          {nextSteps(job).map((status) => (
            <Button
              key={status}
              size="sm"
              className="min-h-11"
              disabled={busy || (!online && !canSaveProgress(status))}
              onClick={() => onStatus(status)}
            >
              {!online && canSaveProgress(status) ? "Save offline · " : ""}
              {status.replace(/_/g, " ")}
            </Button>
          ))}
          <Button
            variant="outline"
            className="min-h-11"
            size="sm"
            onClick={onGps}
            disabled={busy || !online}
          >
            <Truck className="mr-2 h-4 w-4" />
            Share GPS once
          </Button>
        </div>
        {job.attested && (
          <p className="text-sm">
            Driver attestation saved. Recipient verification is separate.
          </p>
        )}
        {online && eligibleProof && !job.attested && (
          <div className="space-y-2 border-t pt-3">
            <p className="font-medium text-sm">Driver delivery attestation</p>
            <Input
              aria-label="Recipient name"
              placeholder="Recipient name"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
            />
            <Input
              aria-label="Optional note"
              placeholder="Optional handover note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <Button
              size="sm"
              variant="outline"
              disabled={busy || recipient.trim().length < 2}
              onClick={() => onProof(recipient.trim(), note)}
            >
              Record attestation
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
