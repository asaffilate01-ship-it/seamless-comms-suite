// Only public fixed vectors. No request data or process environment enters the service.
// The SDK's transport is a local function, including when the live worker is disabled.
import { serviceOwner, type Summary } from "../../../../adapters/connect/service/owner";
import { handleService, type Journal } from "./api.server";
import { products, type Product } from "./policy";
import type { Snapshot } from "./flow";
const uuid = () => crypto.randomUUID();
const origins: Record<Product, string> = {
  mealdeck: "https://mealdeck.co.uk",
  epos: "https://cafe1stalbans.co.uk",
  unipathways: "https://unipathway.pk",
  motoresq: "https://motoresq.co.uk",
  fastremit: "https://fastremit.co.uk",
};
type Owner = ReturnType<typeof serviceOwner>;
type Source = {
  product: Product;
  runWorker(port: {
    product: Product;
    live: false;
    mode: "synthetic";
    protocol: "service-v1";
    enquire: (
      input: Parameters<Owner["enquire"]>[1],
      patch: Partial<Summary>,
    ) => ReturnType<Owner["enquire"]>;
  }): ReturnType<Owner["enquire"]>;
  processClaim(port: unknown, eventId: string): ReturnType<Owner["enquire"]>;
};
export async function rehearse(product: Product, source?: Source, audit?: (stage: string) => void) {
  if (source && source.product !== product) throw Error("Wrong product");

  let current: { revision: number; snapshot: Snapshot } | null = null;
  const events = new Map<string, { duplicate: number; digest: string }>();
  const journal: Journal = {
    async read(_, id) {
      return events.get(id) ?? current;
    },
    async append(_, revision, id, digest, kind, snapshot) {
      if (revision !== (current?.revision ?? 0) || events.has(id)) throw Error("Invalid sequence");
      current = { revision: revision + 1, snapshot };
      audit?.(snapshot.stage);
      events.set(id, { duplicate: current.revision, digest });
      return current.revision;
    },
  };
  const tenant = product === "motoresq" ? "02ea0c9b-e50f-4cef-b59e-13fbdd27027a" : uuid(),
    external = product === "motoresq" ? "dcrdsarvdlqfcicgwymq" : "source",
    scope = "branch";
  const credential = uuid(),
    phoneId = "123456789",
    wabaId = "7777777",
    binding = uuid();
  const route = {
    binding,
    workspace: tenant,
    external,
    product,
    scope,
    phoneId,
    wabaId,
    ...(product === "fastremit" ? { eligibilityReviewed: true, supportOnly: true } : {}),
  };
  const env = {
    OQ_BRIDGE_TEST: credential,
    CAFE1_ST_ALBANS_WHATSAPP_BINDING: JSON.stringify([tenant, external, scope]),
    OQ_WA_SERVICES_ENABLED: "true",
    OQ_WA_SERVICES_JSON: JSON.stringify([route]),
    OMNIQORA_BRIDGES_JSON: JSON.stringify([
      {
        id: binding,
        tenant,
        externalTenant: external,
        allowedScopes: [scope],
        product,
        serviceUser: uuid(),
        project: uuid(),
        profile: "transaction",
        protocol: "bearer",
        contracts: ["communication_event"],
        enabled: true,
        expiresAt: new Date(Date.now() + 60000).toISOString(),
        dailyLimit: 32,
        secretEnv: "OQ_BRIDGE_TEST",
      },
    ]),
  };
  const cfg = {
    product,
    credential,
    phoneId,
    wabaId,
    scopeId: scope,
    tenantId: external,
    enabled: true as const,
  };
  const session = uuid(),
    ref = uuid(),
    ctx = (revision = 0) => ({ session, revision, eventId: uuid() });
  const snapshot: Summary = {
    mode:
      product === "epos"
        ? "pickup"
        : product === "motoresq"
          ? "recovery"
          : product === "unipathways"
            ? "trial"
            : "kerbside",
    currency: "GBP",
    totalPence: product === "unipathways" ? 0 : 1200,
    expires: Date.now() + 500000,
    sourceRevision: "v1",
    slot: "morning",
    available: true,
    reviewed: true,
    coverageVerified: true,
    providerQuoteApproved: true,
    lines: [{ sku: "test", units: 1, options: [] }],
  };
  const state = {
    queued: 0,
    reserved: 0,
    trials: 0,
    consent: true,
    last: Date.now(),
    tamper: false,
  };

  const send = async (url: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(url, init);
    if (req.headers.get("x-connect-operation") !== "service-v1") throw Error("Protocol mismatch");
    if (req.redirect !== "error") throw Error("Redirects forbidden");

    return handleService(req, async () => journal, env);
  };
  const api = serviceOwner(
    cfg,
    {
      authority: async () => ({
        routeVerified: true,
        consent: state.consent,
        stopped: false,
        human: false,
        lastInbound: state.last,
      }),
      snapshot: async () => snapshot,
      reserve: async () => {
        state.reserved++;
        const url = state.tamper
          ? "https://other.invalid/pay"
          : product === "mealdeck"
            ? "https://mealdeck.co.uk/whatsapp/checkout#token=" + "a".repeat(64)
            : product === "epos"
              ? "https://cafe1stalbans.co.uk/pay/" + ref + "?token=" + "b".repeat(40)
              : "https://motoresq.co.uk/booking/" + ref + "/quotes";
        return { session, reference: ref, expires: snapshot.expires, url };
      },
      requestTrial: async () => {
        state.trials++;
        return { session, reference: ref, accepted: true };
      },
      queuePrivate: async () => {
        state.queued++;
      },
    },
    send as typeof fetch,
  );

  const check = (ok: boolean) => {
    if (!ok) throw Error("Unexpected test transition");
  };
  const input =
    product === "motoresq"
      ? { kind: "location" as const, latitude: 51, longitude: 0 }
      : {
          kind: "text" as const,
          text:
            product === "unipathways"
              ? "book a trial"
              : product === "fastremit"
                ? "transfer money"
                : "view menu",
        };
  const entry = source
    ? await source.runWorker({
        product,
        mode: "synthetic",
        live: false,
        protocol: "service-v1",
        enquire: async (value, patch) => {
          if (
            Object.keys(patch).some(
              (k) => !["mode", "totalPence", "lines", "sourceRevision"].includes(k),
            )
          )
            throw Error("Unsafe source projection");
          Object.assign(snapshot, patch);
          return api.enquire(ctx(), value);
        },
      })
    : await api.enquire(ctx(), input);
  const testBinding = {
    product,
    scope,
    phoneId,
    wabaId,
    tenant: external,
    mode: "test",
    live: false,
    protocol: "service-v1",
  };

  // Exercise the actual product boundary on both review and confirmation, including replay.
  const mealClaim = async (
    key: ReturnType<typeof ctx>,
    intent: "review" | "confirm",
    approval?: Parameters<Owner["confirm"]>[1],
  ) => {
    if (!source || product !== "mealdeck") throw Error("MealDeck source required");
    return source.processClaim(
      {
        binding: testBinding,
        owner: { enquire: api.enquire, review: api.review, confirm: api.confirm, pause: api.pause },
        claim: async (id: string) =>
          id !== key.eventId
            ? null
            : {
                ...testBinding,
                ...key,
                ...approval,
                intent,
                sourceVerified: true,
                synthetic: true,
                stopped: false,
                human: false,
                consent: true,
                inbox: {
                  configured: true,
                  sessions: [
                    {
                      sessionId: session,
                      mode: "ai",
                      assignedTo: null,
                      supportReason: null,
                      lastInboundAt: new Date().toISOString(),
                      draft: { fulfilment: snapshot.mode === "kerbside" ? "curbside" : "pickup" },
                      orderBinding: null,
                      recentMessages: [],
                      heldReplies: [],
                    },
                  ],
                },
              },
      },
      key.eventId,
    );
  };
  const useMealWorker = product === "mealdeck" && !!source;
  const phases = [entry.action];
  const expected = {
    mealdeck: "menu",
    epos: "menu",
    unipathways: "trial",
    fastremit: "support",
    motoresq: "vehicle",
  };
  check(entry.action === expected[product]);
  if (product === "fastremit") {
    let blocked = false;
    try {
      await api.review(ctx(1));
    } catch (e) {
      blocked = e instanceof Error && e.message === "Support only";
    }
    check(blocked && state.reserved === 0 && state.queued === 0 && state.trials === 0);
    phases.push("transfer-blocked");
  } else {
    const review = useMealWorker
      ? ((await mealClaim(ctx(1), "review")) as Awaited<ReturnType<Owner["review"]>>)
      : await api.review(ctx(1));
    check(review.action === "review");
    const approval = {
      customerConfirmed: true as const,
      reviewedFingerprint: review.quote.fingerprint,
    };
    const key = ctx(2);
    const confirm = () =>
      useMealWorker ? mealClaim(key, "confirm", approval) : api.confirm(key, approval);
    const result = await confirm();
    check((await confirm()).action === "duplicate");
    phases.push("review", "duplicate-blocked");
    if (product === "unipathways") {
      check(result.stage === "accepted" && state.trials === 1 && !state.reserved && !state.queued);
      phases.push("trial-review");
    } else {
      check(result.stage === "checkout" && state.queued === 1 && state.reserved === 1);
      const receipt = await api.receipt(ctx(4), {
        kind: "status",
        status: "payment_verified",
        reference: ref,
      });
      check(receipt.stage === "payment_verified");
      phases.push("checkout-preview", "receipt-check");
    }
  }
  const stopContext = ctx(product === "fastremit" ? 1 : product === "unipathways" ? 4 : 5);
  const stopped = source
    ? await source.processClaim(
        {
          binding: testBinding,
          owner: { enquire: api.enquire, pause: api.pause },
          claim: async (id: string) =>
            id === stopContext.eventId
              ? {
                  ...stopContext,
                  ...testBinding,
                  sourceVerified: true,
                  synthetic: true,
                  stopped: true,
                }
              : null,
        },
        stopContext.eventId,
      )
    : await api.enquire(stopContext, { kind: "text", text: "STOP" });
  check(stopped.action === "suppress");
  return {
    product,
    mode: "synthetic",
    protocol: "service-v1",
    phases: [...phases, "opt-out"],
    live: false,
  };
}
export async function rehearsalResponse(req: Request) {
  const url = new URL(req.url),
    p = url.searchParams.get("wa-test") as Product;
  const origin = req.headers.get("origin");
  if (
    req.method !== "GET" ||
    !products.includes(p) ||
    url.searchParams.size !== 1 ||
    req.headers.has("authorization") ||
    (origin &&
      origin !== url.origin &&
      origin !== origins[p] &&
      (p === "fastremit" || origin !== origins[p].replace("https://", "https://www.")))
  )
    return new Response(null, { status: 404 });
  const headers = new Headers({
    "Cache-Control": "no-store",
    Vary: "Origin",
    "X-Content-Type-Options": "nosniff",
  });
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  try {
    return Response.json(await rehearse(p), { headers });
  } catch {
    return Response.json(
      { mode: "synthetic", live: false, error: "Test unavailable" },
      { headers, status: 503 },
    );
  }
}
