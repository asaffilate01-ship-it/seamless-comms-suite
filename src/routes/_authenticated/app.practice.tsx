import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { AppShell, StatusBadge } from "@/components/app/shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useTenant } from "@/hooks/useTenant";
import { getTenantControlPlane } from "@/lib/control-plane.functions";
import {
  completePracticePhase,
  createManagedPracticeEngagement,
  createPracticeDocumentRequest,
  createPracticeProposal,
  createPracticeSignatureRequest,
  createPracticeSubmission,
  getPracticeDeliveryWorkspace,
  issuePracticeProposal,
  recordPracticeTime,
  reviewPracticeDocumentRequest,
  approvePracticeSubmission,
  savePracticeRecurringWork,
  savePracticeTemplate,
} from "@/modules/practice-delivery/functions";
import { BriefcaseBusiness, Clock3, FileSignature, RefreshCw, Repeat2 } from "lucide-react";
import { toast } from "sonner";
import { RequestFiles } from "@/modules/practice-delivery/request-files";
import { PracticeSectionLinks } from "@/modules/practice-delivery/workspace-ui";
import { practiceProducts, practiceDate, humanStatus, requestReviewActions } from "@/modules/practice-delivery/presentation";

export const Route = createFileRoute("/_authenticated/app/practice")({
  component: PracticeWorkspace,
  head: () => ({
    meta: [{ title: "Practice Operations — Omniqora" }, { name: "robots", content: "noindex" }],
  }),
});

