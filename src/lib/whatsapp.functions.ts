import { serviceReplies, hasWrongServiceLink } from "@/modules/connect/service-replies";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const channelSelect =
  "id, label, product_key, external_tenant_id, scope_kind, scope_id, is_primary, ai_enabled, human_handoff_enabled, inbound_enabled, outbound_enabled, display_phone, phone_number_id, waba_id, status, updated_at";

export const listChannels = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { tenantId: string }) => z.object({ tenantId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { supabase } = context;
    const db = supabase as any;
    const { data: rows, error } = await db
      .from("whatsapp_channels")
      .select(channelSelect)
      .eq("tenant_id", data.tenantId)
      .order("product_key")
      .order("is_primary", { ascending: false })
      .order("created_at");
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/** Backwards-compatible primary channel accessor. */
export const getMyChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { tenantId: string }) => z.object({ tenantId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { supabase } = context;
    const db = supabase as any;
    const { data: rows, error } = await db
      .from("whatsapp_channels")
      .select(channelSelect)
      .eq("tenant_id", data.tenantId)
      .order("is_primary", { ascending: false })
      .order("created_at")
      .limit(1);
    if (error) throw new Error(error.message);
    return rows?.[0] ?? null;
  });

const upsertSchema = z.object({
  tenantId: z.string().uuid(),
  label: z.string().trim().min(1).max(80).default("WhatsApp"),
  productKey: z.string().trim().min(1).max(80).regex(/^[a-z0-9][a-z0-9-]*$/),
  externalTenantId: z.string().trim().min(1).max(100).optional().nullable(),
  scopeKind: z.enum(["platform", "tenant", "location", "department"]).default("tenant"),
  scopeId: z.string().trim().min(1).max(100).optional().nullable(),
  phoneNumberId: z.string().regex(/^\d{3,30}$/),
  wabaId: z.string().regex(/^\d{3,30}$/).optional().nullable(),
  displayPhone: z.string().optional().nullable(),
  accessToken: z.string().min(20),
  verifyToken: z.string().min(6),
  appSecret: z.string().min(20, "App-Secret is required so inbound webhooks can be verified"),
  isPrimary: z.boolean().default(false),
  aiEnabled: z.boolean().default(false),
  humanHandoffEnabled: z.boolean().default(true),
  inboundEnabled: z.boolean().default(false),
  outboundEnabled: z.boolean().default(false),
});

export const upsertChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof upsertSchema>) => upsertSchema.parse(d))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const db = supabase as any;

    const { data: member, error: denied } = await db.from("tenant_members").select("role")
      .eq("tenant_id", data.tenantId).eq("user_id", userId).maybeSingle();
    if (denied || !["owner", "admin"].includes(member?.role)) throw new Error("Workspace administrator required");
    const { connectManifest } = await import("@/modules/connect/product-manifests");
    const { mappingProblem } = await import("@/modules/connect/channel-policy");
    const problem = mappingProblem({product:data.productKey, external:data.externalTenantId ?? null, kind:data.scopeKind, scope:data.scopeId ?? null},connectManifest(data.productKey));
    if (problem) throw new Error(problem);
    if (!data.wabaId || data.inboundEnabled || data.outboundEnabled || data.aiEnabled || data.isPrimary)
      throw new Error("Save a paused number with a business account ID before activation");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await (supabaseAdmin as any).from("whatsapp_channels").insert(
      {
        tenant_id: data.tenantId,
        label: data.label,
        product_key: data.productKey,
        external_tenant_id: data.externalTenantId ?? null,
        scope_kind: data.scopeKind,
        scope_id: data.scopeId ?? null,
        phone_number_id: data.phoneNumberId,
        waba_id: data.wabaId ?? null,
        display_phone: data.displayPhone ?? null,
        access_token: data.accessToken,
        verify_token: data.verifyToken,
        app_secret: data.appSecret,
        is_primary: data.isPrimary,
        ai_enabled: data.aiEnabled,
        human_handoff_enabled: data.humanHandoffEnabled,
        inbound_enabled: data.inboundEnabled,
        outbound_enabled: data.outboundEnabled,
        status: "configured",
        updated_at: new Date().toISOString(),
      },
    );
    if (error) throw new Error("Unable to add number. Check the details and existing mappings.");

    await db.from("audit_log").insert({
      tenant_id: data.tenantId,
      actor: userId,
      action: "channel.prepared",
      entity: "whatsapp_channel",
      entity_id: data.phoneNumberId,
      payload: {
        label: data.label,
        product_key: data.productKey,
        external_tenant_id: data.externalTenantId ?? null,
        scope_kind: data.scopeKind,
        scope_id: data.scopeId ?? null,
        is_primary: data.isPrimary,
        ai_enabled: data.aiEnabled,
      },
    });
    return { ok: true };
  });

