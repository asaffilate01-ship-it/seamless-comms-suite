import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { handleService, type Journal } from "../../src/modules/connect/service/api.server";
import { serviceOwner, type Summary } from "../../adapters/connect/service/owner";
import { predict, type Product } from "../../src/modules/connect/service/policy";
import { decide } from "../../src/modules/connect/service/flow";
import { verifiedTurns } from "../../adapters/connect/service/inbound";
import { lutonMenu, type BasketPort, type Basket } from "../../adapters/connect/service/food";
import { createHmac } from "node:crypto";
const uuid = () => crypto.randomUUID();
const db = new PGlite();
const query = async (sql: string, ...args: unknown[]) => (await db.query<any>(sql, args)).rows[0];
before(async () => {
  await db.exec(`create role anon;create role authenticated;create role service_role;
 create table granted(workspace uuid,product text,external text,primary key(workspace,product,external));
 create function connect_authorised(uuid,text,text,text) returns boolean language sql as $$
 select $4 in ('communication_event','whatsapp.service') and exists(select from granted where workspace=$1 and product=$2 and external=$3) $$;`);
  await db.exec(
    await readFile("supabase/migrations/20261226150000_connect_service_desk.sql", "utf8"),
  );
});
after(async () => {
  await db.close();
});
const journal: Journal = {
  async read(s, event) {
    const prev = await query(
      "select digest,revision from connect_service_journal where tenant_id=$1 and binding_id=$2 and event_id=$3",
      s.tenant,
      s.binding,
      event,
    );
    if (prev) return { duplicate: prev.revision, digest: prev.digest };
    return (
      (await query(
        "select revision,snapshot from connect_service_journal where tenant_id=$1 and binding_id=$2 and sender_hash=$3 and session_id=$4 order by revision desc limit 1",
        s.tenant,
        s.binding,
        s.sender,
        s.session,
      )) ?? null
    );
  },
  async append(s, revision, event, digest, kind, snapshot, limit) {
    return (
      await query(
        "select connect_service_append($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) n",
        s.tenant,
        s.product,
        s.external,
        s.scope,
        s.binding,
        s.sender,
        s.session,
        revision,
        event,
        digest,
        kind,
        JSON.stringify(snapshot),
        limit,
      )
    ).n;
  },
};
async function make(product: Product = "mealdeck", limit = 100, food?: BasketPort) {
  const tenant = product === "motoresq" ? "02ea0c9b-e50f-4cef-b59e-13fbdd27027a" : uuid(),
    external = product === "motoresq" ? "dcrdsarvdlqfcicgwymq" : "source",
    scope = "branch";
  await query(
    "insert into granted values ($1,$2,$3) on conflict do nothing",
    tenant,
    product,
    external,
  );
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
        dailyLimit: limit,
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
  const requests: string[] = [];
  const send = async (url: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(url, init);
    assert.equal(req.headers.get("x-connect-operation"), "service-v1");
    assert.equal(req.redirect, "error");
    requests.push(String(init?.body));
    return handleService(req, async () => journal, env);
  };
  const api = serviceOwner(
    cfg,
    {
      food,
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
  return { api, cfg, ctx, snapshot, ref, state, requests, env, route, tenant, session };
}
for (const product of ["mealdeck", "epos", "motoresq", "unipathways"] as const) {
  test(product + " · enquiry → reviewed quote → confirmation → site receipt", async () => {
    const { api, ctx, ref, state, requests } = await make(product);
    const initial = await api.enquire(
      ctx(),
      product === "motoresq"
        ? { kind: "location", latitude: 51.12345, longitude: -0.7777 }
        : { kind: "text", text: product === "unipathways" ? "book a trial" : "view menu" },
    );
    assert.equal(
      initial.action,
      product === "unipathways" ? "trial" : product === "motoresq" ? "vehicle" : "menu",
    );
    const review = await api.review(ctx(1));
    const approval = {
      customerConfirmed: true as const,
      reviewedFingerprint: review.quote.fingerprint,
    };
    const confirm = ctx(2);
    const result = await api.confirm(confirm, approval);
    assert.equal(result.revision, 4);
    assert.equal((await api.confirm(confirm, approval)).action, "duplicate");
    if (product === "unipathways") {
      assert.equal(result.stage, "accepted");
      assert.equal(state.trials, 1);
      assert.equal(state.queued, 0);
    } else {
      assert.equal(result.stage, "checkout");
      assert.equal(state.queued, 1);
      assert.equal(state.reserved, 1);
      await assert.rejects(
        api.receipt(ctx(4), { kind: "status", status: "accepted", reference: ref }),
      );
      await assert.rejects(
        api.receipt(ctx(4), { kind: "status", status: "payment_verified", reference: uuid() }),
      );
      let i = 4;
      for (const status of [
        "payment_verified",
        "accepted",
        ...(product === "motoresq" ? [] : ["ready"]),
        "completed",
      ] as const)
        assert.equal(
          (await api.receipt(ctx(i++), { kind: "status", status: status as any, reference: ref }))
            .stage,
          status,
        );
    }
    assert.doesNotMatch(
      requests.join(""),
      /https:|token=|51\.12345|view menu|morning|test|book a trial/,
    );
  });
}
test("MoneyBridge keeps guidance link-free pending domain verification", async () => {
  const { api, ctx, ref, env, route, state } = await make("fastremit");
  const r = await api.enquire(ctx(), { kind: "text", text: "send money" });
  assert.equal(r.action, "support");
  assert.doesNotMatch(r.text!, /https?:|www\./i);
  assert.match(r.text!, /open Help/);
  await assert.rejects(api.review(ctx(1)));
  await assert.rejects(api.receipt(ctx(1), { kind: "status", status: "checkout", reference: ref }));
  env.OQ_WA_SERVICES_JSON = JSON.stringify([
    { ...route, supportOrigin: "https://moneybridge.co.uk" },
  ]);
  await assert.rejects(api.enquire(ctx(1), { kind: "text", text: "HELP" }));
  env.OQ_WA_SERVICES_JSON = JSON.stringify([{ ...route, eligibilityReviewed: undefined }]);
  await assert.rejects(api.enquire(ctx(1), { kind: "text", text: "HELP" }));
  assert.equal(state.reserved, 0);
});
test("handover, opt-out and reply window are fail closed", async () => {
  const { api, ctx, state } = await make();
  state.last = Date.now() - 86400000;
  await assert.rejects(api.review(ctx()));
  state.last = Date.now();
  state.consent = false;
  await assert.rejects(api.review(ctx()));
  state.consent = true;
  assert.equal((await api.pause(ctx())).stage, "staff");
  await assert.rejects(api.review(ctx(1)));
  assert.equal((await api.enquire(ctx(1), { kind: "text", text: "STOP" })).stage, "stopped");
  await assert.rejects(api.review(ctx(2)));
});
test("price, slot, coverage, links and consent rechecked", async () => {
  const { api, ctx, snapshot, state } = await make("motoresq");
  const r = await api.review(ctx()),
    approval = { customerConfirmed: true as const, reviewedFingerprint: r.quote.fingerprint };
  snapshot.coverageVerified = false;
  await assert.rejects(api.confirm(ctx(1), approval));
  snapshot.coverageVerified = true;
  snapshot.totalPence++;
  await assert.rejects(api.confirm(ctx(1), approval));
  snapshot.totalPence--;
  snapshot.slot = "new";
  await assert.rejects(api.confirm(ctx(1), approval));
  snapshot.slot = "morning";
  state.consent = false;
  await assert.rejects(api.confirm(ctx(1), approval));
  assert.equal(state.reserved, 0);
  state.consent = true;
  state.tamper = true;
  await assert.rejects(api.confirm(ctx(1), approval));
  assert.equal(state.queued, 0);
});
test("idempotency conflicts, concurrent confirmation and stale revisions", async () => {
  const { api, ctx, state } = await make();
  const key = ctx();
  const r = await api.review(key);
  await assert.rejects(api.enquire(key, { kind: "text", text: "hello" }));
  const confirm = () =>
    api.confirm(ctx(1), { customerConfirmed: true, reviewedFingerprint: r.quote.fingerprint });
  const results = await Promise.allSettled([confirm(), confirm()]);
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(state.reserved, 1);
  assert.equal(state.queued, 1);
});
test("wrong branch, sender, account, expiry, extra fields, disabled gate, revoked entitlement", async () => {
  const { cfg, env, route, tenant, session } = await make("epos");
  const body = {
    tenantId: cfg.tenantId,
    scopeId: cfg.scopeId,
    wabaId: cfg.wabaId,
    phoneId: cfg.phoneId,
    session,
    revision: 0,
    event: { kind: "enquiry", intent: "menu" },
  };
  const request = (patch = {}, timestamp = Date.now(), secret = cfg.credential) =>
    handleService(
      new Request("https://example.invalid", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + secret,
          "idempotency-key": uuid(),
          "x-event-timestamp": String(timestamp),
        },
        body: JSON.stringify({ ...body, ...patch }),
      }),
      async () => journal,
      env,
    );
  for (const patch of [
    { scopeId: "other" },
    { tenantId: "bad" },
    { wabaId: "666" },
    { phoneId: "777" },
    { customer: "hidden" },
    { event: { kind: "confirm", url: "https://other.invalid" } },
  ])
    assert.equal((await request(patch)).ok, false);
  assert.equal((await request({}, 0)).status, 401);
  assert.equal((await request({}, Date.now(), uuid())).status, 401);
  env.OQ_WA_SERVICES_ENABLED = "false";
  assert.equal((await request()).status, 403);
  env.OQ_WA_SERVICES_ENABLED = "true";
  env.OQ_WA_SERVICES_JSON = JSON.stringify([route, route]);
  assert.equal((await request()).ok, false);
  env.OQ_WA_SERVICES_JSON = JSON.stringify([route]);
  env.CAFE1_ST_ALBANS_WHATSAPP_BINDING = "[]";
  assert.equal((await request()).status, 403);
  env.CAFE1_ST_ALBANS_WHATSAPP_BINDING = JSON.stringify([tenant, route.external, route.scope]);
  await query("delete from granted where workspace=$1", tenant);
  assert.equal((await request()).ok, false);
});
test("daily quota, staff override, locked table and RPC", async () => {
  const { api, ctx } = await make("epos", 1);
  await api.review(ctx());
  await assert.rejects(api.review(ctx(1)));
  assert.equal((await api.pause(ctx(1))).stage, "staff");
  for (const role of ["authenticated", "anon"]) {
    const r = await query(
      "select has_table_privilege($1,'connect_service_journal','select') t,has_function_privilege($1,'connect_service_append'::regproc::oid,'execute') f",
      role,
    );
    assert.deepEqual(r, { t: false, f: false });
  }
});
test("sensitive text and emergency never become commercial actions", () => {
  for (const s of [
    "otp 1234",
    "passport",
    "I am in danger",
    "jury menu",
    "scam",
    "call about an injured passenger",
  ])
    assert.equal(predict(s), "sensitive");
  assert.equal(predict("call me"), "callback");
  assert.equal(predict("order pickup"), "order");
  assert.throws(() =>
    decide(
      "mealdeck",
      undefined,
      { kind: "status", status: "payment_verified", reference: uuid() },
      Date.now(),
    ),
  );
});
test("signed pin to recovery guidance, callback and staff request without forwarding coordinates", async () => {
  const { api, ctx, cfg, requests, ref } = await make("motoresq");
  const secret = uuid();
  const message = {
    from: "447700900001",
    id: "synthetic",
    timestamp: String(Math.floor(Date.now() / 1000)),
    type: "location",
    location: { latitude: 51.333, longitude: -0.77 },
  };
  const entry = {
    id: cfg.wabaId,
    changes: [
      {
        field: "messages",
        value: { metadata: { phone_number_id: cfg.phoneId }, messages: [message, message] },
      },
    ],
  };
  const raw = JSON.stringify({ object: "whatsapp_business_account", entry: [entry] });
  const sign = (v: string) => "sha256=" + createHmac("sha256", secret).update(v).digest("hex");
  const registration = { phoneId: cfg.phoneId, wabaId: cfg.wabaId, secret };
  await assert.rejects(verifiedTurns(raw + " ", sign(raw), registration));
  const mixed = JSON.stringify({ entry: [entry, { ...entry, id: "3333" }] });
  await assert.rejects(verifiedTurns(mixed, sign(mixed), registration));
  const turns = await verifiedTurns(raw, sign(raw), registration);
  assert.equal(turns.length, 1);
  assert.equal((await api.enquire(ctx(), turns[0].source)).action, "vehicle");
  assert.equal(
    (await api.enquire(ctx(1), { kind: "text", text: "Call me please" })).action,
    "callback",
  );
  assert.equal(
    (await api.receipt(ctx(2), { kind: "status", status: "callback_requested", reference: ref }))
      .stage,
    "callback_requested",
  );
  assert.doesNotMatch(requests.join(""), /51\.333|447700900001|Call me/);
});
for (const product of ["epos", "mealdeck"] as const)
  test(product + " · public menu to basket with stale and duplicate protection", async () => {
    let basket: Basket = { version: 0, menuRevision: "", lines: [] };
    const fixture = await lutonMenu("branch", async (url, init) => {
      assert.equal(url, "https://mealdeck.co.uk/api/public/menu");
      assert.equal(init?.redirect, "error");
      return Response.json({
        available: true,
        checkedAt: new Date().toISOString(),
        items: [
          {
            sku: "simple",
            pricePence: 600,
            options: {},
            name: "Wrap",
            replacementPricePence: null,
          },
          {
            sku: "complex",
            pricePence: 400,
            options: { size: true },
            name: "Size required",
            replacementPricePence: null,
          },
        ],
      });
    });
    const source: BasketPort = {
      loadPublicMenu: async () => ({ ...fixture, product }),
      loadBasket: async () => basket,
      saveBasket: async (_, version, next) => {
        if (basket.version !== version) return false;
        basket = next;
        return true;
      },
    };
    const { api, ctx, requests } = await make(product, 100, source);
    const ask = (c: ReturnType<typeof ctx>, text: string) => api.enquire(c, { kind: "text", text });
    const menu = await ask(ctx(), "MENU");
    assert.match(menu.text!, /Wrap £6.00/);
    assert.doesNotMatch(menu.text!, /Size required/);
    const adding = ctx(1);
    assert.match((await ask(adding, "ADD 1 x 2")).text!, /£12.00/);
    assert.equal((await ask(adding, "ADD 1 x 2")).action, "duplicate");
    assert.equal(basket.lines[0].quantity, 2);
    assert.match((await ask(ctx(2), "REMOVE 1")).text!, /empty/);
    fixture.checkedAt = Date.now() - 70000;
    await assert.rejects(ask(ctx(3), "MENU"));
    assert.doesNotMatch(requests.join(""), /Wrap|simple|ADD/);
  });
