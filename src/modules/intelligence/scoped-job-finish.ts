/**
 * Legacy generic worker completion. A single filtered UPDATE is the job's
 * compare-and-set boundary. Never call the old unscoped completion RPC here.
 * The run projection is separate and may need reconciliation after settlement.
 */
export type ScopedJobFinish = {
 tenantId: string;
 productKey: string;
 jobId: string;
 attempts: number;
 success: boolean;
 result: Record<string, unknown>;
 providerKey?: string | null;
 model?: string | null;
 error?: string | null;
 waitingReview: boolean;
};

export async function finishScopedIntelligenceJob(
 db: any, workerKey: string, input: ScopedJobFinish, now = new Date(),
) {
 if (!workerKey || !Number.isSafeInteger(input.attempts) || input.attempts < 1 ||
     input.attempts > 2147483647 || !Number.isFinite(now.getTime())) {
  return { outcome: "refused" as const };
 }
 const stamp = now.toISOString();
 const status = input.success ? (input.waitingReview ? "waiting_review" : "completed")
  : input.attempts >= 5 ? "failed" : "queued";
 const changes = input.success ? {
  status, result: input.result, provider_key: input.providerKey ?? null, model: input.model ?? null,
  completed_at: status === "completed" ? stamp : null, locked_at: null, last_error: null, updated_at: stamp,
 } : {
  status, locked_at: null, last_error: (input.error ?? "intelligence job failed").slice(0, 2000),
  updated_at: stamp, completed_at: status === "failed" ? stamp : null,
  ...(status === "queued" ? { next_attempt_at: new Date(now.getTime() + 2 ** Math.min(input.attempts, 8) * 60000).toISOString() } : {}),
 };
 // Predicates are part of the write, not a preceding SELECT. A different
 // tenant/product, worker, reclaimed attempt or expired lock cannot settle it.
 let settlement;
 try {
  settlement = await db.from("intelligence_jobs").update(changes)
  .eq("id", input.jobId).eq("tenant_id", input.tenantId).eq("product_key", input.productKey)
  .eq("status", "processing").eq("worker_key_id", workerKey).eq("attempts", input.attempts)
  .gt("locked_at", new Date(now.getTime() - 600000).toISOString())
  .select("subject_type,subject_id,job_type,status").maybeSingle();
 } catch {
  return { outcome: "unavailable" as const };
 }
 if (settlement.error) return { outcome: "unavailable" as const };
 if (!settlement.data) return { outcome: "refused" as const };
 const job = settlement.data;
 // A retry is not a terminal run failure. Only project a settled agent job
 // to the matching product and tenant, without reopening a cancelled run.
 if (status !== "queued" && job.subject_type === "ai_agent_run" && job.job_type === "agent.run") {
  try {
   const projection = await db.from("ai_agent_runs").update({
    status, result: input.success ? input.result : {},
    provider_key: input.providerKey ?? null, model: input.model ?? null,
    completed_at: status === "completed" || status === "failed" ? stamp : null, updated_at: stamp,
   }).eq("id", job.subject_id).eq("tenant_id", input.tenantId).eq("product_key", input.productKey)
    .in("status", input.success ? ["queued", "running", "waiting_review", "completed"] : ["queued", "running", "waiting_review"])
    .select("id").maybeSingle();
   if (projection.error || !projection.data) return { outcome: "reconciliation_required" as const, status };
  } catch {
   return { outcome: "reconciliation_required" as const, status };
  }
 }
 return { outcome: "settled" as const, status };
}
