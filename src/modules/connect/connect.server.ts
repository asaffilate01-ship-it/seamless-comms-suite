// @ts-nocheck -- generated database types lag behind this module's newer columns; runtime queries are validated server-side.
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";
import voiceAnswers from "./voice-answers.json";
import { BridgeError, voiceBinding, bearerBinding, checkScope, permit, freshness, readBody, requestId } from "@/modules/ecosystem/bridge-core";
import { dispatchWhatsApp } from "./dispatch.server";
import { connectManifest, receiptAllowed } from "./product-manifests";

const id = z.string().min(1).max(100).regex(/^[A-Za-z0-9_.:-]+$/);
const phone = z.string().min(7).max(20).regex(/^\+?[0-9]+$/);
const message = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("template"),
    templateName: z.string().min(1).max(512).regex(/^[a-z0-9_]+$/),
    language: z.string().min(2).max(20).default("en_GB"),
    components: z.array(z.record(z.string(), z.unknown())).max(10).default([]),
    fallbackText: z.string().max(4096).optional(),
  }).strict(),
  z.object({
    kind: z.literal("text"),
    text: z.string().min(1).max(4096),
  }).strict(),
]);

const eventSchema = z.object({
  tenantId: id,
  scopeId: id,
  scopeKind: z.enum(["platform","tenant","location","department"]).optional(),
  eventType: id,
  recipient: z.object({ phone, name: z.string().max(120).optional() }).strict().optional(),
  message: message.optional(),
  metadata: z.record(z.string(), z.unknown()).default({}),
}).strict();

function response(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
}

