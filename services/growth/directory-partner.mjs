// Optional first-party partner contract. Endpoint configuration is server-owned.
// Never build a connector URL from the customer directory catalogue.
import { createHmac, timingSafeEqual } from "node:crypto";
import { reconcile, submitOne } from "./listings.mjs";

export function directoryPartner(
  config,
  { rpc, entitled, send = fetch, clock = Date.now },
) {
  const { tenant, host, origin, allowedOrigins, apiToken, eventKey } = config;
  const url = new URL(origin);
  if (
    url.origin !== origin ||
    url.protocol !== "https:" ||
    url.port ||
    !allowedOrigins.includes(origin) ||
    !tenant ||
    !host ||
    typeof apiToken !== "string" ||
    apiToken.length < 24 ||
    typeof eventKey !== "string" ||
    eventKey.length < 32 ||
    apiToken === eventKey
  )
    throw Error("Directory connection unavailable");
  const adapter = {
    tenant,
    priceMinor: 0,
    townOnly: true,
    passwordless: true,
    async submit(payload, { signal }) {
      const response = await send(origin + "/v1/listings", {
        method: "POST",
        redirect: "error",
        signal,
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": payload.idempotencyKey,
          Authorization: "Bearer " + apiToken,
        },
        body: JSON.stringify({ ...payload, tenant, host }),
      });
      if (
        !response.ok ||
        !response.headers.get("content-type")?.startsWith("application/json")
      )
        throw Error("Check directory receipt");
      const reader = response.body.getReader();
      let content = "";
      let size = 0;
      const decoder = new TextDecoder();
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > 8192) throw Error("Check directory receipt");
          content += decoder.decode(value, { stream: true });
        }
      } finally {
        await reader.cancel();
      }
      const receipt = JSON.parse(content + decoder.decode());
      if (receipt.host !== host || receipt.tenant !== tenant)
        throw Error("Directory receipt mismatch");
      return receipt;
    },
  };
  return {
    tick: () =>
      submitOne({
        tenant,
        host,
        rpc,
        entitled,
        adapters: new Map([[host, adapter]]),
        clock,
      }),
    async receive(body, timestamp, signature) {
      if (
        typeof body !== "string" ||
        Buffer.byteLength(body) > 2048 ||
        typeof timestamp !== "string" ||
        !/^\d{13}$/.test(timestamp) ||
        Math.abs(clock() - Number(timestamp)) > 120000 ||
        typeof signature !== "string" ||
        !/^[a-f0-9]{64}$/.test(signature)
      )
        return "ignored";
      const actual = createHmac("sha256", eventKey)
        .update(timestamp + "." + body)
        .digest();
      if (!timingSafeEqual(actual, Buffer.from(signature, "hex")))
        return "ignored";
      let event;
      try {
        event = JSON.parse(body);
      } catch {
        return "ignored";
      }
      if (
        !event ||
        Object.keys(event).sort().join(",") !== "host,id,tenant,type,version" ||
        typeof event.id !== "string" ||
        !/^[a-f0-9-]{36}$/.test(event.id)
      )
        return "ignored";
      return reconcile({
        tenant,
        host,
        raw: body,
        verify: async () => event,
        rpc,
        entitled,
      });
    },
  };
}
