import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { rehearse } from "../src/modules/connect/service/rehearsal.server.ts";
import { expectedPhases } from "../src/modules/connect/service/hub/whatsapp.ts";
import { randomUUID, sign } from "node:crypto";
import assert from "node:assert/strict";

const peers = {
  mealdeck: "pixel-perfect-71",
  epos: "cafe1-connect-dash",
  unipathways: "ascent-education-cloud",
  fastremit: "screen-shot-magic-526",
  motoresq: "all-road-aid",
};
export const products = Object.freeze(Object.keys(peers));
export const endpoint = "https://omniqora-ai.amersaleem.chatgpt.site/api/whatsapp/workers";
export async function processSource(root, product) {
  if (!root || !products.includes(product))
    throw Error("A trusted checkout and a supported product are required");
  const worker = await import(
    pathToFileURL(resolve(root, peers[product], "workers/omniqora-whatsapp.server.mjs")).href
  );
  const stages = [];
  const result = await rehearse(product, worker, (stage) => stages.push(stage));
  assert.equal(result.product, product);
  assert.equal(result.live, false);
  assert.deepEqual(result.phases, expectedPhases(product));
  return { product, stages, run: randomUUID(), mode: "synthetic" };
}
// A separate server transport holds Site access. It never reaches a product worker.
// Only opaque run IDs and reviewed stage codes enter the shared journal.
export function envelope(receipt, privateKey, operation = "record", at = Date.now()) {
  const { product, run, mode, stages } = receipt;
  if (
    !products.includes(product) ||
    mode !== "synthetic" ||
    !["record", "read"].includes(operation)
  )
    throw Error("Invalid test receipt");
  const commercial = ["enquiry", "review", "confirmed", "checkout", "payment_verified", "stopped"];
  const expected =
    product === "fastremit"
      ? ["enquiry", "stopped"]
      : product === "unipathways"
        ? ["enquiry", "review", "confirmed", "accepted", "stopped"]
        : commercial;
  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(run) ||
    JSON.stringify(stages) !== JSON.stringify(expected)
  )
    throw Error("Invalid checkpoint");
  const body = JSON.stringify({
    version: 1,
    product,
    run,
    mode,
    operation,
    at,
    stages: operation === "record" ? stages : [],
  });
  const signature = sign("sha256", Buffer.from(body), {
    key: privateKey,
    dsaEncoding: "ieee-p1363",
  }).toString("base64url");
  return {
    method: "POST",
    body,
    headers: { "Content-Type": "application/json", "X-Worker-Signature": signature },
  };
}
export async function publishReceipt(
  receipt,
  privateKey,
  siteAccess,
  operation = "record",
  transport = fetch,
) {
  if (!siteAccess) throw Error("Missing private test access");
  const req = envelope(receipt, privateKey, operation);
  const res = await transport(endpoint, {
    ...req,
    headers: { ...req.headers, "OAI-Sites-Authorization": "Bearer " + siteAccess },
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw Error("Journal unavailable. Reconcile the original run.");
  const data = await res.json();
  if (
    data.product !== receipt.product ||
    data.run !== receipt.run ||
    data.live !== false ||
    data.mode !== "synthetic" ||
    JSON.stringify(data.stages) !== JSON.stringify(receipt.stages) ||
    !["stored", "duplicate", "read"].includes(data.result) ||
    (operation === "read") !== (data.result === "read")
  )
    throw Error("Receipt mismatch");
  return data;
}
