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
