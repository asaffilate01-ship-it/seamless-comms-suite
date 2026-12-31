export type Queue = "all" | "unassigned" | "mine";

export function inQueue(
  row: { status: string; assignee: string | null },
  queue: Queue,
  userId: string,
) {
  if (queue === "all") return true;
  if (row.status !== "open") return false;
  return queue === "unassigned"
    ? row.assignee === null
    : queue === "mine" && !!userId && row.assignee === userId;
}

// Local review only. Never interpret a customer's identity, payment or address.
// An operator must first confirm that the channel uses the same full reference
// across feeds. Display IDs are not reliable correlation keys.
export type Mapping = { location: string; channel: string };
function id(value: unknown) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9_:.#-]{1,120}$/.test(value))
    throw Error("Missing or unsupported identifier");
  return value;
}
export function reviewOrders(batch: unknown, hub: Mapping, delivery: Mapping) {
  if (!Array.isArray(batch) || !batch.length || batch.length > 100)
    throw Error("Use 1 to 100 order envelopes");
  for (const m of [hub, delivery]) {
    id(m.location);
    id(m.channel);
  }
  const groups = new Map<string, { sources: Set<string>; cancel: boolean; events: number }>();
  for (const row of batch) {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw Error("Invalid envelope");
    const item = row.order;
    if (!item || typeof item !== "object" || Array.isArray(item)) throw Error("Missing order");
    let ref: string, cancelled: boolean;
    if (row.source === "hubrise") {
      if (item.location_id !== hub.location || item.channel !== hub.channel)
        throw Error("Location or channel mismatch");
      id(item.id);
      ref = id(item.ref);
      if (!["new", "accepted", "cancelled", "rejected"].includes(item.status))
        throw Error("Unsupported status");
      cancelled = item.status === "cancelled" || item.status === "rejected";
    } else if (row.source === "deliverect") {
      if (item.location !== delivery.location || item.channelLink !== delivery.channel)
        throw Error("Location or channel mismatch");
      id(item._id);
      ref = id(item.channelOrderId);
      if (![10, 20, 100].includes(item.status)) throw Error("Unsupported status");
      cancelled = item.status === 100;
    } else throw Error("Unknown source");
    const record = groups.get(ref) ?? { sources: new Set<string>(), cancel: false, events: 0 };
    record.sources.add(row.source);
    record.events++;
    record.cancel ||= cancelled;
    groups.set(ref, record);
  }
  let conflicts = 0,
    holds = 0;
  for (const g of groups.values()) {
    if (g.sources.size > 1) conflicts++;
    if (g.cancel) holds++;
  }
  return { references: groups.size, repeats: batch.length - groups.size, conflicts, holds };
}