async function selectChannel(
  db: Awaited<ReturnType<typeof admin>>,
  tenantId: string,
  product: string,
  externalTenant: string,
  scopeId: string,
  scopeKind?: string,
) {
  const base = () => db
    .from("whatsapp_channels")
    .select("id, tenant_id, phone_number_id, access_token, product_key, external_tenant_id, scope_id, scope_kind, is_primary, outbound_enabled, status")
    .eq("tenant_id", tenantId)
    .eq("product_key", product)
    .eq("external_tenant_id", externalTenant)
    .eq("outbound_enabled", true)
    .eq("status", "configured");

  const query = base();
  const { data, error } = await (scopeKind ? query.eq("scope_kind", scopeKind) : query);
  if (error) throw new BridgeError(503, "Sender lookup unavailable");
  const exact = (data ?? []).filter(ch => (ch.scope_id ?? ch.external_tenant_id) === scopeId);
  if (new Set(exact.map(ch => ch.scope_kind)).size !== 1) return null;
  const matches = exact.length === 1 ? exact : exact.filter(ch => ch.is_primary);
  return matches.length === 1 ? matches[0] : null;
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function ensureConversation(
  db: Awaited<ReturnType<typeof admin>>,
  tenantId: string,
  channelId: string,
  waId: string,
  name?: string,
) {
  const { data: contact, error: contactError } = await db
    .from("contacts")
    .upsert(
      { tenant_id: tenantId, wa_id: waId, display_name: name ?? null },
      { onConflict: "tenant_id,wa_id" },
    )
    .select("id")
    .single();
  if (contactError || !contact) throw new BridgeError(503, "Contact record could not be prepared");

  const { data: open } = await db
    .from("conversations")
    .select("id, last_inbound_at")
    .eq("tenant_id", tenantId)
    .eq("contact_id", contact.id)
    .eq("channel_id", channelId)
    .eq("status", "open")
    .maybeSingle();

  if (open) return open;

  const { data: created, error } = await db
    .from("conversations")
    .insert({ tenant_id: tenantId, contact_id: contact.id, channel_id: channelId, status: "open" })
    .select("id, last_inbound_at")
    .single();
  if (error || !created) throw new BridgeError(503, "Conversation could not be prepared");
  return created;
}

export async function serveVoice(request: Request, open = admin, env = process.env) {
  try {
    const b = voiceBinding(request, env);
    freshness(request);
    const op = request.headers.get("x-connect-operation");
    const knowledge = op === "voice-answers-v1";
    if (request.method !== "POST" || (!knowledge && op !== "voice-review-v1")) return response({error:"Invalid operation"},400);
    const scope = z.object({tenantId:id,scopeId:id});
    const schema = knowledge ? scope.strict() : scope.extend({channel:z.enum(["phone","whatsapp"])}).strict();
    const input = schema.parse(JSON.parse(await readBody(request, 1024)));
    checkScope(b,input.tenantId,input.scopeId);
    const key = knowledge ? null : z.string().regex(/^voice-[a-f0-9]{64}$/).parse(requestId(request,true));
    const db = await open();
    const entitlement = await db.rpc("connect_authorised", {
      p_tenant:b.tenant,p_product:b.product,p_external:b.externalTenant,p_capability:"communication_event"
    });
    if (entitlement.error || entitlement.data !== true) return response({error:"Voice service inactive"},403);
    if (knowledge) return response(voiceAnswers);
    const eventType = input.channel === "phone" ? "voice.phone.review" : "voice.whatsapp.review";
    const lookup = () => db.from("communication_events").select("event_type,external_tenant_id,scope_id,direction")
      .eq("tenant_id",b.tenant).eq("product_key",b.product).eq("source_event_id",key).maybeSingle();
    let existing = await lookup();
    if (existing.error) throw Error();
    if (!existing.data) {
      const write = await db.from("communication_events").insert({
        tenant_id:b.tenant,product_key:b.product,external_tenant_id:b.externalTenant,scope_id:input.scopeId,
        source_event_id:key,event_type:eventType,direction:"source_to_connect",status:"queued",metadata:{}
      });
      if (write.error && write.error.code !== "23505") throw Error();
      existing = await lookup();
    }
    if (existing.error || !existing.data) throw Error();
    const row=existing.data;
    if (row.event_type!==eventType || row.external_tenant_id!==b.externalTenant ||
      row.scope_id!==input.scopeId || row.direction!=="source_to_connect") return response({error:"Conflicting case"},409);
    return response({contract:op,key,result:"recorded"});
  } catch (error) {
    return response({error:"Voice request unavailable"},error instanceof BridgeError ? error.status :
      error instanceof SyntaxError || error instanceof z.ZodError ? 422 : 503);
  }
}

export async function serveConnectEvent(request: Request) {
  if (["voice-review-v1","voice-answers-v1"].includes(request.headers.get("x-connect-operation") ?? "")) return serveVoice(request);
  let eventRowId: string | null = null;
  try {
    const binding = bearerBinding(request);
    permit(binding, "communication_event");
    freshness(request);
    const raw = await readBody(request, 131072);
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { throw new BridgeError(400, "Invalid JSON"); }
    if (request.headers.get("x-connect-operation") === "inbox") {
      if (!binding.connectInbox || connectManifest(binding.product)?.receiptOnly || binding.product === "nafsi" || !connectManifest(binding.product))
        throw new BridgeError(403, "Inbound consumption is not enabled");
      const lease = z.object({ eventId: z.string().uuid(), lease: z.string().uuid() });
      const operation = z.discriminatedUnion("action", [
        z.object({ action: z.literal("claim"), tenantId: id, scopeId: id }).strict(),
        lease.extend({ action: z.literal("ack"), tenantId: id, scopeId: id }).strict(),
        lease.extend({ action: z.literal("retry"), tenantId: id, scopeId: id }).strict(),
      ]).parse(parsed);
      checkScope(binding, operation.tenantId, operation.scopeId);
      const db = await admin();
      const { data, error } = await db.rpc("connect_consume", {
        p_tenant: binding.tenant, p_product: binding.product, p_external: binding.externalTenant,
        p_scope: operation.scopeId, p_consumer: binding.id, p_action: operation.action,
        p_event: operation.action === "claim" ? null : operation.eventId,
        p_token: operation.action === "claim" ? null : operation.lease,
      });
      if (error?.code === "P0001") throw new BridgeError(409, "Lease is no longer valid");
      if (error) throw new BridgeError(503, "Inbox unavailable");
      return response({ result: data });
    }
    const input = eventSchema.parse(parsed);
    checkScope(binding, input.tenantId, input.scopeId);

    const manifest = connectManifest(binding.product);
    if (!manifest?.events.includes(input.eventType)) {
      throw new BridgeError(422, "Event is not enabled by this product's Connect manifest");
    }

    if (!receiptAllowed(binding.product,input))
      throw new BridgeError(403, "Pilot accepts event labels only");
    if (!!input.recipient !== !!input.message) throw new BridgeError(422, "Recipient and message must be paired");
    const sourceEventId = requestId(request, true)!;
    const db = await admin();

    const entitlement = await db.rpc("connect_authorised", {
      p_tenant: binding.tenant, p_product: binding.product, p_external: binding.externalTenant,
      p_capability: "communication_event",
    });
    if (entitlement.error) throw new BridgeError(503, "Factory authorisation unavailable");
    if (entitlement.data !== true) throw new BridgeError(403, "Inactive Connect entitlement");
    const { data: prior, error: priorError } = await db
      .from("communication_events")
      .select("id, status, last_error, external_tenant_id, scope_id, direction, event_type")
      .eq("tenant_id", binding.tenant)
      .eq("product_key", binding.product)
      .eq("source_event_id", sourceEventId)
      .maybeSingle();
    if (priorError) throw new BridgeError(503, "Event lookup unavailable");
    if (prior && (prior.external_tenant_id !== binding.externalTenant || prior.scope_id !== input.scopeId ||
      prior.direction !== "source_to_connect" || prior.event_type !== input.eventType))
      throw new BridgeError(409, "Event key already in use");
    if (prior) return response({ id: prior.id, status: prior.status, idempotent: true }, 200);

    const { data: inserted, error: insertError } = await db
      .from("communication_events")
      .insert({
        tenant_id: binding.tenant,
        product_key: binding.product,
        external_tenant_id: binding.externalTenant,
        scope_id: input.scopeId,
        source_event_id: sourceEventId,
        event_type: input.eventType,
        direction: "source_to_connect",
        recipient: (input.recipient ?? null) as Json,
        message: (input.message ?? null) as Json,
        metadata: input.metadata as Json,
        status: "queued",
      })
      .select("id")
      .single();
    if (insertError || !inserted) throw new BridgeError(503, "Connect event could not be queued");
    eventRowId = inserted.id;

    if (!input.recipient || !input.message) {
      return response({ id: eventRowId, status: "queued" }, 202);
    }

    const channel = await selectChannel(db, binding.tenant, binding.product, binding.externalTenant, input.scopeId, input.scopeKind);
    if (!channel) {
      await db.from("communication_events").update({ status: "blocked", last_error: "No configured WhatsApp channel for scope", updated_at: new Date().toISOString() }).eq("id", eventRowId);
      return response({ id: eventRowId, status: "blocked", reason: "No WhatsApp number is configured for this SaaS tenant/scope" }, 409);
    }

    const waId = input.recipient.phone.replace(/^\+/, "");
    const conv = await ensureConversation(db, binding.tenant, channel.id, waId, input.recipient.name);

    const msg = input.message;
    const result = await dispatchWhatsApp({
      tenant: binding.tenant, channel, to: waId, thread: conv.id, event: inserted.id, attempt: inserted.id,
      text: msg.kind === "text" ? msg.text : msg.fallbackText ?? `[template: ${msg.templateName}]`,
      template: msg.kind === "template" ? {
        name: msg.templateName, language: { code: msg.language }, components: msg.components,
      } : undefined,
    });
    if (result.status === "blocked" || result.status === "failed") {
      const { error } = await db.from("communication_events").update({
        status: result.status, last_error: result.status === "blocked" ? "Dispatch policy denied" : "Provider refused",
        updated_at: new Date().toISOString(),
      }).eq("id", inserted.id).in("status", ["queued","processing"]);
      if (error) throw new BridgeError(503, "Dispatch state unavailable");
    }
    return response({ id: inserted.id, ...result }, result.status === "blocked" ? 409 : result.status === "failed" ? 502 : 202);
  } catch (error) {
    if (error instanceof BridgeError) return response({ error: error.message }, error.status);
    if (error instanceof z.ZodError) return response({ error: "Invalid Connect event contract" }, 422);
    return response({ error: "Omniqora Connect service unavailable" }, 503);
  }
}
