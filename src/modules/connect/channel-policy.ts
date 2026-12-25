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

type PermissionCheck = (params: {
  p_tenant:string; p_product:string; p_external:string; p_capability:"communication_event";
}) => PromiseLike<{data:unknown; error:unknown}>;

// Run against the current workspace on every dispatch, even after activation.
export async function productPermission(tenant:string, row:Mapping, contract:{receiptOnly?:boolean}|undefined, check:PermissionCheck) {
  if (mappingProblem(row,contract)) return false;
  if (row.product === "omniqora") return true;
  if (!row.external) return false;
  const result = await check({p_tenant:tenant,p_product:row.product,p_external:row.external,p_capability:"communication_event"});
  if (result.error) throw new Error("Product permission check unavailable");
  return result.data === true;
}