export const listConversations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { tenantId: string }) => z.object({ tenantId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { supabase } = context;
    const db = supabase as any;
    const { data: rows, error } = await db
      .from("conversations")
      .select("id, status, channel_id, assignee, last_message_at, contact:contacts(id, display_name, wa_id)")
      .eq("tenant_id", data.tenantId)
      .order("last_message_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    if (!rows?.length) return [];
    // Only enrich conversation IDs already visible to this session. No channel credentials.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: labels, error: lookup } = await (supabaseAdmin as any)
      .from("whatsapp_channels")
      .select("id,label,display_phone,product_key,scope_id,scope_kind,external_tenant_id,outbound_enabled,status,ai_enabled")
      .eq("tenant_id", data.tenantId);
    if (lookup) throw new Error("Sender details unavailable");
    return rows.map((row: any) => {
      const ch = labels?.find((item: any) => item.id === row.channel_id);
      return { ...row, sender: ch ? [ch.label, ch.product_key, ch.scope_id, ch.display_phone].filter(Boolean).join(" · ") : null,
        serviceProduct: process.env.OQ_WA_SERVICES_ENABLED === "true" && ch?.ai_enabled &&
          serviceReplies(data.tenantId,ch,process.env.CAFE1_ST_ALBANS_WHATSAPP_BINDING).length &&
          ["epos","motoresq","unipathways"].includes(ch.product_key) ? ch.product_key : null,
        serviceReplies: ch?.outbound_enabled && ch.status === "configured" ? serviceReplies(data.tenantId,ch,process.env.CAFE1_ST_ALBANS_WHATSAPP_BINDING) : [],
        reachable: !!ch?.outbound_enabled && ch.status === "configured" };
    });
  });

export const claimConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: { tenantId: string; conversationId: string; release: boolean }) =>
    z.object({ tenantId: z.string().uuid(), conversationId: z.string().uuid(), release: z.boolean() }).parse(value))
  .handler(async ({ context, data }) => {
    const { error } = await (context.supabase as any).rpc("connect_claim", {
      p_thread: data.conversationId, p_tenant: data.tenantId, p_release: data.release,
    });
    if (error) throw new Error("Unable to change assignment. Refresh and check access.");
    return { assignee: data.release ? null : context.userId };
  });

export const listMessages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { conversationId: string }) =>
    z.object({ conversationId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { supabase } = context;
    const db = supabase as any;
    const { data: rows, error } = await db
      .from("messages")
      .select("id, direction, msg_type, body, media_url, status, created_at")
      .eq("conversation_id", data.conversationId)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return (rows ?? []).reverse();
  });

const sendSchema = z.object({
  tenantId: z.string().uuid(),
  conversationId: z.string().uuid(),
  attempt: z.string().uuid(),
  text: z.string().trim().min(1).max(4096),
});

