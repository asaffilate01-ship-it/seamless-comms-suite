import { z } from "zod";
import { isDeepStrictEqual } from "node:util";
const key = z.string().trim().min(1).max(160);
const instant = z.string().datetime({ offset: true });
const amount = z.number().int().nonnegative().safe();
const quantity = z
  .union([z.string(), z.number().nonnegative().finite().max(Number.MAX_SAFE_INTEGER)])
  .transform(String)
  .pipe(z.string().regex(/^\d{1,14}(?:\.\d{1,6})?$/));
const scope = { tenant_id: z.string().uuid(), product_key: key };
const meter = { service_key: key.nullable(), metric_key: key, unit: key };
const plan = z
  .object({
    ...scope,
    plan_key: key,
    currency: z.string().regex(/^[A-Z]{3}$/),
    interval: z.enum(["monthly", "annual"]),
    status: z.enum(["trialing", "active"]),
    start: instant,
    end: instant,
    trial_end: instant.optional(),
    base_minor: amount,
    meters: z.array(
      z
        .object({ ...meter, included: quantity, unit_minor: amount, limit: quantity.optional() })
        .strict(),
    ),
  })
  .strict();
const event = z.object({
  ...scope,
  ...meter,
  quantity,
  idempotency_key: key,
  occurred_at: instant,
});
const scale = 1000000n;
function micros(value) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * scale + BigInt(fraction.padEnd(6, "0"));
}
function decimal(value) {
  return String(value / scale) + "." + String(value % scale).padStart(6, "0");
}
function meterKey(row) {
  return JSON.stringify([row.service_key, row.metric_key, row.unit]);
}

// Read-only reconciliation of one provider-supplied billing period.
// No inferred prices, payment authority, tax, credits, or proration.
export function previewUsage(input) {
  const { subscription, events } = z
    .object({ subscription: plan, events: z.array(event).max(100000) })
    .strict()
    .parse(input);
  const { status, tenant_id, product_key, plan_key, currency, interval, start, end, trial_end } =
    subscription;
  const from = Date.parse(start),
    until = Date.parse(end);
  if (from >= until) throw new Error("Invalid period");
  const trial = status === "trialing";
  if (
    (trial && (!trial_end || Date.parse(trial_end) < until)) ||
    (!trial && trial_end && Date.parse(trial_end) > from)
  )
    throw new Error("Split the period at the trial boundary");
  const totals = new Map();
  for (const rate of subscription.meters) {
    const id = meterKey(rate);
    if (totals.has(id)) throw new Error("Duplicate rate");
    totals.set(id, 0n);
  }
  const seen = new Map();
  let duplicates = 0,
    outside = 0;
  for (const row of events) {
    if (row.tenant_id !== tenant_id || row.product_key !== product_key)
      throw new Error("Scope mismatch");
    const when = Date.parse(row.occurred_at);
    const id = JSON.stringify([row.metric_key, row.idempotency_key]);
    const units = micros(row.quantity),
      meter = meterKey(row);
    const fingerprint = { when, units, meter };
    if (seen.has(id)) {
      if (!isDeepStrictEqual(seen.get(id), fingerprint))
        throw new Error("Conflicting usage receipt");
      duplicates++;
      continue;
    }
    seen.set(id, fingerprint);
    if (when < from || when >= until) {
      outside++;
      continue;
    }
    if (!totals.has(meter)) throw new Error("Missing rate for service, metric or unit");
    totals.set(meter, totals.get(meter) + units);
  }
  let total = trial ? 0n : BigInt(subscription.base_minor);
  const lines = subscription.meters.map((rate) => {
    const consumed = totals.get(meterKey(rate));
    const extra = consumed > micros(rate.included) ? consumed - micros(rate.included) : 0n;
    const minor = trial ? 0n : (extra * BigInt(rate.unit_minor) + scale / 2n) / scale;
    total += minor;
    return {
      ...rate,
      consumed: decimal(consumed),
      overage: decimal(extra),
      limit_exceeded: rate.limit !== undefined && consumed > micros(rate.limit),
      amount_minor: String(minor),
    };
  });
  return {
    preview_only: true,
    tenant_id,
    product_key,
    plan_key,
    interval,
    status,
    start,
    end,
    currency,
    duplicates,
    outside,
    base_minor: trial ? "0" : String(subscription.base_minor),
    lines,
    total_minor: String(total),
  };
}
