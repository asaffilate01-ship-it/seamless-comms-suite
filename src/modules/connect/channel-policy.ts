export type Mapping = {
  product: string; external: string | null; kind: string; scope: string | null;
};
export function mappingProblem(row: Mapping, contract?: {receiptOnly?: boolean}) {
  if (row.product !== "omniqora" && !contract) return "Choose a registered product";
  if (contract?.receiptOnly) return "This product only accepts event receipts. Messaging is unavailable.";
  if (row.product !== "omniqora" && !row.external?.trim()) return "Enter the source tenant ID";
  if (!["platform","tenant","location","department"].includes(row.kind)) return "Choose a valid scope";
  if (["location","department"].includes(row.kind) && !row.scope?.trim()) return "Enter the branch or department ID";
  return null;
}