export const sendMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.infer<typeof sendSchema>) => sendSchema.parse(d))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const db = supabase as any;

    // Authorise with the caller's RLS-scoped session first. Channel credentials
    // are then loaded only with the server service role and never returned.
    const { data: membership, error: membershipError } = await db
      .from("tenant_members")
      .select("role")
      .eq("tenant_id", data.tenantId)
      .eq("user_id", userId)
      .maybeSingle();
    if (membershipError || !membership || !["owner", "admin", "agent"].includes(membership.role)) {
      throw new Error("You do not have permission to send messages");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as any;
    const { data: conv, error: convErr } = await admin
      .from("conversations")
      .select("id, contact:contacts(wa_id), channel_id")
      .eq("id", data.conversationId)
      .eq("tenant_id", data.tenantId)
      .maybeSingle();
    if (convErr || !conv) throw new Error("Conversation not found");

    let channel:
      | { id: string; phone_number_id: string; access_token: string; outbound_enabled: boolean }
      | null = null;

    if (conv.channel_id) {
      const { data: exact, error } = await admin
        .from("whatsapp_channels")
        .select("id, phone_number_id, access_token, outbound_enabled, product_key, scope_id, scope_kind, external_tenant_id")
        .eq("id", conv.channel_id)
        .eq("tenant_id", data.tenantId)
        .maybeSingle();
      if (error) throw new Error("WhatsApp channel unavailable");
      if (!exact) throw new Error("Conversation's original WhatsApp number is no longer available");
      if (hasWrongServiceLink(data.text,serviceReplies(data.tenantId,exact,process.env.CAFE1_ST_ALBANS_WHATSAPP_BINDING)))
        throw new Error("This service link does not match the current sender. Refresh the conversation.");
      channel = exact;
    }

    if (!channel?.outbound_enabled) throw new Error("Original sender unavailable. No message sent.");
    const { dispatchWhatsApp } = await import("@/modules/connect/dispatch.server");
    const result = await dispatchWhatsApp({
      tenant: data.tenantId, thread: conv.id, actor: userId, channel, to: conv.contact?.wa_id,
      text: data.text, attempt: data.attempt,
    });
    if (result.status === "blocked") throw new Error("Reply blocked. Check assignment, opt-out and the 24-hour reply window.");
    if (result.status === "failed") throw new Error("Provider rejected the message.");
    if (result.status === "uncertain") throw new Error("Delivery is unconfirmed. Check history before resending.");
    return { ok: true, waMessageId: result.waMessageId, channelId: channel.id };
  });

const accessQuery = z.object({ tenantId: z.string().uuid() });
const accessEdit = accessQuery.extend({ channelId: z.string().uuid(), actor: z.string().uuid(), grant: z.boolean() });

export const inboxAdministration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: z.infer<typeof accessQuery>) => accessQuery.parse(value))
  .handler(async ({ context, data }) => {
    const db = context.supabase as any;
    const { data: self, error } = await db.from("tenant_members").select("role")
      .eq("tenant_id", data.tenantId).eq("user_id", context.userId).maybeSingle();
    if (error || !["admin","owner"].includes(self?.role)) throw new Error("Administrator required");
    const [members, channels, access, sessions] = await Promise.all([
      db.from("tenant_members").select("user_id,role").eq("tenant_id", data.tenantId).in("role",["agent","viewer"]),
      db.from("whatsapp_channels").select("id,label,product_key,scope_id,display_phone").eq("tenant_id",data.tenantId),
      db.from("connect_staff_access").select("user_id,channel_id").eq("tenant_id",data.tenantId),
      db.from("reception_sessions").select("id,channel,product_key,status,started_at,updated_at")
        .eq("tenant_id",data.tenantId).eq("provider","twilio").order("updated_at",{ascending:false}).limit(25),
    ]);
    if ([members,channels,access,sessions].some(r=>r.error)) throw new Error("Reception or access details unavailable");
    return {
      staff: z.array(z.object({ user_id:z.string(),role:z.string() })).parse(members.data),
      channels: z.array(z.object({ id:z.string(), label:z.string().nullable(), product_key:z.string(),
        scope_id:z.string().nullable(),display_phone:z.string().nullable() })).parse(channels.data),
      assignments: z.array(z.object({user_id:z.string(),channel_id:z.string()})).parse(access.data),
      sessions: z.array(z.object({id:z.string(),channel:z.string(),product_key:z.string(),status:z.string(),updated_at:z.string()})).parse(sessions.data),
    };
  });

