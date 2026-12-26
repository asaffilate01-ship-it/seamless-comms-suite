import { basketTurn, type BasketPort } from "./food";
// Runs only in the verified source worker. Never register a parallel webhook or send queue.
import { createHash } from "node:crypto";
import { z } from "zod";
import { predict, brands, products } from "../../../src/modules/connect/service/policy";
import { requestSchema, type Input, type Quote } from "../../../src/modules/connect/service/flow";
const config = z
  .object({
    enabled: z.literal(true),
    product: z.enum(products),
    tenantId: z.string(),
    scopeId: z.string(),
    phoneId: z.string(),
    wabaId: z.string(),
    credential: z.string().regex(/^[!-~]{32,480}$/),
    telephone: z
      .string()
      .regex(/^\+[1-9]\d{7,14}$/)
      .optional(),
  })
  .strict();
type Context = { session: string; revision: number; eventId: string };
type Authority = {
  consent: boolean;
  stopped: boolean;
  human: boolean;
  lastInbound: number;
  routeVerified: boolean;
};
const allowReply = (a: Authority, now: number) =>
  a.consent === true &&
  a.stopped === false &&
  a.human === false &&
  a.routeVerified === true &&
  Number.isFinite(a.lastInbound) &&
  a.lastInbound <= now &&
  now - a.lastInbound < 86400000;
const summary = z
  .object({
    mode: z.enum(["pickup", "kerbside", "trial", "recovery"]),
    currency: z.literal("GBP"),
    totalPence: z.number().int().nonnegative(),
    sourceRevision: z.string().min(1).max(256),
    expires: z.number().int(),
    available: z.literal(true),
    reviewed: z.literal(true),
    slot: z.string().min(1).max(100),
    lines: z
      .array(
        z
          .object({
            sku: z.string().min(1).max(100),
            units: z.number().int().min(1).max(99),
            options: z.array(z.string().max(80)).max(50),
          })
          .strict(),
      )
      .min(1)
      .max(100),
    coverageVerified: z.boolean().optional(),
    providerQuoteApproved: z.boolean().optional(),
  })
  .strict();
