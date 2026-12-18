/** Current binding authority must also cover previously persisted receipts. */
type ReceiptBinding = {
  product: string;
  profile: string;
  protocol: string;
  externalTenant: string;
  allowedScopes: readonly string[];
  contracts: readonly string[];
};

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

export function receiptMatchesBinding(binding: ReceiptBinding, value: unknown, expectedId: string, expectedContract?: string): boolean {
  const receipt = record(value);
  if (!receipt || receipt.runId !== expectedId) return false;
  const authority = record(receipt.authority);
  const scope = record(receipt.scope);
  if (!authority || !scope || authority.product !== binding.product || authority.profile !== binding.profile ||
      typeof authority.contract !== 'string' || !binding.contracts.includes(authority.contract) ||
      (expectedContract !== undefined && authority.contract !== expectedContract)) return false;
  if (binding.protocol === 'haccora' && authority.contract !== 'event') return false;
  if (authority.contract === 'lawquo_assessment') {
    return binding.product === 'lawquo' && scope.firm_id === binding.externalTenant &&
      typeof scope.case_id === 'string' && binding.allowedScopes.includes(scope.case_id);
  }
  return scope.tenantId === binding.externalTenant && typeof scope.scopeId === 'string' &&
    binding.allowedScopes.includes(scope.scopeId);
}