export const updateInboxAccess = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator((value:z.infer<typeof accessEdit>) => accessEdit.parse(value))
  .handler(async ({context,data}) => {
    const {error} = await (context.supabase as any).rpc("connect_set_access", {
      p_tenant:data.tenantId,p_channel:data.channelId,p_actor:data.actor,p_grant:data.grant,
    });
    if (error) throw new Error("Access could not be updated. Check workspace membership.");
    return {ok:true};
  });


/** Interactive, read-only provider inspection. Never return credentials, phone lists or template content. */
export const inspectMetaChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw: { tenantId: string; channelId: string }) =>
    z.object({ tenantId: z.string().uuid(), channelId: z.string().uuid() }).parse(raw))
  .handler(async ({ context, data }) => {
    const db = context.supabase as any;
    const { data: member, error: denied } = await db.from("tenant_members").select("role")
      .eq("tenant_id", data.tenantId).eq("user_id", context.userId).maybeSingle();
    if (denied || !["owner", "admin"].includes(member?.role)) throw new Error("Workspace administrator required");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: channel, error } = await (supabaseAdmin as any).from("whatsapp_channels")
      .select("phone_number_id,waba_id,access_token").eq("tenant_id", data.tenantId).eq("id", data.channelId).maybeSingle();
    if (error || !channel?.access_token || !/^\d{3,30}$/.test(channel.waba_id) || !/^\d{3,30}$/.test(channel.phone_number_id))
      throw new Error("Check the business account, phone ID and credentials");
    return inspectProvider(channel);
  });

async function inspectProvider(channel: { waba_id: string; phone_number_id: string; access_token: string }) {
    const version = process.env.WHATSAPP_GRAPH_VERSION ?? "v21.0";
    if (!/^v\d+\.\d+$/.test(version)) throw new Error("Check the Graph API version");
    const read = async (edge: string) => {
      const res = await fetch("https://graph.facebook.com/" + version + "/" + channel.waba_id + "/" + edge, {
        headers: { Authorization: "Bearer " + channel.access_token },
        signal: AbortSignal.timeout(8000), redirect: "error", cache: "no-store",
      });
      if (!res.ok) throw new Error("Meta access unavailable");
      return z.object({
        data: z.array(z.object({ id: z.string(), status: z.string().optional(), name: z.string().max(512).optional(), language: z.string().max(40).optional() })),
        paging: z.object({ next: z.string().optional() }).optional()
      }).parse(await res.json());
    };
    try {
      const numbers = await read("phone_numbers?fields=id&limit=100");
      if (!numbers.data.some(n => n.id === channel.phone_number_id)) {
        return { matched: false, more: !!numbers.paging?.next, approved: null, total: null, templates: [] };
      }
      const templates = await read("message_templates?fields=id,name,language,status&limit=100").catch(() => null);
      return { matched: true, more: !!templates?.paging?.next,
        approved: templates?.data.filter(t => t.status === "APPROVED").length ?? null,
        templates: templates?.data.map(t => ({ name:t.name ?? "Unnamed", language:t.language ?? "—", status:t.status ?? "UNKNOWN" })) ?? [], total: templates?.data.length ?? null };
    } catch {
      throw new Error("Could not verify the number. Check Meta permissions, account and Graph version.");
    }
  }