function PracticeWorkspace() {
  const tenantId = useTenant().tenantId ?? "";
  return <TenantPractice key={tenantId} tenantId={tenantId} />;
}
function TenantPractice({ tenantId }: { tenantId: string }) {
  const tenantFn = useServerFn(getTenantControlPlane),
    getFn = useServerFn(getPracticeDeliveryWorkspace),
    templateFn = useServerFn(savePracticeTemplate),
    jobFn = useServerFn(createManagedPracticeEngagement),
    requestFn = useServerFn(createPracticeDocumentRequest),
    timeFn = useServerFn(recordPracticeTime),
    proposalFn = useServerFn(createPracticeProposal),
    issueFn = useServerFn(issuePracticeProposal),
    signatureFn = useServerFn(createPracticeSignatureRequest),
    submissionFn = useServerFn(createPracticeSubmission),
    recurringFn = useServerFn(savePracticeRecurringWork),
    phaseFn = useServerFn(completePracticePhase),
    reviewFn = useServerFn(reviewPracticeDocumentRequest),
    approveFn = useServerFn(approvePracticeSubmission);
  const cache=useQueryClient();
  const actionLock=useRef(false);
  const tenant = useQuery({
    queryKey: ["practice-tenant", tenantId],
    queryFn: () => tenantFn({ data: { tenantId } }),
    enabled: !!tenantId,
    retry: false,
  });
  const products = (tenant.data?.products ?? [])
    .filter((p) => p.status === "active" && practiceProducts.some(key=>key===p.product_key))
    .map((p) => p.product_key);
  const [selected, setSelected] = useState("");
  const productKey = products.includes(selected) ? selected : "";
  const [clientId, setClient] = useState(""),
    [templateId, setTemplate] = useState(""),
    [jobId, setJob] = useState(""),
    [proposalId, setProposal] = useState("");
  const [nextPeriodStart, setStart] = useState(""),
    [recurrence, setRecurrence] = useState<"monthly" | "quarterly" | "annual">("annual");
  const [cost, setCost] = useState(""),
    [charge, setCharge] = useState(""),
    [pending, setPending] = useState(false);
  const validAmount = (value: string) => /^\d+$/.test(value) && Number(value) <= 100000000;
  function clearWork() {
    setJob("");
    setProposal("");
    setStart("");
    setCost("");
    setCharge("");
    setProposalRef("PROP-" + Date.now());
    setRequestTitle("Bank statements and records");
    setMinutes("30");
    setPeriodKey(String(new Date().getUTCFullYear()));
    setRecurrence("annual");
  }
  const q = useQuery({
    queryKey: ["practice-delivery", tenantId, productKey],
    queryFn: () => getFn({ data: { tenantId, productKey } }),
    enabled: !!tenantId && !!productKey,
    retry: false,
  });
  const [templateKey, setTemplateKey] = useState("annual-accounts"),
    [templateName, setTemplateName] = useState("Annual Accounts"),
    [fee, setFee] = useState("0");
  const [periodKey, setPeriodKey] = useState(String(new Date().getUTCFullYear())),
    [requestTitle, setRequestTitle] = useState("Bank statements and records");
  const [minutes, setMinutes] = useState("30"),
    [proposalRef, setProposalRef] = useState("PROP-" + Date.now());
  async function run(fn: () => Promise<unknown>, msg: string) {
    if (actionLock.current || !q.isSuccess || !productKey || !mayWrite) return;
    actionLock.current=true;
    setPending(true);
    try {
      await fn();
      toast.success(msg);
      await q.refetch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      actionLock.current=false;
      setPending(false);
    }
  }
  const mayWrite=["owner","admin","agent","platform_admin"].includes(q.data?.role??"");
  const mayAdmin=["owner","admin","platform_admin"].includes(q.data?.role??"");
  const [requestFilter,setRequestFilter]=useState("action");
  const clients = (q.data?.clients ?? []).filter((r: any) => r.status === "active"),
    templates = (q.data?.templates ?? []).filter((r: any) => r.status === "active");
  const client = clients.find((r: any) => r.id === clientId),
    template = templates.find((r: any) => r.id === templateId);
  const jobs = (q.data?.engagements ?? []).filter(
    (r: any) => client && r.client_id === client.id && (!template || r.template_id === template.id),
  );
  const proposals = (q.data?.proposals ?? []).filter(
    (r: any) =>
      client &&
      r.client_id === client.id &&
      (!template || r.template_id === template.id) &&
      (!jobId || r.engagement_id === jobId),
  );
  const engagement = jobs.find((r: any) => r.id === jobId),
    proposal = proposals.find((r: any) => r.id === proposalId);
  function picker(
    label: string,
    value: string,
    rows: any[],
    change: (id: string) => void,
    describe: (row: any) => string,
  ) {
    return (
      <label className="grid min-w-0 gap-1 text-sm font-medium">
        {label}
        <select
          className="h-10 w-full min-w-0 rounded-md border bg-background px-2"
          value={value}
          disabled={pending || !rows.length}
          onChange={(e) => change(e.target.value)}
        >
          <option value="">
            {rows.length ? "Choose " + label.toLowerCase() : "None available"}
          </option>
          {rows.map((r) => (
            <option value={r.id} key={r.id}>
              {describe(r)}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const phases = (q.data?.phases ?? []).filter((p: any) => p.engagement_id === engagement?.id);
  const scopedRequests=(q.data?.requests??[]).filter((r:any)=>r.client_id===client?.id&&(!engagement||r.engagement_id===engagement.id));
  const reviewRequests=scopedRequests.filter((r:any)=>requestFilter==="all"|| (requestFilter==="action"?["submitted","rejected","outstanding"].includes(r.status):r.status===requestFilter));
  const nextSteps=[["practice-documents","Document review"],["practice-jobs","Jobs & recurring work"],["practice-templates","Templates"],["practice-time","Time & WIP"],["practice-proposals","Proposals"],["practice-submissions","Submission review"]] as const;
  return (
    <AppShell
      title="Practice Operations"
      subtitle="Client delivery, recurring work, requests, time/WIP, proposals, e-sign tracking and authority submissions."
      actions={
        <>
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => (productKey ? q.refetch() : tenant.refetch())}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
          <Button size="sm" variant="outline" asChild>
            <Link to="/practice-portal">Client portal</Link>
          </Button>
        </>
      }
    >
      <Card>
        <CardContent className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
          <div className="sm:col-span-2 xl:col-span-3"><h2 className="font-semibold">Work scope</h2><p className="text-sm text-muted-foreground">Select an active Practice-enabled product, then a client and optional job.</p></div>
          {picker(
            "Product",
            productKey,
            products.map((id) => ({ id })),
            (id) => {
              setSelected(id);
              setClient("");
              setTemplate("");
              clearWork();
              setFee("0");
              setTemplateName("Annual Accounts");
              setTemplateKey("annual-accounts");
            },
            (r) => r.id,
          )}
          {picker(
            "Client",
            clientId,
            clients,
            (id) => {
              setClient(id);
              clearWork();
            },
            (r) => r.display_name + " · " + r.client_ref,
          )}
          {picker(
            "Template",
            templateId,
            templates,
            (id) => {
              setTemplate(id);
              clearWork();
              setFee(String(templates.find((t: any) => t.id === id)?.base_fee_minor ?? 0));
            },
            (r) => r.name + " · v" + r.version,
          )}
          {picker(
            "Job",
            jobId,
            jobs,
            (id) => {
              setJob(id);
              setProposal("");
            },
            (r) => r.engagement_type + " · " + (r.period_key || r.id),
          )}
          {picker(
            "Proposal",
            proposalId,
            proposals,
            setProposal,
            (r) => r.proposal_ref + " · " + r.status,
          )}
        </CardContent>
      </Card>
      <p className="mt-3 text-sm text-muted-foreground" role="status">
        {tenant.isError || q.isError
          ? "Unable to load this workspace. Check access and refresh."
          : tenant.isLoading || q.isLoading
            ? "Loading workspace…"
            : !products.length
              ? "No active Practice products assigned. Contact a workspace owner to complete onboarding."
              : !productKey
                ? "Select a product to begin."
                : !clients.length
                  ? "No active clients in this product."
                  : !client
                    ? "Select a client to manage their work."
                    : pending
                      ? "Saving…"
                      : ""}
      </p>
      {productKey && q.isSuccess && (
        <fieldset disabled={pending} className="min-w-0">
          {!mayWrite&&<p className="rounded-lg border bg-muted p-3 text-sm" role="status">Read-only workspace access. You can review information and attachments, but cannot change work.</p>}
          <div className="mt-4"><PracticeSectionLinks label="Practice workspace sections" sections={nextSteps}/></div>
          <div className="mt-6 grid gap-4 md:grid-cols-5">
            <Metric icon={BriefcaseBusiness} label="Clients" value={q.data?.clients?.length ?? 0} />
            <Metric icon={Repeat2} label="Jobs" value={q.data?.engagements?.length ?? 0} />
            <Metric icon={Clock3} label="Time entries" value={q.data?.time?.length ?? 0} />
            <Metric icon={FileSignature} label="Proposals" value={q.data?.proposals?.length ?? 0} />
            <Metric
              icon={FileSignature}
              label="Submissions"
              value={q.data?.submissions?.length ?? 0}
            />
          </div>
          <Card id="practice-documents" className="mt-6 scroll-mt-4">
            <CardContent className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Document review</h2><p className="text-sm text-muted-foreground">{client?scopedRequests.filter((r:any)=>r.status==="submitted").length+" submitted for review":"Choose a client to see their requests."}</p></div>
                <label className="grid gap-1 text-sm font-medium">Filter requests<select className="min-h-10 rounded-md border bg-background px-3" value={requestFilter} onChange={e=>setRequestFilter(e.target.value)}><option value="action">Action needed</option><option value="submitted">Submitted</option><option value="all">All statuses</option></select></label></div>
              <div className="mt-4 space-y-3">{reviewRequests.length===0?<p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">{client?"No requests match this filter.":"Select a client above."}</p>:reviewRequests.map((r:any)=><div key={r.id} className="rounded-lg border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h3 className="break-words font-medium">{r.title}</h3><p className="text-xs text-muted-foreground">Due: {practiceDate(r.due_at)}</p></div><StatusBadge status={r.status}/></div>
                {r.response_note&&<p className="mt-2 whitespace-pre-wrap break-words text-sm">{r.response_note}</p>}
                <RequestFiles requestId={r.id} scope={tenantId+":"+productKey+":"+clientId}/>
                {mayWrite&&requestReviewActions(r.status).length>0&&<div className="mt-3 flex flex-wrap gap-2">{requestReviewActions(r.status).map(decision=><Button key={decision} size="sm" variant={decision==="accepted"?"default":"outline"} onClick={()=>run(async()=>{await reviewFn({data:{tenantId,requestId:r.id,expectedStatus:r.status,decision}});await cache.invalidateQueries({queryKey:["practice-request-files",tenantId+":"+productKey+":"+clientId,r.id]});},"Request "+humanStatus(decision).toLowerCase())}>{decision==="accepted"?"Accept records":decision==="rejected"?"Request correction":"Waive request"}</Button>)}</div>}</div>)}</div>
            </CardContent>
          </Card>
          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <Card id="practice-templates" className="scroll-mt-4">
              <CardContent className="p-5">
                <h2 className="font-semibold">Service template</h2>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <label className="block text-sm">
                    Template key
                    <Input value={templateKey} onChange={(e) => setTemplateKey(e.target.value)} />
                  </label>
                  <label className="block text-sm">
                    Template name
                    <Input value={templateName} onChange={(e) => setTemplateName(e.target.value)} />
                  </label>
                </div>
                <label className="block text-sm">
                  Template and proposal fee (pence)
                  <Input
                    className="mt-2"
                    type="number"
                    value={fee}
                    onChange={(e) => setFee(e.target.value)}
                  />
                </label>
                <Button
                  className="mt-3"
                  disabled={!mayAdmin || !validAmount(fee)}
                  onClick={() =>
                    run(
                      () =>
                        templateFn({
                          data: {
                            tenantId,
                            productKey,
                            templateKey,
                            name: templateName,
                            serviceFamily: "accounting",
                            currency: "GBP",
                            baseFeeMinor: Number(fee) || 0,
                            unitFeeMinor: 0,
                            recurrence: "annual",
                            phases: [
                              { title: "Collect records", budgetMinutes: 60 },
                              { title: "Prepare", budgetMinutes: 240 },
                              { title: "Review", budgetMinutes: 60 },
                              { title: "Submit/complete", budgetMinutes: 30 },
                            ],
                            terms: "Subject to engagement terms",
                          },
                        }),
                      "Template saved",
                    )
                  }
                >
                  Save template
                </Button>
              </CardContent>
            </Card>
            <Card id="practice-jobs" className="scroll-mt-4">
              <CardContent className="p-5">
                <h2 className="font-semibold">Create managed job</h2>
                <label className="block text-sm">
                  Accounting period
                  <Input
                    className="mt-3"
                    value={periodKey}
                    onChange={(e) => setPeriodKey(e.target.value)}
                  />
                </label>
                <Button
                  className="mt-3"
                  disabled={!mayWrite || !client || !template}
                  onClick={() =>
                    run(
                      () =>
                        jobFn({
                          data: {
                            tenantId,
                            productKey,
                            clientId: client.id,
                            templateId: template.id,
                            periodKey,
                            periodStart: null,
                            periodEnd: null,
                            internalDueAt: null,
                            externalDueAt: null,
                            ownerUserId: null,
                          },
                        }),
                      "Managed engagement created",
                    )
                  }
                >
                  Create selected job
                </Button>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <label className="text-sm">
                    Repeat
                    <select
                      className="block h-10 w-full rounded-md border bg-background"
                      value={recurrence}
                      onChange={(e) => setRecurrence(e.target.value as typeof recurrence)}
                    >
                      <option value="monthly">Monthly</option>
                      <option value="quarterly">Quarterly</option>
                      <option value="annual">Annually</option>
                    </select>
                  </label>
                  <label className="text-sm">
                    Next period starts
                    <Input
                      type="date"
                      value={nextPeriodStart}
                      onChange={(e) => setStart(e.target.value)}
                    />
                  </label>
                </div>
                <Button
                  className="mt-3"
                  variant="outline"
                  disabled={!mayAdmin || !client || !template || !nextPeriodStart}
                  onClick={() =>
                    run(
                      () =>
                        recurringFn({
                          data: {
                            tenantId,
                            productKey,
                            clientId: client.id,
                            templateId: template.id,
                            recurrence,
                            nextPeriodStart,
                          },
                        }),
                      "Recurring work saved",
                    )
                  }
                >
                  Save recurring work
                </Button>
                {(q.data?.recurring ?? [])
                  .filter((r: any) => r.client_id === client?.id && r.template_id === template?.id)
                  .map((r: any) => (
                    <p className="mt-2 text-sm" key={r.id}>
                      {r.recurrence} · {r.next_period_start} · {r.status}
                    </p>
                  ))}
                <div className="mt-4 space-y-2">
                  {jobs.slice(0, 8).map((x: any) => (
                    <div key={x.id} className="flex justify-between rounded-lg border p-3 text-sm">
                      <div>
                        <b>{x.engagement_type}</b>
                        <p className="text-xs text-muted-foreground">
                          {x.period_key || "Ad hoc"} · v{x.work_version}
                        </p>
                      </div>
                      <StatusBadge status={x.status} />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <h2 className="font-semibold">Client request & phases</h2>
                <label className="block text-sm">
                  Request title
                  <Input
                    className="mt-3"
                    value={requestTitle}
                    onChange={(e) => setRequestTitle(e.target.value)}
                  />
                </label>
                <Button
                  className="mt-3"
                  disabled={!mayWrite || !client || !engagement}
                  onClick={() =>
                    run(
                      () =>
                        requestFn({
                          data: {
                            tenantId,
                            productKey,
                            clientId: client.id,
                            engagementId: engagement.id,
                            requestKey: "records-" + Date.now(),
                            title: requestTitle,
                            description: null,
                            dueAt: null,
                          },
                        }),
                      "Client document request created",
                    )
                  }
                >
                  Request records
                </Button>
                <div className="mt-4 space-y-2">
                  {phases.map((p: any) => (
                    <div
                      key={p.id}
                      className="flex justify-between rounded-lg bg-muted p-3 text-sm"
                    >
                      <span>
                        {p.position + 1}. {p.title}
                      </span>
                      {p.status === "open" && mayWrite ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            run(
                              () =>
                                phaseFn({
                                  data: {
                                    tenantId,
                                    phaseId: p.id,
                                    expectedVersion: engagement.work_version,
                                  },
                                }),
                              "Phase completed",
                            )
                          }
                        >
                          Complete
                        </Button>
                      ) : (
                        <StatusBadge status={p.status} />
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
            <Card id="practice-time" className="scroll-mt-4">
              <CardContent className="p-5">
                <h2 className="font-semibold">Time / WIP</h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label>
                    Hourly cost (pence)
                    <Input
                      type="number"
                      min="0"
                      value={cost}
                      onChange={(e) => setCost(e.target.value)}
                    />
                  </label>
                  <label>
                    Hourly charge (pence)
                    <Input
                      type="number"
                      min="0"
                      value={charge}
                      onChange={(e) => setCharge(e.target.value)}
                    />
                  </label>
                </div>
                <label className="block text-sm">
                  Minutes
                  <Input
                    className="mt-3"
                    type="number"
                    value={minutes}
                    onChange={(e) => setMinutes(e.target.value)}
                  />
                </label>
                <Button
                  className="mt-3"
                  disabled={
                    !mayWrite || !engagement ||
                    !validAmount(cost) ||
                    !validAmount(charge) ||
                    !Number.isInteger(Number(minutes)) ||
                    Number(minutes) < 1 ||
                    Number(minutes) > 1440
                  }
                  onClick={() =>
                    run(
                      () =>
                        timeFn({
                          data: {
                            tenantId,
                            productKey,
                            engagementId: engagement.id,
                            workDate: new Date().toISOString().slice(0, 10),
                            minutes: Number(minutes) || 1,
                            costRateMinor: Number(cost),
                            chargeRateMinor: Number(charge),
                            description: "Practice work",
                            billable: true,
                          },
                        }),
                      "Time recorded",
                    )
                  }
                >
                  Record time
                </Button>
                <p className="mt-3 text-xs text-muted-foreground">
                  WIP/cost/charge reporting is operational only; it does not recognise accounting
                  revenue.
                </p>
              </CardContent>
            </Card>
            <Card id="practice-proposals" className="scroll-mt-4">
              <CardContent className="p-5">
                <h2 className="font-semibold">Proposal & e-sign</h2>
                <label className="block text-sm">
                  Proposal reference
                  <Input
                    className="mt-3"
                    value={proposalRef}
                    onChange={(e) => setProposalRef(e.target.value)}
                  />
                </label>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    disabled={
                      !mayWrite || !client || !template || !validAmount(fee) || template.currency !== "GBP"
                    }
                    onClick={() =>
                      run(
                        () =>
                          proposalFn({
                            data: {
                              tenantId,
                              productKey,
                              clientId: client.id,
                              engagementId: engagement?.id ?? null,
                              templateId: template.id,
                              proposalRef,
                              totalMinor: Number(fee) || 0,
                              currency: "GBP",
                              terms: "Practice engagement proposal",
                              validUntil: new Date(Date.now() + 30 * 86400000).toISOString(),
                              serviceSnapshot: {
                                templateKey: template.template_key,
                                version: template.version,
                              },
                              feeSnapshot: [],
                            },
                          }),
                        "Proposal created",
                      )
                    }
                  >
                    Create
                  </Button>
                  {mayAdmin && proposal && ["draft", "review", "approved"].includes(proposal.status) && (
                    <Button
                      variant="outline"
                      onClick={() =>
                        run(
                          () => issueFn({ data: { tenantId, proposalId: proposal.id } }),
                          "Proposal issued",
                        )
                      }
                    >
                      Issue
                    </Button>
                  )}
                  {mayAdmin && proposal?.status === "issued" && client && (
                    <Button
                      variant="outline"
                      onClick={() =>
                        run(
                          () =>
                            signatureFn({
                              data: {
                                tenantId,
                                productKey,
                                clientId: client.id,
                                proposalId: proposal.id,
                                documentId: null,
                                signerRef: "client-owner",
                                signerName: client.display_name,
                                signerEmail: null,
                                providerKey: null,
                              },
                            }),
                          "Internal signature request prepared — provider not connected",
                        )
                      }
                    >
                      Prepare signature
                    </Button>
                  )}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  Issued/approved is internal. Only a provider callback can mark an e-sign request
                  signed.
                </p>
              </CardContent>
            </Card>
            <Card id="practice-submissions" className="scroll-mt-4">
              <CardContent className="p-5">
                <h2 className="font-semibold">Authority submission</h2>
                <Button
                  className="mt-3"
                  disabled={!mayWrite || !client || !engagement}
                  onClick={() =>
                    run(
                      () =>
                        submissionFn({
                          data: {
                            tenantId,
                            productKey,
                            clientId: client.id,
                            engagementId: engagement?.id ?? null,
                            deadlineId: null,
                            submissionType: "generic-filing",
                            authority: "Authority to be confirmed",
                            providerKey: null,
                            payloadRef: null,
                          },
                        }),
                      "Submission prepared for internal review",
                    )
                  }
                >
                  Prepare submission
                </Button>
                <div className="mt-4 flex flex-wrap gap-2">
                  {(q.data?.submissions ?? [])
                    .filter((x: any) => x.client_id === client?.id)
                    .slice(0, 8)
                    .map((x: any) => (
                      <div key={x.id} className="flex w-full flex-wrap items-center justify-between gap-2 rounded-md border p-3"><div className="min-w-0"><p className="break-words text-sm font-medium">{x.submission_type}</p><Badge variant="outline">{humanStatus(x.status)}</Badge></div>{mayAdmin&&x.status==="review"&&<Button variant="outline" size="sm" onClick={()=>run(()=>approveFn({data:{tenantId,submissionId:x.id}}),"Internal submission approved")}>Approve internally</Button>}</div>
                    ))}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  Approval does not file anything. Provider setup and verified evidence are required before external submission.
                </p>
              </CardContent>
            </Card>
          </div>
        </fieldset>
      )}
    </AppShell>
  );
}
function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof BriefcaseBusiness;
  label: string;
  value: number;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center justify-between text-xs uppercase tracking-wide text-muted-foreground">
          <span>{label}</span>
          <Icon className="h-4 w-4" />
        </div>
        <div className="mt-2 font-display text-2xl font-semibold">{value}</div>
      </CardContent>
    </Card>
  );
}
