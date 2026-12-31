import { createHmac, timingSafeEqual } from "node:crypto";
import { directoryPartner } from "./directory-partner.mjs";

const requireValue = (ok) => {
  if (!ok) throw Error("Unavailable");
};
const same = (a, b) =>
  typeof a === "string" &&
  typeof b === "string" &&
  a.length >= 24 &&
  Buffer.byteLength(a) === Buffer.byteLength(b) &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b));
const reply = (value, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

async function raw(request) {
  const reader = request.body.getReader(),
    decoder = new TextDecoder();
  let size = 0,
    s = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return s + decoder.decode();
      size += value.length;
      requireValue(size <= 32768);
      s += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

// Reject duplicate aliases across tenants, including expired routes. Never
// recycle a recipient alias while it remains in the configuration.
export function activeMailRoutes(routes, now = Date.now()) {
  return routes.filter((r) => {
    const start = Date.parse(r.startsAt),
      end = Date.parse(r.endsAt);
    return (
      start <= now &&
      now < end &&
      end - start <= 86400000 &&
      typeof r.alias === "string" &&
      /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.alias) &&
      routes.filter((x) => x.alias?.toLowerCase() === r.alias.toLowerCase())
        .length === 1 &&
      r.sender &&
      r.tenant &&
      r.brand &&
      r.host &&
      /^marketing@[^@\s]+\.[^@\s]+$/.test(r.mailbox)
    );
  });
}

export function notice(body, headers, key, routes, now = Date.now()) {
  const id = headers.get("svix-id"),
    ts = headers.get("svix-timestamp");
  requireValue(
    id &&
      key?.startsWith("whsec_") &&
      key.length >= 32 &&
      /^\d+$/.test(ts) &&
      Math.abs(now - Number(ts) * 1000) < 300000,
  );
  const signature = createHmac("sha256", Buffer.from(key.slice(6), "base64"))
    .update(id + "." + ts + "." + body)
    .digest("base64");
  requireValue(
    headers
      .get("svix-signature")
      ?.split(" ")
      .some((x) => same(x, "v1," + signature)),
  );
  const e = JSON.parse(body);
  if (
    e.type !== "email.received" ||
    !Array.isArray(e.data?.to) ||
    e.data.to.length !== 1
  )
    return;
  const matches = routes.filter(
    (r) =>
      r.alias &&
      r.sender &&
      r.alias === e.data.to[0] &&
      r.sender === e.data.from &&
      /^marketing@/.test(r.mailbox),
  );
  if (matches.length !== 1 || !Number.isFinite(Date.parse(e.created_at)))
    return;
  const { tenant, brand, host, mailbox } = matches[0];
  if (
    matches[0].startsAt &&
    Date.parse(e.created_at) < Date.parse(matches[0].startsAt)
  )
    return;
  return {
    _tenant: tenant,
    _brand: brand,
    _host: host,
    _mailbox: mailbox,
    _received: new Date(e.created_at).toISOString(),
  };
}

// Read canonical provider state on every dispatch. A return URL cannot grant access.
export async function billing(c, env, op, send = fetch) {
  if (c.pilot === true) {
    requireValue(op === "status");
    return { status: "Internal pilot", enabled: true };
  }
  const {
    GROWTH_STRIPE_KEY: key,
    GROWTH_STRIPE_ACCOUNT: account,
    GROWTH_STRIPE_PRICE: price,
    GROWTH_RETURN_URL: back,
  } = env;
  if (!key || !account || !price || !c.customer || !back)
    return { status: "Billing off", enabled: false };
  requireValue(
    /^cus_[A-Za-z0-9]+$/.test(c.customer) &&
      /^price_[A-Za-z0-9]+$/.test(price) &&
      new URL(back).protocol === "https:",
  );
  const live = env.GROWTH_STRIPE_MODE === "live";
  requireValue(key.startsWith(live ? "sk_live_" : "sk_test_"));
  async function api(path, params) {
    const r = await send("https://api.stripe.com/v1/" + path, {
      method: params ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + key,
        "Stripe-Version": "2024-06-20",
        ...(params
          ? {
              "Idempotency-Key": [
                "growth",
                op,
                c.tenant,
                c.customer,
                price,
                Math.floor(Date.now() / 3600000),
              ].join("-"),
            }
          : {}),
      },
      body: params ? new URLSearchParams(params) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    requireValue(r.ok);
    return r.json();
  }
  requireValue((await api("account")).id === account);
  const customer = await api("customers/" + c.customer);
  requireValue(
    customer.id === c.customer &&
      customer.livemode === live &&
      customer.metadata?.growth_tenant === c.tenant,
  );
  const subs = await api(
    "subscriptions?status=all&limit=100&customer=" + c.customer,
  );
  requireValue(subs.has_more === false);
  const pending = subs.data.filter(
    (s) => !["canceled", "incomplete_expired"].includes(s.status),
  );
  const enabled =
    pending.length === 1 &&
    pending.some(
      (s) =>
        s.customer === c.customer &&
        s.livemode === live &&
        s.metadata?.growth_tenant === c.tenant &&
        s.status === "active" &&
        !s.pause_collection &&
        s.collection_method === "charge_automatically" &&
        s.current_period_end * 1000 > Date.now() &&
        s.items.data.length === 1 &&
        s.items.data[0].price.id === price &&
        s.items.data[0].quantity === 1,
    );
  if (pending.length) {
    if (op === "portal")
      return {
        url: (
          await api("billing_portal/sessions", {
            customer: c.customer,
            return_url: back,
          })
        ).url,
      };
    requireValue(op === "status");
    return { status: enabled ? "Subscribed" : "Payment review", enabled };
  }
  const p = await api("prices/" + price);
  requireValue(
    p.id === price &&
      p.active &&
      p.livemode === live &&
      p.currency === "gbp" &&
      p.unit_amount > 0 &&
      p.recurring?.usage_type === "licensed" &&
      p.recurring.interval_count === 1 &&
      ["month", "year"].includes(p.recurring.interval),
  );
  if (op === "status")
    return {
      status: "Available",
      enabled: false,
      amount:
        "£" + (p.unit_amount / 100).toFixed(2) + " per " + p.recurring.interval,
    };
  requireValue(op === "checkout");
  const open = await api(
    "checkout/sessions?status=open&customer=" + c.customer,
  );
  requireValue(!open.has_more);
  if (open.data.length) {
    requireValue(
      open.data.length === 1 &&
        open.data[0].metadata?.growth_price === price &&
        open.data[0].metadata?.growth_tenant === c.tenant,
    );
    return { url: open.data[0].url };
  }
  const session = await api("checkout/sessions", {
    mode: "subscription",
    customer: c.customer,
    "metadata[growth_tenant]": c.tenant,
    "metadata[growth_price]": price,
    "subscription_data[metadata][growth_tenant]": c.tenant,
    "line_items[0][price]": price,
    "line_items[0][quantity]": "1",
    success_url: back,
    cancel_url: back,
  });
  return { url: session.url };
}

export async function directoryRequest(
  request,
  env = process.env,
  send = fetch,
) {
  try {
    const query = new URL(request.url).searchParams,
      op = query.get("directory");
    const configs = JSON.parse(env.GROWTH_DIRECTORY_CONFIG || "[]");
    requireValue(Array.isArray(configs) && configs.length);
    const routes = activeMailRoutes(
      configs.flatMap((c) =>
        (c.mail || []).map((r) => ({ ...r, tenant: c.tenant, brand: c.brand })),
      ),
    );
    const body = await raw(request);
    async function rpc(name, data, token) {
      const key = token
        ? env.SUPABASE_PUBLISHABLE_KEY
        : env.SUPABASE_SERVICE_ROLE_KEY;
      requireValue(key && new URL(env.SUPABASE_URL).protocol === "https:");
      const response = await send(env.SUPABASE_URL + "/rest/v1/rpc/" + name, {
        method: "POST",
        headers: {
          apikey: key,
          Authorization: token || "Bearer " + key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
        redirect: "error",
        signal: AbortSignal.timeout(6000),
      });
      requireValue(response.ok);
      return response.json();
    }
    if (op === "mail") {
      const args = notice(
        body,
        request.headers,
        env.GROWTH_MAIL_SECRET,
        routes,
      );
      if (args) await rpc("growth_directory_notice", args);
      return reply({ received: true });
    }
    const worker = op === "tick" || op === "receipt";
    const data = worker ? { tenant: query.get("tenant") } : JSON.parse(body);
    const matches = configs.filter((c) => c.tenant && c.tenant === data.tenant);
    requireValue(matches.length === 1);
    const c = matches[0];
    if (worker) {
      const partners = c.partners?.filter((p) => p.host === query.get("host"));
      requireValue(partners?.length === 1);
      const partner = partners[0];
      requireValue(partner && partner.enabled === true);
      const gateway = directoryPartner(
        {
          ...partner,
          tenant: c.tenant,
          allowedOrigins: JSON.parse(env.GROWTH_DIRECTORY_ORIGINS || "[]"),
        },
        {
          rpc,
          send,
          entitled: async () => (await billing(c, env, "status", send)).enabled,
        },
      );
      if (op === "tick") {
        requireValue(
          same(env.GROWTH_WORKER_KEY, request.headers.get("x-growth-worker")),
        );
        return reply({ result: await gateway.tick() });
      }
      return reply({
        result: await gateway.receive(
          body,
          request.headers.get("x-growth-time"),
          request.headers.get("x-growth-signature"),
        ),
      });
    }
    const token = request.headers.get("authorization");
    requireValue(
      ["status", "checkout", "portal", "profiles"].includes(op) &&
        /^Bearer [^\s]+$/.test(token) &&
        c.brand &&
        data.brand === c.brand &&
        Number.isSafeInteger(data.revision),
    );
    const scope = {
      _tenant: c.tenant,
      _brand: c.brand,
      _revision: data.revision,
    };
    requireValue(
      Array.isArray(
        await rpc("growth_directory", { ...scope, _op: "list" }, token),
      ),
    );
    if (op === "profiles")
      return reply({ profiles: await profiles(c, env, send) });
    if (op !== "status")
      requireValue(
        (await rpc("growth_directory", { ...scope, _op: "owner" }, token)) ===
          true,
      );
    const plan = await billing(c, env, op, send);
    return reply({
      ...plan,
      mail: env.GROWTH_MAIL_SECRET
        ? routes
            .filter((r) => r.tenant === c.tenant)
            .map((r) => r.host + "|" + r.mailbox)
        : [],
    });
  } catch {
    return reply({ error: "Directory connection unavailable" }, 503);
  }
}

// Read-only checks against operator-pinned identities. No arbitrary URL, no publication transition.
export async function profiles(c, env, send = fetch) {
  const out = [];
  if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(c.domain || "")) return out;
  const get = async (url, headers = {}) => {
    const r = await send(url, {
      headers,
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
    requireValue(r.ok);
    return r;
  };
  if (/^[a-z0-9-]{2,140}$/.test(c.nationwideSlug || "")) {
    const url = "https://nationwidepages.co.uk/business/" + c.nationwideSlug;
    let matched = false;
    try {
      const r = await get(url);
      requireValue(r.headers.get("content-type")?.includes("text/html"));
      const reader = r.body.getReader(),
        decoder = new TextDecoder();
      let page = "";
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          requireValue(page.length + value.length <= 1024 * 1024);
          page += decoder.decode(value, { stream: true });
        }
        matched = Array.from(
          page.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi),
        ).some((m) => {
          try {
            return new URL(m[1]).hostname.replace(/^www\./, "") === c.domain;
          } catch {
            return false;
          }
        });
      } finally {
        await reader.cancel();
      }
    } catch {
      /* An unavailable public page needs manual review. */
    }
    out.push({ name: "Nationwide Pages", url, matched });
  }
  if (env.GROWTH_TRUSTPILOT_KEY && c.trustpilotId) {
    let matched = false;
    try {
      const r = await get(
        "https://api.trustpilot.com/v1/business-units/find?name=" +
          encodeURIComponent(c.domain),
        { apikey: env.GROWTH_TRUSTPILOT_KEY },
      );
      matched = (await r.json()).id === c.trustpilotId;
    } catch {
      /* A failed lookup is never proof of absence. */
    }
    out.push({
      name: "Trustpilot",
      url: "https://uk.trustpilot.com/review/" + c.domain,
      matched,
    });
  }
  return out;
}