export const setChannelMode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw: { tenantId:string; channelId:string; mode:"paused"|"receive"|"reply" }) =>
    z.object({ tenantId:z.string().uuid(), channelId:z.string().uuid(), mode:z.enum(["paused","receive","reply"]) }).parse(raw))
  .handler(async ({context,data}) => {
    const db = context.supabase as any;
    const {data:member,error:denied} = await db.from("tenant_members").select("role")
      .eq("tenant_id",data.tenantId).eq("user_id",context.userId).maybeSingle();
    if (denied || !["owner","admin"].includes(member?.role)) throw new Error("Workspace administrator required");
    const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
    const channels = () => (supabaseAdmin as any).from("whatsapp_channels");
    const {data:row,error} = await channels()
      .select("id,updated_at,phone_number_id,waba_id,access_token,product_key,external_tenant_id,scope_kind,scope_id,status")
      .eq("tenant_id",data.tenantId).eq("id",data.channelId).maybeSingle();
    if (error || !row) throw new Error("Number unavailable");
    if (data.mode !== "paused") {
      if (context.claims.aal !== "aal2") throw new Error("Verify your authenticator in Settings first");
      const {connectManifest}=await import("@/modules/connect/product-manifests");
      const {mappingProblem}=await import("@/modules/connect/channel-policy");
      const problem=mappingProblem({product:row.product_key,external:row.external_tenant_id,kind:row.scope_kind,scope:row.scope_id},connectManifest(row.product_key));
      if (problem) throw new Error(problem);
      if (row.status !== "configured" || !/^\d{3,30}$/.test(row.waba_id) || !/^\d{3,30}$/.test(row.phone_number_id) || !row.access_token)
        throw new Error("Check the channel configuration");
      if (row.product_key !== "omniqora") {
        const permit=await (supabaseAdmin as any).rpc("connect_authorised",{
          p_tenant:data.tenantId,p_product:row.product_key,p_external:row.external_tenant_id,p_capability:"communication_event"
        });
        if (permit.error || permit.data !== true) throw new Error("Verify the product connection and Connect entitlement first");
      }
      if (!(await inspectProvider(row)).matched) throw new Error("Number ownership could not be verified");
    }
    const {data:current,error:accessError}=await db.from("tenant_members").select("role")
      .eq("tenant_id",data.tenantId).eq("user_id",context.userId).maybeSingle();
    if (accessError || !["owner","admin"].includes(current?.role)) throw new Error("Workspace administrator required");
    const {data:changed,error:failed}=await channels().update({
      inbound_enabled:data.mode !== "paused",outbound_enabled:data.mode === "reply",updated_at:new Date().toISOString()
    }).eq("tenant_id",data.tenantId).eq("id",row.id).eq("updated_at",row.updated_at).select("id").maybeSingle();
    if (failed || !changed) throw new Error("Could not confirm update. Refresh the number before retrying.");
    const audit=await db.from("audit_log").insert({tenant_id:data.tenantId,actor:context.userId,action:"channel.mode",
      entity:"whatsapp_channel",entity_id:row.id,payload:{mode:data.mode}});
    return { recorded: !audit.error };
  });

export const checkWhatsAppMapping = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator((raw: {tenantId:string; productKey:string; externalTenantId:string|null; scopeKind:string; scopeId:string|null}) =>
    upsertSchema.pick({tenantId:true,productKey:true,externalTenantId:true,scopeKind:true,scopeId:true}).strict().parse(raw))
  .handler(async ({context,data}) => {
    const {data:member,error}=await context.supabase.from("tenant_members").select("role")
      .eq("tenant_id",data.tenantId).eq("user_id",context.userId).maybeSingle();
    if (error || !member || !["owner","admin"].includes(member.role)) throw new Error("Workspace administrator required");
    const {connectManifest}=await import("@/modules/connect/product-manifests");
    const {productPermission}=await import("@/modules/connect/channel-policy");
    const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
    const permitted=await productPermission(data.tenantId,{
      product:data.productKey,external:data.externalTenantId ?? null,kind:data.scopeKind,scope:data.scopeId ?? null
    },connectManifest(data.productKey),params=>(supabaseAdmin as any).rpc("connect_authorised",params));
    return {permitted,mfa:context.claims.aal==="aal2"};
  });
