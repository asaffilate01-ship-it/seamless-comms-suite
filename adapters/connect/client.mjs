// Server-side only. Operator configuration must never come from an inbound request.
export function connectClient({ origin, credential, tenantId, scopeId, fetchImpl = fetch }) {
  const url = new URL(origin);
  const valid = value => typeof value === "string" && /^[A-Za-z0-9_.:-]{1,100}$/.test(value);
  if (url.protocol !== "https:" || url.origin !== origin || !valid(tenantId) || !valid(scopeId) ||
      typeof credential !== "string" || !/^[!-~]{32,480}$/.test(credential)) throw new Error("Invalid Connect configuration");
  async function request(payload, key) {
    const res = await fetchImpl(origin+"/api/integrations/connect/events", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(12000),
      headers: {
        authorization: "Bearer "+credential, "content-type": "application/json",
        "x-event-timestamp": String(Date.now()),
        ...(key ? {"idempotency-key": key} : {"x-connect-operation":"inbox"}),
      },
      body: JSON.stringify({...payload, tenantId, scopeId}),
    });
    if (!res.ok) throw new Error("Connect request failed ("+res.status+")");
    return res.json();
  }
  return {
    // The server validates the label against the bound product and checks tenant authority.
    // A queued event is a receipt only. No delivery to a provider is requested.
    recordReceipt({ key, eventType = "connection.check", ...extra }) {
      if (!valid(key) || !valid(eventType) || Object.keys(extra).length) throw new Error("Receipt requires only a key and event type");
      return request({ eventType }, key);
    },
    publish({ key, eventType, recipient, message, scopeKind }) {
      if (!valid(key) || !valid(eventType) || !recipient || !message) throw new Error("Missing event fields");
      return request({eventType, recipient, message, scopeKind}, key);
    },
    async consumeOne(persist) {
      if (typeof persist !== "function") throw new Error("A durable event handler is required");
      const {result} = await request({action:"claim"});
      if (!result) return false;
      const {lease,id,expiresAt,conversation,type,body} = result;
      if (!valid(lease) || !valid(id) || !(Date.parse(expiresAt)>Date.now())) throw new Error("Invalid lease");
      // Persist once using id as the unique key. All external actions need separate authorisation.
      try { await persist({id,conversation,type,body,tenantId,scopeId}); }
      catch {
        await request({action:"retry",eventId:id,lease});
        throw new Error("Source did not persist event");
      }
      await request({action:"ack",eventId:id,lease});
      return true;
    },
  };
}
