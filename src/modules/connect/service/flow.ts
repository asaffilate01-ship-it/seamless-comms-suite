import { z } from "zod";
import { advice, intents, type Product } from "./policy";
const rev = z.number().int().min(0).max(1000000);
const id = z.string().regex(/^[\w.:-]{1,100}$/);
export const senderId = z.string().regex(/^\d{3,30}$/);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const quote = z
  .object({
    fingerprint: digest,
    expires: z.number().int().positive(),
    totalPence: z.number().int().min(0).max(10000000),
    mode: z.enum(["pickup", "kerbside", "recovery", "trial"]),
    available: z.literal(true),
    reviewed: z.literal(true),
  })
  .strict();
export type Quote = z.infer<typeof quote>;
export const event = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("enquiry"), intent: z.enum(intents) }).strict(),
  z.object({ kind: z.literal("quote"), quote }).strict(),
  z.object({ kind: z.literal("confirm"), quote, customerConfirmed: z.literal(true) }).strict(),
  z
    .object({
      kind: z.literal("status"),
      status: z.enum([
        "checkout",
        "payment_verified",
        "accepted",
        "ready",
        "completed",
        "cancelled",
        "expired",
        "failed",
        "unavailable",
        "reconcile",
        "callback_requested",
      ]),
      reference: z.uuid(),
    })
    .strict(),
  z.object({ kind: z.literal("human") }).strict(),
  z.object({ kind: z.literal("stop") }).strict(),
]);
export const requestSchema = z
  .object({
    tenantId: id,
    scopeId: id,
    phoneId: senderId,
    wabaId: senderId,
    session: z.uuid(),
    revision: rev,
    event,
  })
  .strict();
export type Input = z.infer<typeof requestSchema>;
export type Snapshot = { stage: string; quote?: Quote; reference?: string };
export type Decision = { state: Snapshot; action: string; text: string };
export function decide(
  p: Product,
  prev: Snapshot | undefined,
  e: Input["event"],
  now: number,
  help = "",
): Decision {
  const stage = prev?.stage ?? "new";
  const next = (s: string, action = "none", text = ""): Decision => ({
    state: { stage: s },
    action,
    text,
  });
  if (e.kind === "stop" || (e.kind === "enquiry" && e.intent === "stop"))
    return next("stopped", "suppress");
  if (stage === "stopped") throw Error("Stopped");
  if (e.kind === "human" || (e.kind === "enquiry" && ["staff", "sensitive"].includes(e.intent)))
    return next("staff", "staff");
  if (stage === "staff") throw Error("Staff owns this session");
  if (e.kind === "enquiry") {
    const reply = advice(p, e.intent, help);
    if (reply.action === "callback" && !["new", "enquiry", "callback"].includes(stage))
      return { state: prev!, ...reply };
    if (reply.action === "callback" || reply.action === "staff")
      return next(reply.action, reply.action, reply.text);
    return { state: prev ?? { stage: "enquiry" }, ...reply };
  }
  if (p === "fastremit") throw Error("Support only");
  if (e.kind === "quote" || e.kind === "confirm") {
    const q = e.quote;
    if (
      !(
        {
          mealdeck: ["pickup", "kerbside"],
          epos: ["pickup"],
          motoresq: ["recovery"],
          unipathways: ["trial"],
        } as Record<string, string[]>
      )[p].includes(q.mode) ||
      (p === "unipathways" ? q.totalPence !== 0 : q.totalPence <= 0) ||
      q.expires <= now ||
      q.expires > now + 900000
    )
      throw Error("Invalid quote");
    if (e.kind === "quote" && ["new", "enquiry", "review"].includes(stage))
      return {
        state: { stage: "review", quote: q },
        action: "review",
        text:
          q.mode === "trial"
            ? "Review the trial details. A place is subject to school confirmation."
            : "Review the details and total of £" +
              (q.totalPence / 100).toFixed(2) +
              ". Confirm to continue to secure checkout.",
      };
    if (
      e.kind === "confirm" &&
      stage === "review" &&
      prev?.quote &&
      JSON.stringify(quote.parse(prev.quote)) === JSON.stringify(q)
    )
      return {
        state: { stage: "confirmed", quote: q },
        action: q.mode === "trial" ? "request_trial" : "request_checkout",
        text: "",
      };
    throw Error("Review required");
  }
  const allowed: Record<string, string[]> = {
    enquiry: ["unavailable"],
    callback: ["callback_requested"],
    review: ["expired", "cancelled", "unavailable"],
    confirmed:
      p === "unipathways"
        ? ["accepted", "unavailable", "reconcile", "cancelled"]
        : ["checkout", "expired", "failed", "reconcile", "unavailable"],
    checkout: ["payment_verified", "expired", "failed", "reconcile"],
    reconcile:
      p === "unipathways" ? ["accepted", "cancelled"] : ["payment_verified", "failed", "expired"],
    payment_verified: ["accepted"],
    accepted:
      p === "motoresq" || p === "unipathways" ? ["completed", "cancelled"] : ["ready", "cancelled"],
    ready: ["completed"],
  };
  if (!allowed[stage]?.includes(e.status) || (prev?.reference && prev.reference !== e.reference))
    throw Error("Out of sequence");
  if (e.status === "checkout" && (!prev?.quote || prev.quote.expires <= now))
    throw Error("Expired");
  return { state: { stage: e.status, reference: e.reference }, action: "recorded", text: "" };
}
