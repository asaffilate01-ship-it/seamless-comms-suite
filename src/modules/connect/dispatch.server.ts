import { productPermission } from "./channel-policy";
import { connectManifest } from "./product-manifests";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

type Send = {
  tenant: string;
  thread: string;
  channel: { id: string; phone_number_id: string; access_token: string };
  to: string;
  actor?: string;
  event?: string;
  attempt: string;
  text: string;
  template?: { name: string; language: { code: string }; components: unknown[] };
};

export async function dispatchWhatsApp(input: Send) {
  // The generated types predate the Connect migration.
  const db = supabaseAdmin as any;
  const { channel, tenant, to, template } = input;
  if (!/^\d{3,30}$/.test(channel.phone_number_id) || !/^\d{7,20}$/.test(to)) {
    throw new Error("Invalid WhatsApp address");
  }
  const {data:sender,error:lookup}=await db.from("whatsapp_channels")
    .select("product_key,external_tenant_id,scope_kind,scope_id")
    .eq("tenant_id",tenant).eq("id",channel.id).eq("phone_number_id",channel.phone_number_id)
    .eq("status","configured").eq("outbound_enabled",true).maybeSingle();
  if (lookup || !sender || !(await productPermission(tenant,{
    product:sender.product_key,external:sender.external_tenant_id,kind:sender.scope_kind,scope:sender.scope_id
  },connectManifest(sender.product_key),params=>db.rpc("connect_authorised",params)))) {
    return {status:"blocked" as const,waMessageId:null};
  }
  const { data: id, error } = await db.rpc("connect_reserve", {
    p_tenant: tenant, p_channel: channel.id, p_thread: input.thread, p_to: to,
    p_actor: input.actor ?? null, p_event: input.event ?? null, p_attempt: input.attempt,
    p_body: input.text, p_template: template?.name ?? null, p_language: template?.language.code ?? null,
  });
  if (error || !id) {
    if (error?.code === "23505") throw new Error("Already submitted. Check message history before retrying.");
    if (error?.code !== "P0001") throw new Error("Unable to verify dispatch permissions. Refresh the conversation.");
    return { status: "blocked" as const, waMessageId: null };
  }
  const graph = process.env.WHATSAPP_GRAPH_VERSION ?? "v21.0";
  let providerId: string | undefined;
  try {
    const response = await fetch(`https://graph.facebook.com/${graph}/${channel.phone_number_id}/messages`, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(12000),
      headers: { Authorization: `Bearer ${channel.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp", to,
        ...(template ? { type: "template", template } : { type: "text", text: { body: input.text, preview_url: false } }),
      }),
    });
    if (response.ok) providerId = (await response.json()).messages?.[0]?.id;
    else if (response.status >= 400 && response.status < 500 && response.status !== 408) {
      const updated = await db.from("messages").update({ status: "failed" }).eq("id", id);
      if (updated.error) throw updated.error;
      return { status: "failed" as const, waMessageId: null };
    }
    if (typeof providerId === "string" && providerId) {
      const saved = await db.rpc("connect_receipt", {
        p_tenant: tenant, p_channel: channel.id, p_provider: providerId, p_status: "accepted", p_message: id,
      });
      if (!saved.error) return { status: "accepted" as const, waMessageId: providerId };
    }
  } catch {
    // Never retry automatically after the provider may have accepted the request.
  }
  return { status: "uncertain" as const, waMessageId: null };
}
