// Construct once per trusted deployment and tenant. Never accept the origin from a request.
export function createOmniqoraPlatformClient({
  origin,
  token,
  tenantId,
  productKey,
  fetchImpl = fetch,
}) {
  if (typeof window !== "undefined") throw new Error("Server use only");
  const base = new URL(origin);
  if (
    base.protocol !== "https:" ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    base.pathname !== "/"
  )
    throw new Error("Expected an HTTPS origin");
  if (!/^[A-Za-z0-9_-]{8,80}\.[!-~]{32,256}$/.test(token))
    throw new Error("Invalid service credential");
  if (typeof tenantId !== "string" || !tenantId || typeof productKey !== "string" || !productKey)
    throw new Error("Missing scope");

  async function post(operation, key, input) {
    if (!input || "tenantId" in input || "productKey" in input || !input.idempotencyKey)
      throw new Error("Supply a stable key and omit scope overrides");
    const body = JSON.stringify({
      operation,
      [key]: { ...input, tenantId, productKey, toJSON: undefined },
    });
    if (Buffer.byteLength(body) > 524288) throw new Error("Request too large");
    const response = await fetchImpl(new URL("/api/platform/runtime", base), {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body,
    });
    if (![200, 201].includes(response.status) || !response.body) {
      await response.body?.cancel();
      throw new Error("Runtime refused request (" + response.status + ")");
    }
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 65536) throw new Error("Receipt too large");
        chunks.push(value);
      }
    } finally {
      await reader.cancel();
    }
    const receipt = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (typeof receipt?.id !== "string" || !receipt.id) throw new Error("Missing receipt");
    return receipt;
  }
  return {
    event: (input) => post("event.emit", "event", input),
    usage: (input) => post("usage.record", "usage", input),
  };
}
