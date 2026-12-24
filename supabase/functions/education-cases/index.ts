// The institution owns this function. Never relay a staff access token to the mail service.
export async function gateway(
  request: Request,
  env: (key: string) => string | undefined,
  send: typeof fetch = fetch,
) {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers":
      "authorization,apikey,content-type,x-client-info",
    "Access-Control-Allow-Methods": "OPTIONS,POST",
    "Cache-Control": "no-store",
    "Content-Type": "application/json",
  };
  if (request.method === "OPTIONS") return new Response(null, { headers });
  const denied = () =>
    new Response('{"error":"Staff access or MFA required"}', {
      status: 403,
      headers,
    });
  try {
    const bearer = request.headers.get("authorization") || "";
    if (
      request.method !== "POST" ||
      !bearer.startsWith("Bearer ") ||
      Number(request.headers.get("content-length")) > 800000
    )
      return denied();
    const auth = await send(env("SUPABASE_URL") + "/auth/v1/user", {
      headers: { Authorization: bearer, apikey: env("SUPABASE_ANON_KEY")! },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!auth.ok) return denied();
    const user = await auth.json();
    const token = bearer
      .slice(7)
      .split(".")[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    const claims = JSON.parse(
      atob(token.padEnd(Math.ceil(token.length / 4) * 4, "=")),
    );
    if (
      !user.id ||
      claims.sub !== user.id ||
      claims.aal !== "aal2" ||
      !user.factors?.some((f: { status: string }) => f.status === "verified")
    )
      return denied();
    const raw = await request.text();
    if (raw.length > 800000) return denied();
    const { brand, payload } = JSON.parse(raw);
    if (!['omniqora'].includes(brand)) return denied();
    const access = user.app_metadata?.education_cases?.[brand];
    if (
      !access ||
      !["manager", "agent", "sender", "audit"].includes(access.role) ||
      !access.centre
    )
      return denied();
    const prefix = "CASES_" + brand.toUpperCase() + "_";
    const key = env(prefix + "KEY"),
      origin = env(prefix + "ORIGIN");
    if (
      !origin ||
      !/^https:\/\/[a-z0-9.-]+$/.test(origin) ||
      !key ||
      !/^[a-f0-9]{64}$/.test(key) ||
      env(prefix + "CENTRE") !== access.centre
    )
      return denied();
    const timestamp = String(Date.now()),
      nonce = crypto.randomUUID(),
      enc = new TextEncoder();
    const body = JSON.stringify({
      user: user.id,
      brand,
      centre: access.centre,
      role: access.role,
      payload,
    });
    const signing = await crypto.subtle.importKey(
      "raw",
      enc.encode(key),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const signed = await crypto.subtle.sign(
      "HMAC",
      signing,
      enc.encode("cases-v1./staff." + timestamp + "." + nonce + "." + body),
    );
    const signature = Array.from(new Uint8Array(signed), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
    const reply = await send(origin + "/staff", {
      method: "POST",
      body,
      headers: {
        "content-type": "application/json",
        "x-case-signature": signature,
        "x-case-time": timestamp,
        "x-case-id": nonce,
      },
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (![200, 409].includes(reply.status)) return denied();
    return new Response(reply.body, { status: reply.status, headers });
  } catch {
    return denied();
  }
}

Deno.serve((request:Request)=>gateway(request,key=>Deno.env.get(key)))
