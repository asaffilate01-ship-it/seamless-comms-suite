import { createServer } from "node:http";
import { GoogleAuth } from "google-auth-library";
import { appId, verify } from "./verifier.mjs";
const env = process.env,
  base = new URL(env.SUPABASE_URL);
if (base.protocol !== "https:" || !env.SUPABASE_SERVICE_ROLE_KEY || !env.SUPABASE_PUBLISHABLE_KEY)
  throw Error("Missing verifier configuration");
const google = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/playintegrity"] });
async function decodePlay(token) {
  const result = await google.request({
    url: "https://playintegrity.googleapis.com/v1/" + appId + ":decodeIntegrityToken",
    method: "POST",
    data: { integrityToken: token },
    timeout: 12000,
    retry: false,
  });
  return result.data.tokenPayloadExternal;
}
async function request(path, body, bearer) {
  const key = body ? env.SUPABASE_SERVICE_ROLE_KEY : env.SUPABASE_PUBLISHABLE_KEY;
  const response = await fetch(new URL(path, base), {
    method: body ? "POST" : "GET",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: {
      "Content-Type": "application/json",
      apikey: key,
      Authorization: bearer || "Bearer " + key,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw Error("Denied");
  return response.json();
}
createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (
    !["https://localhost", "capacitor://localhost"].includes(req.headers.origin) ||
    req.url !== "/verify"
  )
    return res.writeHead(403).end();
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Headers", "content-type, authorization");
  res.setHeader("Access-Control-Allow-Methods", "POST");
  if (req.method === "OPTIONS") return res.writeHead(204).end();
  if (req.method !== "POST" || !/^Bearer [^ ]+$/.test(req.headers.authorization || ""))
    return res.writeHead(401).end();
  try {
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 65536) throw Error();
      chunks.push(chunk);
    }
    const input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const { t, d, n, proof } = input;
    if (
      ![t, d, n].every((x) => typeof x === "string" && /^[a-f0-9-]{36}$/.test(x)) ||
      typeof proof !== "string" ||
      !/^[a-f0-9]{64}$/.test(proof)
    )
      throw Error();
    const { id: u } = await request("/auth/v1/user", undefined, req.headers.authorization);
    if (!u) throw Error();
    const expected = { t, u, d, n, proof };
    const prior = await request("/rest/v1/rpc/vx_integrity_context", expected);
    const verdict = await verify(input, prior, expected, env, decodePlay);
    const checked = await request("/rest/v1/rpc/vx_integrity_finish", { ...expected, ...verdict });
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ checked }));
  } catch {
    res.writeHead(403).end();
  }
}).listen(Number(env.PORT || 9028), "127.0.0.1");
