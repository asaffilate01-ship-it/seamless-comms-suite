/** Server-side snapshot authority. A missing timestamp is not an explicit null. */
export function snapshotCredentialCurrent(expiry: unknown, now = Date.now()): boolean {
  if (!Number.isFinite(now)) return false;
  if (expiry === null) return true;
  return typeof expiry === 'string' && Number.isFinite(Date.parse(expiry)) && Date.parse(expiry) > now;
}

export function snapshotEntitlementEnabled(service: { status: unknown; valid_from: unknown; valid_until: unknown }, now = Date.now()): boolean {
  if (!Number.isFinite(now) || (service.status !== 'active' && service.status !== 'trial')) return false;
  if (service.status === "trial" && service.valid_until === null) return false;
  const start = typeof service.valid_from === 'string' ? Date.parse(service.valid_from) : NaN;
  return Number.isFinite(start) && start <= now && snapshotCredentialCurrent(service.valid_until, now);
}

type Connection = {
  id: string; tenant_id: string; product_key: string; external_tenant_id: string;
  status: string; credential_hash: string | null; credential_expires_at: string | null;
};

/** Compare-and-set: a rotated, disabled, expired or rebound credential must not be resurrected. */
export async function confirmSnapshotConnection(client: any, connection: Connection, digest: string, now = Date.now()): Promise<boolean> {
  if (!['configured', 'connected', 'degraded'].includes(connection.status) ||
      connection.credential_hash !== digest || !/^[a-f0-9]{64}$/.test(digest) ||
      !snapshotCredentialCurrent(connection.credential_expires_at, now)) return false;
  const stamp = new Date(now).toISOString();
  let update = client.from('product_connections').update({ status: 'connected', last_verified_at: stamp, updated_at: stamp })
    .eq('id', connection.id).eq('tenant_id', connection.tenant_id).eq('product_key', connection.product_key)
    .eq('external_tenant_id', connection.external_tenant_id).eq('credential_hash', digest).eq('status', connection.status);
  update = connection.credential_expires_at === null ? update.is('credential_expires_at', null) :
    update.eq('credential_expires_at', connection.credential_expires_at).gt('credential_expires_at', stamp);
  const { data, error } = await update.select('id').maybeSingle();
  return !error && data?.id === connection.id;
}

export function snapshotAssignmentCurrent(tenant: unknown, product: unknown) {
  return tenant === "active" && product === "active";
}

/** Only the bound product's services and their required dependencies belong in the snapshot. */
export function snapshotServiceKeys(
  roots: {service_key: string}[],
  edges: {service_key: string; depends_on_service_key: string; required: boolean}[],
) {
  const allowed = new Set(roots.map(row => row.service_key));
  for (const key of allowed) {
    for (const edge of edges) {
      if (edge.required && edge.service_key === key) allowed.add(edge.depends_on_service_key);
    }
  }
  return allowed;
}

export function snapshotDomains<T extends { product_key: string | null }>(rows: T[], product: string) {
  return rows.filter(row => row.product_key === null || row.product_key === product);
}
