// The database independently enforces these steps. A driver note is not recipient verification.
export function nextSteps(job: {
  status: string;
  attested?: boolean;
  stops?: Array<{ stop_kind: string }>;
}): string[] {
  const delivery = job.stops?.some((s) => s.stop_kind === "dropoff");
  switch (job.status) {
    case "assigned":
      return ["accepted"];
    case "accepted":
      return ["en_route"];
    case "en_route":
      return ["arrived"];
    case "arrived":
      return delivery ? ["in_progress", "collected"] : ["in_progress"];
    case "in_progress":
      return delivery ? ["collected"] : ["completed"];
    case "collected":
      return ["en_route_dropoff"];
    case "en_route_dropoff":
      return ["arrived_dropoff"];
    case "arrived_dropoff":
      return job.attested ? ["completed"] : [];
    default:
      return [];
  }
}

type Assignment = {
  id: string;
  status: string;
  assigned_agent_id?: string | null;
  stops?: Array<{ stop_kind: string }>;
};
const transitions = {
  en_route: "accepted",
  arrived: "en_route",
  in_progress: "arrived",
  en_route_dropoff: "collected",
  arrived_dropoff: "en_route_dropoff",
} as const;
export type ProgressDraft = {
  jobId: string;
  driverId: string;
  status: keyof typeof transitions;
  savedAt: number;
};
const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
export function canSaveProgress(
  status: string,
): status is ProgressDraft["status"] {
  return Object.hasOwn(transitions, status);
}
export function saveProgress(
  job: Assignment,
  status: string,
  now = Date.now(),
): ProgressDraft | null {
  if (
    !canSaveProgress(status) ||
    !job.assigned_agent_id ||
    !uuid.test(job.id) ||
    !uuid.test(job.assigned_agent_id) ||
    transitions[status] !== job.status ||
    !nextSteps(job).includes(status)
  )
    return null;
  return {
    jobId: job.id,
    driverId: job.assigned_agent_id,
    status,
    savedAt: now,
  };
}
export function readProgress(
  raw: string | null,
  now = Date.now(),
): ProgressDraft[] {
  if (!raw || raw.length > 64000) return [];
  try {
    const input: unknown = JSON.parse(raw);
    if (!Array.isArray(input)) return [];
    const result: ProgressDraft[] = [];
    for (const row of input) {
      if (
        !row ||
        typeof row.jobId !== "string" ||
        !uuid.test(row.jobId) ||
        typeof row.driverId !== "string" ||
        !uuid.test(row.driverId) ||
        typeof row.status !== "string" ||
        !canSaveProgress(row.status) ||
        !Number.isSafeInteger(row.savedAt) ||
        row.savedAt > now ||
        now - row.savedAt >= 7200000 ||
        result.some((d) => d.jobId === row.jobId)
      )
        continue;
      result.push({
        jobId: row.jobId,
        driverId: row.driverId,
        status: row.status,
        savedAt: row.savedAt,
      });
    }
    return result;
  } catch {
    return [];
  }
}
export function reviewProgress(
  draft: ProgressDraft,
  job?: Assignment,
  now = Date.now(),
) {
  if (
    !job ||
    draft.jobId !== job.id ||
    draft.driverId !== job.assigned_agent_id ||
    !readProgress(JSON.stringify([draft]), now).length
  )
    return "conflict";
  if (job.status === draft.status) return "confirmed";
  return saveProgress(job, draft.status, now) ? "ready" : "conflict";
}
