type Binding = { id: string; provider_key: string };
type Check = {
  binding_id: string | null;
  provider_key: string;
  status: string;
  checked_at: string;
};

// Input is ordered newest first by the scoped server query. Never borrow evidence
// across environments, or translate a manual observation into a live result.
export function lastObservation(binding: Binding, checks: Check[]) {
  return checks.find((c) => c.binding_id === binding.id && c.provider_key === binding.provider_key);
}

export function selectedProduct(products: string[], requested: string) {
  return products.includes(requested) ? requested : (products[0] ?? "");
}