export type Summary = z.infer<typeof summary>;
type Link = { session: string; reference: string; expires: number; url: string };
type Owner = {
  food?: BasketPort;
  authority: (session: string) => Promise<Authority>;
  // Server checks branch, current eligibility, prices, options, hours, serviceability and stock.
  snapshot: (session: string) => Promise<Summary>;
  // Source must enforce the exact quote atomically, use session as unique reservation key and suppress replay.
  reserve: (session: string, quote: Quote) => Promise<Link>;
  requestTrial: (
    session: string,
    quote: Quote,
  ) => Promise<{ session: string; reference: string; accepted: boolean }>;
  // Store the link only in the original source's private outbox, bound to its verified customer.
  queuePrivate: (session: string, eventId: string, link: Link) => Promise<void>;
};
function checkLink(p: z.infer<typeof config>["product"], x: Link, session: string, until: number) {
  const now = Date.now();
  if (
    x.session !== session ||
    !z.uuid().safeParse(x.reference).success ||
    !Number.isSafeInteger(x.expires) ||
    x.expires <= now ||
    x.expires > until
  )
    throw Error("Stale handoff");
  const valid =
    p === "mealdeck"
      ? /^https:\/\/mealdeck\.co\.uk\/whatsapp\/checkout#token=[a-f0-9]{64}$/.test(x.url)
      : p === "epos"
        ? /^https:\/\/cafe1stalbans\.co\.uk\/pay\/[a-f0-9-]{36}\?token=[a-zA-Z0-9_-]{32,200}$/.test(
            x.url,
          )
        : p === "motoresq" && x.url === brands.motoresq.url + "/" + x.reference + "/quotes";
  if (
    (p === "epos" &&
      !x.url.startsWith("https://cafe1stalbans.co.uk/pay/" + x.reference + "?token=")) ||
    !valid ||
    /[\r\n]/.test(x.url)
  )
    throw Error("Unrecognised site handoff");
}
export function serviceOwner(
  settings: z.input<typeof config>,
  port: Owner,
  transport: typeof fetch = fetch,
) {
  const { credential, product, enabled, telephone, ...route } = config.parse(settings);
  async function record(ctx: Context, event: Input["event"]) {
    const body = requestSchema.parse({
      ...route,
      session: ctx.session,
      revision: ctx.revision,
      event,
    });
    const response = await transport(
      "https://omniqora.itechlounge.co.uk/api/integrations/connect/events",
      {
        method: "POST",
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
        headers: {
          authorization: "Bearer " + credential,
          "content-type": "application/json",
          "x-connect-operation": "service-v1",
          "x-event-timestamp": String(Date.now()),
          "idempotency-key": z.uuid().parse(ctx.eventId),
        },
        body: JSON.stringify(body),
      },
    );
    if (!response.ok) throw Error("Review original service request");
    const result = z
      .object({
        revision: z.number().int(),
        action: z.string(),
        text: z.string().max(1500).optional(),
        stage: z.string().optional(),
        product: z.enum(products),
      })
      .strict()
      .parse(await response.json());
    if (result.product !== product || result.revision !== ctx.revision + 1)
      throw Error("Session mismatch");
    return result;
  }
  async function authorised(session: string) {
    if (!allowReply(await port.authority(session), Date.now())) throw Error("Replies paused");
  }
  async function current(session: string): Promise<Quote> {
    if (product === "fastremit") throw Error("Support only");
    const row = summary.parse(await port.snapshot(session));
    if (row.mode === "recovery" && (!row.coverageVerified || !row.providerQuoteApproved))
      throw Error("No approved recovery quote");
    return {
      mode: row.mode,
      available: true,
      reviewed: true,
      totalPence: row.totalPence,
      expires: row.expires,
      fingerprint: createHash("sha256")
        .update(JSON.stringify([route, session, row]))
        .digest("hex"),
    };
  }
  return {
    async enquire(
      ctx: Context,
      source:
        | { kind: "text"; text: string }
        | { kind: "location"; latitude: number; longitude: number },
    ) {
      const intent =
        source.kind === "location"
          ? product === "motoresq" &&
            Number.isFinite(source.latitude) &&
            Number.isFinite(source.longitude) &&
            Math.abs(source.latitude) <= 90 &&
            Math.abs(source.longitude) <= 180
            ? "location"
            : "staff"
          : predict(source.text);
      if (intent === "stop") return record(ctx, { kind: "stop" });
      await authorised(ctx.session);
      const result = await record(ctx, { kind: "enquiry", intent });
      if (
        result.action === "menu" &&
        port.food &&
        source.kind === "text" &&
        (product === "epos" || product === "mealdeck") &&
        /^(menu|basket|add|remove)( |$)/i.test(source.text.trim())
      ) {
        await authorised(ctx.session);
        result.text = await basketTurn(
          product,
          route.scopeId,
          ctx.session,
          ctx.eventId,
          source.text,
          port.food,
        );
      }
      if (result.action === "callback" && product === "motoresq" && telephone)
        result.text += " You can also call " + telephone + ".";
      return result;
    },
    async review(ctx: Context) {
      await authorised(ctx.session);
      const quote = await current(ctx.session);
      const result = await record(ctx, { kind: "quote", quote });
      return { ...result, quote };
    },
    // Caller verifies the customer identity and confirmation against the stored, shown review.
    async confirm(
      ctx: Context,
      approval: { customerConfirmed: true; reviewedFingerprint: string },
    ) {
      await authorised(ctx.session);
      const quote = await current(ctx.session);
      if (approval.customerConfirmed !== true || approval.reviewedFingerprint !== quote.fingerprint)
        throw Error("New review required");
      const result = await record(ctx, { kind: "confirm", customerConfirmed: true, quote });
      if (result.action === "duplicate") return result;
      await authorised(ctx.session);
      if (quote.expires <= Date.now()) throw Error("Expired review");
      const follow = {
        session: ctx.session,
        revision: result.revision,
        eventId: crypto.randomUUID(),
      };
      if (result.action === "request_trial" && product === "unipathways") {
        const school = await port.requestTrial(ctx.session, quote);
        if (school.session !== ctx.session || typeof school.accepted !== "boolean")
          throw Error("Check booking at source");
        return record(follow, {
          kind: "status",
          status: school.accepted ? "accepted" : "unavailable",
          reference: school.reference,
        });
      }
      if (
        result.action !== "request_checkout" ||
        product === "fastremit" ||
        product === "unipathways"
      )
        throw Error("No checkout permission");
      const handoff = await port.reserve(ctx.session, quote);
      checkLink(product, handoff, ctx.session, quote.expires);
      const queued = await record(follow, {
        kind: "status",
        status: "checkout",
        reference: handoff.reference,
      });
      if (queued.action === "recorded") {
        await authorised(ctx.session);
        checkLink(product, handoff, ctx.session, quote.expires);
        await port.queuePrivate(ctx.session, ctx.eventId, handoff);
      }
      return queued;
    },
    // Only the product's independently verified event handler may supply status. Never parse status from text.
    receipt: (ctx: Context, event: Extract<Input["event"], { kind: "status" }>) =>
      record(ctx, event),
    pause: (ctx: Context) => record(ctx, { kind: "human" }),
  };
}
