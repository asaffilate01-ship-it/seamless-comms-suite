import { createFileRoute } from "@tanstack/react-router";
import { MetaWebhookInputError, MAX_META_WEBHOOK_BYTES, readBoundedMetaWebhookBody, parseMetaWhatsAppPayload, verifyMetaWhatsAppSignature } from "@/modules/connect/meta-whatsapp-security";

// WhatsApp Cloud API webhook receiver.
// GET  = Meta verification handshake (hub.mode=subscribe with verify_token).
// POST = inbound messages + status callbacks.

type WhatsAppChangeValue = {
  metadata?: { phone_number_id?: string; display_phone_number?: string };
  contacts?: Array<{ wa_id: string; profile?: { name?: string } }>;
  messages?: Array<{
    id: string;
    from: string;
    timestamp: string;
    type: string;
    text?: { body: string };
    image?: { id: string; caption?: string };
    document?: { id: string; filename?: string };
  }>;
  statuses?: Array<{ id: string; status: string; timestamp: string }>;
};

export const Route = createFileRoute("/api/public/whatsapp/webhook")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const mode = url.searchParams.get("hub.mode");
        const token = url.searchParams.get("hub.verify_token");
        const challenge = url.searchParams.get("hub.challenge");
        if (mode !== "subscribe" || !token || !challenge) {
          return new Response("Bad Request", { status: 400 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin
          .from("whatsapp_channels")
          .select("id")
          .eq("verify_token", token)
          .maybeSingle();
        if (!data) return new Response("Forbidden", { status: 403 });
        return new Response(challenge, { status: 200, headers: { "content-type": "text/plain" } });
      },

      POST: async ({ request }) => {
        if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
          return new Response("Unsupported webhook content", { status: 415 });
        }
        const declaredSize = Number(request.headers.get("content-length") ?? 0);
        if (!Number.isFinite(declaredSize) || declaredSize > MAX_META_WEBHOOK_BYTES) {
          return new Response("Webhook payload too large", { status: 413 });
        }
        let raw: string;
        let parsed: ReturnType<typeof parseMetaWhatsAppPayload>;
        try {
          raw = await readBoundedMetaWebhookBody(request);
          parsed = parseMetaWhatsAppPayload(raw);
        } catch (error) {
          if (error instanceof MetaWebhookInputError) {
            return new Response(error.message, { status: error.status });
          }
          return new Response("Invalid webhook payload", { status: 400 });
        }
        const signatureHeader = request.headers.get("x-hub-signature-256");
        const body = parsed.body;
        if (!parsed.phoneNumberIds.length) return new Response("ok", { status: 200 });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        // Generated database types intentionally lag the migration-owned Connect columns.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const connectDb = supabaseAdmin as any;

        // Preflight *every* referenced number before any row is inserted or updated.
        // A mixed valid/invalid callback can therefore never partially cross tenant boundaries.
        const channelsByPhone = new Map<string, any>();
        for (const phoneNumberId of parsed.phoneNumberIds) {
          const { data: channel, error } = await connectDb
            .from("whatsapp_channels")
            .select(
              "id, tenant_id, waba_id, app_secret, product_key, external_tenant_id, scope_id, ai_enabled, inbound_enabled",
            )
            .eq("phone_number_id", phoneNumberId)
            .maybeSingle();
          if (error) return new Response("Channel lookup unavailable", { status: 503 });
          if (!channel || !channel.app_secret) return new Response("Forbidden", { status: 403 });
          if (!(await verifyMetaWhatsAppSignature(raw, signatureHeader, channel.app_secret))) {
            return new Response("Invalid signature", { status: 401 });
          }
          if (channel.waba_id && body.entry.some(entry =>
            entry.changes.some(change => change.value.metadata?.phone_number_id === phoneNumberId) &&
            entry.id !== channel.waba_id
          )) return new Response("Account mismatch", { status: 403 });
          channelsByPhone.set(phoneNumberId, channel);
        }

        for (const entry of body.entry ?? []) {
          for (const change of entry.changes ?? []) {
            const v = change.value;
            const phoneNumberId = v.metadata?.phone_number_id;
            if (!phoneNumberId) continue;
            const channel = channelsByPhone.get(phoneNumberId);
            if (!channel) return new Response("Forbidden", { status: 403 });

            const tenantId = channel.tenant_id as string;
            const inboundEnabled = channel.inbound_enabled !== false;
            const isNafsi = channel.product_key === "nafsi";

            for (const msg of v.messages ?? []) {
              if (!inboundEnabled) continue;
              const sent = Number(msg.timestamp);
              if (!Number.isSafeInteger(sent) || sent <= 0 || sent > 9999999999)
                return new Response("Invalid provider time", { status: 400 });
              const { error } = await connectDb.rpc("connect_receive", {
                p_channel: channel.id, p_tenant: tenantId, p_provider: msg.id, p_sender: msg.from,
                p_name: isNafsi ? null : v.contacts?.find((c) => c.wa_id === msg.from)?.profile?.name ?? null,
                p_kind: msg.type, p_time: new Date(sent * 1000).toISOString(),
                p_body: msg.type === "text" ? msg.text?.body ?? ""
                  : msg.type === "image" ? msg.image?.caption ?? "[image]"
                  : msg.type === "document" ? msg.document?.filename ?? "[document]" : `[${msg.type}]`,
              });
              if (error) return new Response("Inbound storage unavailable", { status: 503 });
            }

            for (const st of v.statuses ?? []) {
              if (!["sent", "delivered", "read", "failed"].includes(st.status)) continue;
              const { data: effective, error: statusError } = await connectDb.rpc("connect_receipt", {
                p_tenant: tenantId, p_channel: channel.id, p_provider: st.id, p_status: st.status,
              });
              if (statusError) return new Response("Status update unavailable", { status: 503 });
              if (isNafsi && channel.external_tenant_id && effective === st.status) {
                const { data: source, error: lookupError } = await connectDb
                  .from("communication_events")
                  .select("id,metadata")
                  .eq("tenant_id", tenantId)
                  .eq("product_key", "nafsi")
                  .eq("external_tenant_id", channel.external_tenant_id)
                  .eq("scope_id", channel.scope_id || channel.external_tenant_id)
                  .eq("direction", "source_to_connect")
                  .contains("metadata", { waMessageId: st.id })
                  .maybeSingle();
                if (lookupError) return new Response("Receipt lookup unavailable", { status: 503 });
                const contactRef = source?.metadata?.contactRef;
                if (source?.id && typeof contactRef === "string") {
                  const status = ["sent", "delivered", "read", "failed"].includes(st.status)
                    ? st.status
                    : "failed";
                  const { error: emitError } = await connectDb.from("communication_events").upsert(
                    {
                      tenant_id: tenantId,
                      product_key: "nafsi",
                      external_tenant_id: channel.external_tenant_id,
                      scope_id: channel.scope_id || channel.external_tenant_id,
                      source_event_id: `status:${st.id}:${status}`,
                      event_type: "delivery.updated",
                      direction: "connect_to_source",
                      recipient: { contactRef },
                      message: { kind: "delivery", receiptId: source.id, status },
                      metadata: { channelId: channel.id, waMessageId: st.id },
                      status: "queued",
                    },
                    { onConflict: "tenant_id,product_key,source_event_id", ignoreDuplicates: true },
                  );
                  if (emitError) return new Response("Receipt queue unavailable", { status: 503 });
                }
              }
            }
          }
        }

        return new Response("ok", { status: 200 });
      },
    },
  },
});
