type Scope = { tenant_id: string; product_key: string };
type Resource = Scope & {
  id: string;
  status: string;
  capacity: number | string | null;
};
type Job = Scope & {
  status: string;
  assigned_agent_id: string | null;
  assigned_vehicle_id: string | null;
  required_skills: string[];
  required_vehicle_types: string[];
  capacity_demand: number | string | null;
};
type Driver = Resource & { skills: string[]; name: string };
type Vehicle = Resource & { vehicle_type: string; registration: string | null };
function capacity(value: number | string | null) {
  if (value === null) return 0;
  if (typeof value === "string" && !/^\d+(\.\d+)?$/.test(value)) return NaN;
  return Number(value);
}
// Suggestions only. The assignment RPC remains the final authority.
export function recommend(job: Job, drivers: Driver[], vehicles: Vehicle[]) {
  if (
    job.status !== "unassigned" ||
    job.assigned_agent_id ||
    job.assigned_vehicle_id ||
    !job.tenant_id ||
    !job.product_key ||
    !Array.isArray(job.required_skills) ||
    !Array.isArray(job.required_vehicle_types)
  )
    return null;
  const demand = capacity(job.capacity_demand);
  if (!Number.isFinite(demand) || demand < 0) return null;
  const fits = (r: Resource) =>
    r.tenant_id === job.tenant_id &&
    r.product_key === job.product_key &&
    r.status === "available" &&
    Number.isFinite(capacity(r.capacity)) &&
    capacity(r.capacity) >= demand;
  const rank = (a: Resource, b: Resource) =>
    capacity(a.capacity) - capacity(b.capacity) || a.id.localeCompare(b.id);
  const agent = drivers
    .filter(
      (a) =>
        fits(a) &&
        job.required_skills.every(
          (skill) => Array.isArray(a.skills) && a.skills.includes(skill),
        ),
    )
    .sort(rank)[0];
  if (!agent) return null;
  const vehicle = job.required_vehicle_types.length
    ? vehicles
        .filter(
          (v) => fits(v) && job.required_vehicle_types.includes(v.vehicle_type),
        )
        .sort(rank)[0]
    : null;
  if (job.required_vehicle_types.length && !vehicle) return null;
  return { agent, vehicle };
}
export function validStop(stop: { lat: string; lng: string; address: string }) {
  return Boolean(
    stop.address.trim() &&
    stop.lat.trim() &&
    stop.lng.trim() &&
    Math.abs(Number(stop.lat)) <= 90 &&
    Math.abs(Number(stop.lng)) <= 180,
  );
}
type Request = Scope & {
  location_id: string | null;
  id: string;
  status: string;
};
type Account = Scope & {
  location_id: string | null;
  provider_key: string;
  enabled: boolean;
  id: string;
};
type Quote = {
  tenant_id: string;
  provider_account_id: string;
  provider_key: string;
  request_id: string;
  available: boolean;
  expires_at: string | null;
};
export function covers(req: Request, account: Account) {
  return (
    !!req.tenant_id &&
    !!req.product_key &&
    account.enabled === true &&
    account.tenant_id === req.tenant_id &&
    account.product_key === req.product_key &&
    (account.location_id === null ||
      (!!req.location_id && account.location_id === req.location_id))
  );
}
export function bookable(
  req: Request,
  account: Account,
  quote: Quote,
  now = Date.now(),
) {
  return (
    covers(req, account) &&
    ["quoted", "selected"].includes(req.status) &&
    quote.tenant_id === req.tenant_id &&
    quote.request_id === req.id &&
    quote.provider_account_id === account.id &&
    quote.provider_key === account.provider_key &&
    quote.available === true &&
    (quote.expires_at === null || Date.parse(quote.expires_at) > now)
  );
}

type WaitingJob = Job & {
  id: string;
  priority: string;
  scheduled_at?: string | null;
  created_at?: string;
  external_ref?: string | null;
  stops?: unknown[];
};
type Allocation = {
  jobId: string;
  reference: string;
  priority: string;
  agentId: string;
  driver: string;
  vehicleId: string | null;
  vehicle: string | null;
};
export function planAssignments(
  scope: Scope,
  jobs: WaitingJob[],
  drivers: (Driver & { linked?: boolean })[],
  vehicles: Vehicle[],
) {
  const inScope = (r: Scope) =>
    r.tenant_id === scope.tenant_id && r.product_key === scope.product_key;
  const weight = (priority: string) =>
    ["low", "normal", "high", "urgent"].indexOf(priority);
  const due = (date?: string | null) =>
    date && Number.isFinite(Date.parse(date))
      ? Date.parse(date)
      : Number.MAX_SAFE_INTEGER;
  const waiting = jobs
    .filter((j) => j.id && inScope(j) && j.status === "unassigned")
    .sort(
      (a, b) =>
        weight(b.priority) - weight(a.priority) ||
        due(a.scheduled_at) - due(b.scheduled_at) ||
        due(a.created_at) - due(b.created_at) ||
        a.id.localeCompare(b.id),
    );
  const picks: Allocation[] = [];
  const seen = new Set<string>();
  let free = drivers.filter((d) => d.id && d.linked === true && inScope(d));
  let fleet = vehicles.filter((v) => v.id && inScope(v));
  let missingStops = 0;
  for (const job of waiting) {
    if (seen.has(job.id)) continue;
    seen.add(job.id);
    if (!Array.isArray(job.stops) || !job.stops.length) {
      missingStops++;
      continue;
    }
    const choice = recommend(job, free, fleet);
    if (!choice) continue;
    const { agent, vehicle } = choice;
    free = free.filter((d) => d.id !== agent.id);
    if (vehicle) fleet = fleet.filter((v) => v.id !== vehicle.id);
    picks.push({
      jobId: job.id,
      reference: job.external_ref || job.id,
      priority: job.priority,
      agentId: agent.id,
      driver: agent.name,
      vehicleId: vehicle?.id ?? null,
      vehicle: vehicle?.registration || vehicle?.vehicle_type || null,
    });
  }
  return {
    picks,
    missingStops,
    unmatched: seen.size - missingStops - picks.length,
  };
}

// Stop on the first unconfirmed write. Never silently substitute a different driver.
export async function applyAssignments(
  reviewed: Allocation[],
  current: Allocation[],
  assign: (pick: Allocation) => Promise<unknown>,
) {
  if (
    !reviewed.length ||
    new Set(reviewed.map((p) => p.jobId)).size !== reviewed.length ||
    !reviewed.every((p) =>
      current.some(
        (c) =>
          p.jobId === c.jobId &&
          p.agentId === c.agentId &&
          p.vehicleId === c.vehicleId &&
          p.priority === c.priority &&
          p.reference === c.reference &&
          p.driver === c.driver &&
          p.vehicle === c.vehicle,
      ),
    )
  )
    return { status: "changed", confirmed: 0 } as const;
  let confirmed = 0;
  for (const pick of reviewed) {
    try {
      await assign(pick);
      confirmed++;
    } catch {
      return { status: "interrupted", confirmed } as const;
    }
  }
  return { status: "complete", confirmed } as const;
}