import { siteLink } from "../../adapters/connect/service/site-link";
import { hasWrongServiceLink } from "../../src/modules/connect/service-replies";
test("site buttons are opt-in and have no customer details", () => {
  const c = {
    product: "mealdeck" as const,
    displayNumber: "+447700900001",
    enabled: true,
    verified: true,
  };
  assert.equal(siteLink("mealdeck", c), "https://wa.me/447700900001?text=MENU");
  assert.equal(siteLink("mealdeck", { ...c, enabled: false }), null);
  assert.equal(siteLink("mealdeck", { ...c, verified: false }), null);
  assert.equal(siteLink("epos", c), null);
  assert.equal(siteLink("fastremit", { ...c, product: "fastremit" }), null);
  assert.equal(
    siteLink("fastremit", { ...c, product: "fastremit", eligible: true }),
    "https://wa.me/447700900001?text=SUPPORT",
  );
});
test("private handoffs cannot be pasted as reusable manual replies", () => {
  for (const u of [
    "mealdeck.co.uk/whatsapp/checkout#token=invalid",
    "cafe1stalbans.co.uk/pay/test",
    "motoresq.co.uk/booking/test/quotes",
  ])
    assert.equal(hasWrongServiceLink("see https://" + u, []), true);
});

// Optional integration matrix. Only import trusted local checkouts, never download source at runtime.
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const sourceRoot = process.env.OQ_WHATSAPP_SOURCE_ROOT;
const peers = {
  mealdeck: "pixel-perfect-71",
  epos: "cafe1-connect-dash",
  unipathways: "ascent-education-cloud",
  fastremit: "screen-shot-magic-526",
  motoresq: "all-road-aid",
};
if (sourceRoot)
  for (const key of Object.keys(peers) as Product[])
    test("source to service journal " + key, async () => {
      const load = (path: string) =>
        import(pathToFileURL(resolve(sourceRoot, peers[key], path)).href);
      const { api, cfg, ctx, snapshot, ref, state, requests } = await make(key);
      let input:
        | { kind: "text"; text: string }
        | { kind: "location"; latitude: number; longitude: number } = {
        kind: "text",
        text: "view menu",
      };
      if (key === "mealdeck") {
        const { createWhatsAppDraft, advanceWhatsAppConversation } = await load(
          "src/lib/mealdeck-whatsapp-conversation.ts",
        );
        const { launchMenuBrands } = await load("src/lib/launch-menu-catalogue.ts");
        const { launchMenuBasketDisplayPrice } = await load(
          "src/lib/launch-menu-display-prices.ts",
        );
        const sku = "moktl-desserts-biscoff-milkcake";
        const item = launchMenuBrands
          .flatMap((brand: any) => brand.sections)
          .flatMap((section: any) => section.items)
          .find((i: any) => i.id === sku);
        const menu = {
          available: true,
          checkedAt: new Date().toISOString(),
          items: [
            {
              sku,
              name: item.name,
              description: null,
              pricePence: item.pricePence,
              options: {},
              replacementPricePence: null,
            },
          ],
        };
        let draft = {
          ...createWhatsAppDraft(),
          stage: "menu",
          customer: { name: "Test", phone: "+447700900000" },
          orderUpdatesConsent: true,
        };
        const step = (value: object) =>
          advanceWhatsAppConversation(draft, value, menu, {
            available: true,
            estimateMinutes: 25,
            guestEligible: true,
          });
        draft = step({
          text: "Biscoff milkcake",
          proposal: {
            intent: "add_item",
            brandId: "moktl",
            itemId: sku,
            quantity: 2,
            lineNumber: null,
            selections: [],
            crossSelections: [],
          },
        }).draft;
        for (const verb of ["save_item", "review", "cutlery:no", "bags:1"])
          draft = step({ text: "", actionId: "mdw:" + draft.revision + ":" + verb }).draft;
        draft = step({ text: "none" }).draft;
        assert.equal(step({ text: "I paid" }).requestCheckout, false);
        const confirmed = step({ text: "", actionId: "mdw:" + draft.revision + ":confirm_review" });
        assert.equal(confirmed.requestCheckout, true);
        snapshot.mode = confirmed.draft.fulfilment === "curbside" ? "kerbside" : "pickup";
        snapshot.totalPence = launchMenuBasketDisplayPrice(
          confirmed.draft.picks,
        ).itemsSubtotalPence;
        snapshot.lines = confirmed.draft.picks.map((p: any) => ({
          sku: p.itemId,
          units: p.quantity,
          options: [],
        }));
        snapshot.sourceRevision = String(confirmed.draft.revision);
        assert.equal(snapshot.totalPence, 2 * item.pricePence);
      }
      if (key === "epos") {
        const { nextOrderStep } = await load("src/lib/whatsapp-order.ts");
        const basket = {
          site: "cafe1",
          audience: "public",
          identityVerified: false,
          mode: "pickup",
          basketVersion: "1",
          extrasReviewed: true,
          amountDue: 920,
          settled: false,
        } as const;
        assert.equal(nextOrderStep({ ...basket, audience: "juror" }), "secure-portal");
        assert.equal(nextOrderStep(basket), "confirm-items-fees-and-total");
        snapshot.totalPence = basket.amountDue;
        snapshot.sourceRevision = basket.basketVersion;
        assert.equal(
          nextOrderStep({ ...basket, confirmedVersion: "1", orderId: ref }),
          "create-hosted-checkout",
        );
      }
      const change = {
        field: "messages",
        value: {
          messaging_product: "whatsapp",
          metadata: { phone_number_id: cfg.phoneId },
          messages: [
            {
              type: "text",
              id: "wamid.fixture",
              timestamp: String(Math.floor(Date.now() / 1000)),
              from: "447700900000",
              text: { body: key === "fastremit" ? "transfer money" : "book a trial" },
            },
          ],
        },
      };
      const entry = { id: cfg.wabaId, changes: [change] };
      if (key === "unipathways") {
        const { parseInboundEvents, verifyWebhookSignature } = await load(
          "supabase/functions/_shared/unipathway-whatsapp-ingress.ts",
        );
        const msg = { object: "whatsapp_business_account", entry: [entry] };
        const buf = Buffer.from(JSON.stringify(msg)),
          secret = uuid(),
          signature = "sha256=" + createHmac("sha256", secret).update(buf).digest("hex");
        assert.equal(await verifyWebhookSignature(buf, signature, secret), true);
        assert.equal(await verifyWebhookSignature(buf, signature, uuid()), false);
        assert.equal(parseInboundEvents(msg, "1234567891", Date.now()).length, 0);
        input.text = parseInboundEvents(msg, cfg.phoneId, Date.now())[0].body;
      }
      if (key === "fastremit") {
        const { moneyBridgeDestination, moneyBridgeGuidance } = await load(
          "src/lib/whatsapp-support.ts",
        );
        assert.ok(moneyBridgeDestination(entry, change, cfg.phoneId, cfg.wabaId));
        assert.ok(!moneyBridgeDestination(entry, change, cfg.phoneId, "9999999"));
        input.text = change.value.messages[0].text.body;
        assert.match(moneyBridgeGuidance(input.text), /website or app/);
      }
      if (key === "motoresq") {
        const { validateWhatsAppUrgentIntake } = await load(
          "supabase/functions/_shared/whatsapp-intake.ts",
        );
        const intake = {
          service_type: "tow",
          region: "UK",
          pickup_address: "Example Road",
          pickup_lat: "51.12111",
          pickup_lng: "-0.3",
          vehicle_make: "Test",
          vehicle_model: "Model",
          description: "Synthetic vehicle issue",
          vehicle_mobile: "false",
          people_count: "1",
          dropoff_address: "Example Garage",
          dropoff_lat: "51.13333",
          dropoff_lng: "-0.33",
        };
        assert.equal(validateWhatsAppUrgentIntake({ ...intake, pickup_lat: "91" }).ok, false);
        const info = validateWhatsAppUrgentIntake(intake);
        assert.ok(info.ok);
        input = {
          kind: "location",
          latitude: +info.details.pickup_lat,
          longitude: +info.details.pickup_lng,
        };
      }
      const first = await api.enquire(ctx(), input);
      assert.equal(
        first.action,
        {
          mealdeck: "menu",
          epos: "menu",
          motoresq: "vehicle",
          unipathways: "trial",
          fastremit: "support",
        }[key],
      );
      if (key === "fastremit") {
        await assert.rejects(api.review(ctx(1)));
        await assert.rejects(
          api.receipt(ctx(1), { kind: "status", status: "checkout", reference: ref }),
        );
        assert.equal(state.reserved + state.trials + state.queued, 0);
      } else {
        const review = await api.review(ctx(1));
        assert.equal(review.quote.totalPence, snapshot.totalPence);
        const conf = {
          customerConfirmed: true as const,
          reviewedFingerprint: review.quote.fingerprint,
        };
        const ev = ctx(2);
        const done = await api.confirm(ev, conf);
        assert.equal((await api.confirm(ev, conf)).action, "duplicate");
        if (key === "unipathways") {
          assert.equal(done.stage, "accepted");
          assert.equal(state.trials, 1);
          assert.equal(state.queued, 0);
        } else {
          assert.equal(done.stage, "checkout");
          assert.equal(state.queued, 1);
          assert.equal(state.reserved, 1);
          await assert.rejects(
            api.receipt(ctx(4), { kind: "status", reference: uuid(), status: "payment_verified" }),
          );
          assert.equal(
            (
              await api.receipt(ctx(4), {
                kind: "status",
                reference: ref,
                status: "payment_verified",
              })
            ).stage,
            "payment_verified",
          );
        }
      }
      assert.equal(
        (
          await api.enquire(ctx(key === "fastremit" ? 1 : key === "unipathways" ? 4 : 5), {
            kind: "text",
            text: "STOP",
          })
        ).action,
        "suppress",
      );
      assert.doesNotMatch(
        requests.join(""),
        /447700900000|51\.12111|Example Road|https:|token=|book a trial|transfer money|milkcake/,
      );
    });
