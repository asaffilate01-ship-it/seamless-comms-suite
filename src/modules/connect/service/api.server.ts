import type { ServiceDB } from "./database";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  bearerBinding,
  checkScope,
  permit,
  freshness,
  requestId,
  readBody,
  BridgeError,
  type Binding,
} from "../../ecosystem/bridge-core";
import { decide, requestSchema, senderId, type Snapshot } from "./flow";
import { products, type Product } from "./policy";
import { serviceReplies } from "../service-replies";
const routeSchema = z
  .object({
    binding: z.string().min(1),
    product: z.enum(products),
    workspace: z.uuid(),
    external: z.string().min(1),
    scope: z.string().min(1),
    phoneId: senderId,
    wabaId: senderId,
    // Retain the legacy field for parsing only so a stale mapping cannot take down other brands.
    supportOrigin: z.string().optional(),
    supportOnly: z.literal(true).optional(),
    eligibilityReviewed: z.literal(true).optional(),
  })
  .strict();
export function settings(env: NodeJS.ProcessEnv) {
  const rows = z
    .array(routeSchema)
    .max(100)
    .parse(JSON.parse(env.OQ_WA_SERVICES_JSON ?? "[]"));
  if (
    new Set(rows.map((r) => r.phoneId)).size !== rows.length ||
    new Set(rows.map((r) => r.binding)).size !== rows.length
  )
    throw new Error("Ambiguous routes");
  return rows;
}
export const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");
export type Scope = {
  tenant: string;
  product: Product;
  external: string;
  scope: string;
  binding: string;
  sender: string;
  session: string;
};
export type Journal = {
  read: (
    s: Scope,
    event: string,
  ) => Promise<
    { revision: number; snapshot: Snapshot } | { duplicate: number; digest: string } | null
  >;
  append: (
    s: Scope,
    revision: number,
    event: string,
    digest: string,
    kind: string,
    snapshot: Snapshot,
    limit: number,
  ) => Promise<number>;
};
function routeFor(
  b: Binding,
  scope: string,
  phoneId: string,
  wabaId: string,
  env: NodeJS.ProcessEnv,
) {
  const r = settings(env).find(
    (r) =>
      r.binding === b.id &&
      r.product === b.product &&
      r.external === b.externalTenant &&
      r.workspace === b.tenant &&
      r.scope === scope &&
      r.phoneId === phoneId &&
      r.wabaId === wabaId,
  );
  if (!r || b.allowedScopes.length !== 1 || b.contracts.length !== 1)
    throw new BridgeError(403, "Dedicated binding required");
  if (
    r.product === "fastremit" &&
    (!r.eligibilityReviewed || !r.supportOnly || r.supportOrigin !== undefined)
  )
    throw new BridgeError(403, "Support review pending");
  if (
    ["epos", "motoresq"].includes(r.product) &&
    !serviceReplies(
      b.tenant,
      {
        product_key: r.product,
        external_tenant_id: b.externalTenant,
        scope_kind: "location",
        scope_id: scope,
      },
      env.CAFE1_ST_ALBANS_WHATSAPP_BINDING,
    ).length
  )
    throw new BridgeError(403, "Incorrect site binding");
  return r;
}
const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
export async function handleService(
  req: Request,
  open: () => Promise<Journal>,
  env: NodeJS.ProcessEnv = process.env,
) {
  try {
    if (req.method !== "POST" || env.OQ_WA_SERVICES_ENABLED !== "true")
      return reply({ error: "Paused" }, 403);
    const b = bearerBinding(req, env);
    permit(b, "communication_event");
    freshness(req);
    const key = z.uuid().parse(requestId(req, true));
    const input = requestSchema.parse(JSON.parse(await readBody(req, 8192)));
    const { tenantId, scopeId, phoneId, wabaId, session, event, revision } = input;
    checkScope(b, tenantId, scopeId);
    const route = routeFor(b, scopeId, phoneId, wabaId, env);
    const s: Scope = {
      tenant: b.tenant,
      external: b.externalTenant,
      scope: scopeId,
      product: route.product,
      binding: b.id,
      sender: hash([route.product, b.externalTenant, scopeId, phoneId, wabaId]),
      session,
    };
    const digest = hash([s, input]);
    const db = await open(),
      row = await db.read(s, key);
    if (row && "duplicate" in row) {
      if (row.digest !== digest) return reply({ error: "Event conflict" }, 409);
      return reply({ product: s.product, revision: row.duplicate, action: "duplicate" });
    }
    if ((row?.revision ?? 0) !== revision) return reply({ error: "Reconcile session" }, 409);
    let decision;
    try {
      decision = decide(s.product, row?.snapshot, event, Date.now());
    } catch {
      return reply({ error: "Review current state" }, 409);
    }
    const version = await db.append(
      s,
      revision,
      key,
      digest,
      event.kind,
      decision.state,
      b.dailyLimit,
    );
    return version < 0
      ? reply({ product: s.product, revision: -version, action: "duplicate" })
      : reply({
          product: s.product,
          revision: version,
          action: decision.action,
          text: decision.text,
          stage: decision.state.stage,
        });
  } catch (e) {
    const status =
      e instanceof BridgeError
        ? e.status
        : e instanceof z.ZodError || e instanceof SyntaxError
          ? 422
          : 503;
    return reply({ error: "Service request declined" }, status);
  }
}
export async function openJournal(): Promise<Journal> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // This migration is staged. Generated DB types do not contain the new journal yet.
  const db = supabaseAdmin as unknown as ServiceDB;
  return {
    async read(s, event) {
      for (const capability of ["communication_event", "whatsapp.service"]) {
        const check = await db.rpc("connect_authorised", {
          p_tenant: s.tenant,
          p_product: s.product,
          p_external: s.external,
          p_capability: capability,
        });
        if (check.error || check.data !== true) throw new BridgeError(403, "Inactive");
      }
      const find = () =>
        db
          .from("connect_service_journal")
          .select("digest,revision,snapshot")
          .eq("tenant_id", s.tenant)
          .eq("binding_id", s.binding);
      const prior = await find().eq("event_id", event).maybeSingle();
      if (prior.error) throw Error("History unavailable");
      if (prior.data) return { duplicate: prior.data.revision, digest: prior.data.digest };
      const last = await find()
        .eq("sender_hash", s.sender)
        .eq("session_id", s.session)
        .order("revision", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (last.error) throw Error("Session unavailable");
      return last.data;
    },
    async append(s, revision, event, digest, kind, snapshot, limit) {
      const { data, error } = await db.rpc("connect_service_append", {
        p_tenant: s.tenant,
        p_product: s.product,
        p_external: s.external,
        p_scope: s.scope,
        p_binding: s.binding,
        p_sender: s.sender,
        p_session: s.session,
        p_revision: revision,
        p_event: event,
        p_digest: digest,
        p_kind: kind,
        p_snapshot: snapshot,
        p_limit: limit,
      });
      if (error?.code === "P0001") throw new BridgeError(409, "Session held");
      if (error || !Number.isInteger(data) || !data) throw Error("Uncertain result");
      return data;
    },
  };
}
