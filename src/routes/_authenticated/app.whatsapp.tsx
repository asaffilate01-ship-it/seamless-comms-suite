// @ts-nocheck -- generated database types lag behind newer channel columns.
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AppShell } from "@/components/app/shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { getOrCreateMyTenant } from "@/lib/tenant.functions";
import {
  checkWhatsAppMapping,
  setChannelMode,
  inspectMetaChannel,
  listChannels,
  upsertChannel,
  listConversations,
  listMessages,
  sendMessage,
} from "@/lib/whatsapp.functions";
import { CONNECT_PRODUCT_MANIFESTS, connectManifest } from "@/modules/connect/product-manifests";
import {lazy,Suspense} from "react";
import { ServiceDesk } from "@/modules/connect/service/ServiceDesk";
import { mappingProblem } from "@/modules/connect/channel-policy";
import { toast } from "sonner";
import { Bot, CheckCircle2, Copy, MessageCircle, Plus, Send, ShieldCheck, Smartphone } from "lucide-react";

export const Route = createFileRoute("/_authenticated/app/whatsapp")({
  head: () => ({
    meta: [
      { title: "WhatsApp Connect — OmniQora" },
      { name: "description", content: "Manage SaaS and tenant WhatsApp numbers, AI routing and live conversations." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: WhatsAppPage,
});

type Channel = Awaited<ReturnType<typeof listChannels>>[number];

type Conversation = {
  assignee: string | null;
  sender: string | null;
  reachable: boolean;
  id: string;
  status: string;
  channel_id: string | null;
  last_message_at: string;
  contact: { id: string; display_name: string | null; wa_id: string } | null;
};

type Message = {
  id: string;
  direction: "inbound" | "outbound";
  msg_type: string;
  body: string | null;
  status: string | null;
  created_at: string;
};

const PilotHub=lazy(()=>import("@/modules/connect/service/hub/hub"))
function WhatsAppPage() {
  const [pilotProduct,setPilotProduct]=useState<string|null>(null)
  useEffect(()=>{const id=new URLSearchParams(location.search).get('pilot'); if(id!==null)setPilotProduct(id)},[])

  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [canManage,setManage] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const attempt = useRef<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const bootstrap = useServerFn(getOrCreateMyTenant);
  const fetchChannels = useServerFn(listChannels);
  const fetchConvos = useServerFn(listConversations);
  const fetchMsgs = useServerFn(listMessages);
  const sendFn = useServerFn(sendMessage);

  const webhookUrl = useMemo(
    () => (typeof window !== "undefined" ? `${window.location.origin}/api/public/whatsapp/webhook` : ""),
    [],
  );

  const refreshChannels = async (id: string) => {
    const rows = await fetchChannels({ data: { tenantId: id } });
    setChannels(rows as Channel[]);
    return rows;
  };

  useEffect(() => {
    let cancel = false;
    (async () => {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) {
        navigate({ to: "/auth" });
        return;
      }
      try {
        const t = await bootstrap();
        if (cancel) return;
        setTenantId(t.tenantId);
        setManage(["owner","admin"].includes(t.role));
        const [chs, convs] = await Promise.all([
          fetchChannels({ data: { tenantId: t.tenantId } }),
          fetchConvos({ data: { tenantId: t.tenantId } }),
        ]);
        if (cancel) return;
        setChannels(chs as Channel[]);
        setConversations(convs as Conversation[]);
        setShowSetup(chs.length === 0);
        if (convs.length) setActiveId((convs as Conversation[])[0].id);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Load failed");
      } finally {
        if (!cancel) setReady(true);
      }
    })();
    return () => { cancel = true; };
  }, [bootstrap, fetchChannels, fetchConvos, navigate]);

  useEffect(() => {
    if (!activeId) return;
    let stale = false;
    fetchMsgs({ data: { conversationId: activeId } }).then((m) => {
      if (!stale) setMessages(m as Message[]);
    }).catch(() => { if (!stale) toast.error("Message history unavailable"); });
    return () => { stale = true; };
  }, [activeId, fetchMsgs]);

  useEffect(() => {
    if (!tenantId) return;
    const realtime = supabase
      .channel(`tenant-${tenantId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages", filter: `tenant_id=eq.${tenantId}` },
        (payload) => {
          const m = payload.new as Message & { conversation_id: string };
          if (payload.eventType === "DELETE") return;
          if (m.conversation_id === activeId) setMessages((prev) =>
            prev.some(item => item.id === m.id) ? prev.map(item => item.id === m.id ? m : item) : [...prev, m]);
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversations", filter: `tenant_id=eq.${tenantId}` },
        () => {
          fetchConvos({ data: { tenantId } }).then((c) => setConversations(c as Conversation[]));
        },
      )
      .subscribe();
    return () => { supabase.removeChannel(realtime); };
  }, [tenantId, activeId, fetchConvos]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  const current = conversations.find(c => c.id === activeId);
  const send = async () => {
    if (!current?.reachable) return;
    if (!draft.trim() || !activeId || !tenantId) return;
    if (sending) return;
    attempt.current ??= crypto.randomUUID();
    setSending(true);
    try {
      await sendFn({ data: { tenantId, conversationId: activeId, text: draft.trim(), attempt: attempt.current } });
      attempt.current = null;
      setDraft("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Send failed");
    } finally {
      setSending(false);
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  };

  if (!ready) {
    return (
      <AppShell title="WhatsApp Connect" subtitle="Connecting to your workspace…">
        <Card className="p-8 text-sm text-muted-foreground">Loading…</Card>
      </AppShell>
    );
  }

  if(canManage&&tenantId&&pilotProduct!==null)return <Suspense fallback={<p role="status">Loading test workspace…</p>}><PilotHub key={tenantId} tenantId={tenantId} initial={pilotProduct}/></Suspense>
  return (
    <AppShell
      title="WhatsApp Connect"
      subtitle={!canManage ? "Team conversations" : channels.length ? `${channels.length} WhatsApp number${channels.length === 1 ? "" : "s"} configured · live delivery requires Meta verification` : "Configure your first WhatsApp Business number"}
      actions={
        <div className="flex gap-2">
          {canManage && channels.length > 0 && (
            <Button size="sm" onClick={() => setShowSetup((v) => !v)}>
              <Plus className="mr-1 h-4 w-4" /> Add number
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={signOut}>Sign out</Button>
        </div>
      }
    >
      {canManage&&tenantId&&<div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4"><div><h2 className="font-semibold">WhatsApp hub · Test mode</h2><p className="text-sm text-muted-foreground">Five brands, setup tasks, templates and API rehearsals. Live activation stays locked.</p></div><Button onClick={()=>setPilotProduct("")}>Open test workspace</Button></div>}
      {canManage && tenantId && <ServiceDesk key={tenantId} tenantId={tenantId} />}
      {canManage && <ServiceSetup channels={channels} webhook={webhookUrl} />}
      {!canManage && <Card className="mb-4 p-5">Number setup requires workspace administrator access. <a className="underline" href="/app/inbox">Open team inbox</a></Card>}
      {canManage && <section className="mb-5 space-y-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">WhatsApp setup</h2>
          <a href="/app/settings" className="text-sm underline">Verify authenticator</a>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {["Save a paused number","Check Meta and templates","Confirm receiving or replies"].map((label,i)=>
            <div className="rounded-lg bg-muted/60 p-3 text-sm" key={label}>{i+1}. {label}</div>)}
        </div>
        <p className="text-sm text-muted-foreground">External products require a verified <a className="underline" href="/app/integrations">product connection</a>. Activation requires two-step verification. Confirm webhook delivery with an approved test before customer use.</p>
      </section>}
      {canManage && channels.length > 0 && (
        <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {channels.map((ch) => (
            <Card key={ch.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Smartphone className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{ch.label ?? ch.display_phone ?? "WhatsApp"}</div>
                    <div className="truncate font-mono text-xs text-muted-foreground">{ch.display_phone ?? ch.phone_number_id}</div>
                  </div>
                </div>
                {ch.is_primary && <Badge>Primary</Badge>}
                <Badge variant="outline">{ch.status === "configured" ? "Configured · not verified" : ch.status ?? "Unverified"}</Badge>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge variant="outline">{ch.product_key}</Badge>
                <Badge variant="outline">{ch.scope_kind}{ch.scope_id ? ` · ${ch.scope_id}` : ""}</Badge>
                {ch.ai_enabled && <Badge variant="secondary"><Bot className="mr-1 h-3 w-3" />AI</Badge>}
                {ch.human_handoff_enabled && <Badge variant="secondary">Human handoff</Badge>}
              </div>
              {tenantId && <MetaInspection key={ch.updated_at} tenantId={tenantId} channel={ch} refresh={() => refreshChannels(tenantId)} />}
              {ch.external_tenant_id && (
                <div className="mt-2 truncate text-xs text-muted-foreground">Source tenant: {ch.external_tenant_id}</div>
              )}
            </Card>
          ))}
        </div>
      )}

      {canManage && showSetup && tenantId && (
        <div className="mb-4">
          <ChannelSetup
            tenantId={tenantId}
            webhookUrl={webhookUrl}
            onSaved={async () => {
              await refreshChannels(tenantId);
              setShowSetup(false);
            }}
          />
        </div>
      )}

      {channels.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <Card className="flex max-h-[70vh] flex-col overflow-hidden">
            <div className="border-b border-border px-4 py-3 text-sm font-medium">
              Conversations
              <Badge variant="outline" className="ml-2">{conversations.length}</Badge>
            </div>
            <div className="flex-1 overflow-y-auto">
              {conversations.length === 0 && (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  <MessageCircle className="mx-auto mb-2 h-6 w-6 opacity-40" />
                  Waiting for the first inbound message.
                </div>
              )}
              {conversations.map((c) => {
                const channel = channels.find((x) => x.id === c.channel_id);
                return (
                  <button
                    key={c.id}
                    disabled={sending}
                    onClick={() => {
                      if (c.id === activeId) return;
                      setMessages([]); setDraft(""); attempt.current = null; setActiveId(c.id);
                    }}
                    className={`flex w-full flex-col items-start gap-0.5 border-b border-border px-4 py-3 text-left text-sm hover:bg-surface-2 ${activeId === c.id ? "bg-surface-2" : ""}`}
                  >
                    <div className="font-medium">{c.contact?.display_name ?? c.contact?.wa_id ?? "Unknown"}</div>
                    <div className="text-xs text-muted-foreground">
                      {c.contact?.wa_id} · {channel?.label ?? channel?.display_phone ?? "WhatsApp"} · {new Date(c.last_message_at).toLocaleString()}
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="flex max-h-[70vh] flex-col overflow-hidden">
            <div className="border-b p-3 text-sm">{current?.sender ?? "Original sender unavailable"}</div>
            <div ref={scrollRef} className="flex-1 space-y-2 overflow-y-auto bg-surface-2 p-4">
              {messages.length === 0 && (
                <div className="pt-16 text-center text-sm text-muted-foreground">
                  Select a conversation to view its messages.
                </div>
              )}
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${m.direction === "outbound" ? "ml-auto bg-primary text-primary-foreground" : "bg-card"}`}
                >
                  <div className="whitespace-pre-wrap">{m.body}</div>
                  <div className="mt-1 text-[10px] opacity-70">
                    {new Date(m.created_at).toLocaleTimeString()} · {m.status}
                  </div>
                </div>
              ))}
            </div>
            {activeId && (
              <div className="flex items-end gap-2 border-t border-border p-3">
                <Textarea
                  disabled={sending || !current?.reachable}
                  value={draft}
                  onChange={(e) => { attempt.current = null; setDraft(e.target.value); }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  placeholder="Type a reply…"
                  className="min-h-[44px] flex-1 resize-none"
                />
                <Button onClick={send} disabled={!current?.reachable || sending || !draft.trim()}>
                  <Send className="mr-1 h-4 w-4" /> Send
                </Button>
              </div>
            )}
          </Card>
        </div>
      )}
    </AppShell>
  );
}

function ChannelSetup({
  tenantId,
  webhookUrl,
  onSaved,
}: {
  tenantId: string;
  webhookUrl: string;
  onSaved: () => void | Promise<void>;
}) {
  const save = useServerFn(upsertChannel);
  const [label, setLabel] = useState("Main WhatsApp");
  const [productKey, setProductKey] = useState("omniqora");
  const [externalTenantId, setExternalTenantId] = useState("");
  const [scopeKind, setScopeKind] = useState<"platform" | "tenant" | "location" | "department">("tenant");
  const [scopeId, setScopeId] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [displayPhone, setDisplayPhone] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [appSecret, setAppSecret] = useState("");
  const problem = mappingProblem({product:productKey, external:externalTenantId, kind:scopeKind, scope:scopeId},connectManifest(productKey));

  const [humanHandoffEnabled, setHumanHandoffEnabled] = useState(true);
  const [verifyToken, setVerifyToken] = useState(() =>
    crypto.randomUUID().replaceAll("-", ""),
  );
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await save({
        data: {
          tenantId,
          label,
          productKey,
          externalTenantId: externalTenantId || null,
          scopeKind,
          scopeId: scopeId || null,
          phoneNumberId,
          wabaId: wabaId || null,
          displayPhone: displayPhone || null,
          accessToken,
          appSecret,
          verifyToken,
          isPrimary: false,
          aiEnabled: false,
          humanHandoffEnabled,
          inboundEnabled: false,
          outboundEnabled: false,
        },
      });
      toast.success("Number saved with sending and receiving paused");
      await onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };

  const copy = (v: string) => {
    navigator.clipboard.writeText(v);
    toast.success("Copied");
  };

  return (
    <Card className="p-6">
      <div className="mb-6 flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-primary" />
        <div>
          <h2 className="font-display text-lg font-semibold">Add WhatsApp Business number</h2>
          <p className="text-sm text-muted-foreground">Map each number to a SaaS, source tenant and optional branch/department.</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="text-sm font-semibold">1. Meta webhook</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Subscribe the WhatsApp <em>messages</em> webhook using these values.
          </p>
          <div className="mt-4 space-y-3">
            <div>
              <Label className="text-xs">Callback URL</Label>
              <div className="mt-1 flex gap-2">
                <Input readOnly value={webhookUrl} className="font-mono text-xs" />
                <Button size="icon" variant="outline" onClick={() => copy(webhookUrl)} type="button"><Copy className="h-4 w-4" /></Button>
              </div>
            </div>
            <div>
              <Label className="text-xs">Verify token</Label>
              <div className="mt-1 flex gap-2">
                <Input value={verifyToken} onChange={(e) => setVerifyToken(e.target.value)} className="font-mono text-xs" />
                <Button size="icon" variant="outline" onClick={() => copy(verifyToken)} type="button"><Copy className="h-4 w-4" /></Button>
              </div>
            </div>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <h3 className="text-sm font-semibold">2. Number and SaaS mapping</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Label</Label><Input value={label} onChange={(e) => setLabel(e.target.value)} required /></div>
            <label className="min-w-0 text-sm font-medium">SaaS product
              <select className="mt-1 h-11 w-full rounded-md border bg-background px-2" value={productKey} onChange={e=>setProductKey(e.target.value)}>
                <option value="omniqora">Omniqora workspace</option>
                {[...CONNECT_PRODUCT_MANIFESTS].sort((a,b)=>a.name.localeCompare(b.name)).map(m=>
                  <option key={m.product} value={m.product} disabled={!!m.receiptOnly}>{m.name}{m.receiptOnly?" · receipts only":""}</option>)}
              </select></label>
            <div><Label>Source tenant ID</Label><Input value={externalTenantId} onChange={(e) => setExternalTenantId(e.target.value)} placeholder="tenant-a" /></div>
            <div>
              <Label>Scope</Label>
              <select value={scopeKind} onChange={(e) => setScopeKind(e.target.value as typeof scopeKind)} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="platform">Platform</option>
                <option value="tenant">Tenant</option>
                <option value="location">Location / branch</option>
                <option value="department">Department</option>
              </select>
            </div>
            <div className="sm:col-span-2"><Label>Scope ID {["location","department"].includes(scopeKind) ? "(required)" : "(optional)"}</Label><Input value={scopeId} onChange={(e) => setScopeId(e.target.value)} placeholder="luton / sales / branch-123" /></div>
          </div>

          <MappingCheck key={JSON.stringify([tenantId,productKey,externalTenantId,scopeKind,scopeId])}
            problem={problem} data={{tenantId,productKey,externalTenantId:externalTenantId.trim() || null,scopeKind,scopeId:scopeId.trim() || null}} />
          <div><Label>Phone Number ID</Label><Input value={phoneNumberId} onChange={(e) => setPhoneNumberId(e.target.value)} required /></div>
          <div><Label>WhatsApp Business Account ID</Label><Input required inputMode="numeric" pattern="[0-9]{3,30}" value={wabaId} onChange={(e) => setWabaId(e.target.value)} /></div>
          <div><Label>Display phone number</Label><Input value={displayPhone} onChange={(e) => setDisplayPhone(e.target.value)} placeholder="+44 …" /></div>
          <div><Label>Permanent access token</Label><Input value={accessToken} onChange={(e) => setAccessToken(e.target.value)} type="password" required /></div>
          <div><Label>App secret</Label><Input value={appSecret} onChange={(e) => setAppSecret(e.target.value)} type="password" required minLength={20} /></div>

          <div className="grid gap-2 rounded-lg border border-border p-3 text-sm sm:grid-cols-3">
            <label className="flex items-center gap-2"><input type="checkbox" checked={humanHandoffEnabled} onChange={(e) => setHumanHandoffEnabled(e.target.checked)} />Human handoff</label>
          </div>

          <p className="text-xs text-muted-foreground">Credentials are kept server-side and are not included in browser configuration or SaaS add-on clients.</p>
          {problem && <p role="status" className="text-sm">{problem}</p>}
          <Button type="submit" className="w-full" disabled={busy || !!problem}>
            <CheckCircle2 className="mr-1 h-4 w-4" /> {busy ? "Saving…" : "Save paused number"}
          </Button>
        </form>
      </div>
    </Card>
  );
}

function MetaInspection({tenantId, channel, refresh}: {tenantId: string; channel: Channel; refresh: () => Promise<unknown>}) {
  const saveMode = useServerFn(setChannelMode);
  const [templates,setTemplates] = useState([]);
  const [filter,setFilter] = useState("");
  const [mode,setMode] = useState("");
  const [matched,setMatched] = useState(false);
  async function confirmMode() {
    setBusy(true);
    try {
      const saved = await saveMode({data:{tenantId,channelId:channel.id,mode}});
      if (saved.recorded) toast.success("Channel mode updated");
      else toast.warning("Channel changed but the audit record failed. Contact support.");
      setMode("");
      await refresh();
    } catch(e) {
      toast.error(e instanceof Error ? e.message : "Refresh the number to check its state.");
    } finally { setBusy(false); }
  }
  const inspect = useServerFn(inspectMetaChannel);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  async function check() {
    setBusy(true);
    setResult(""); setTemplates([]); setMatched(false); setMode("");
    try {
      const report = await inspect({data: {tenantId, channelId: channel.id}});
      setTemplates(report.templates); setMatched(report.matched);
      setResult(!report.matched
        ? (report.more ? "Inconclusive. Number absent from the first 100 results." : "Number does not match this business account.")
        : "Number matched. " + (report.total === null ? "Template access unavailable." :
          report.approved + " approved templates out of " + report.total + (report.more ? " shown on the first page." : ".")) + " Delivery untested.");
    } catch {
      setResult("Check administrator access, business account ID and Meta permissions.");
    } finally { setBusy(false); }
  }
  return <div className="mt-3 space-y-2 text-sm">
    <p>Outbound {channel.outbound_enabled ? "enabled" : "off"} · Inbound {channel.inbound_enabled ? "enabled" : "off"}</p>
    <Button variant="outline" disabled={busy} onClick={check}>{busy ? "Checking…" : "Check number & templates"}</Button>
    <p role="status">{result || "Read-only check. No message will be sent."}</p>
    {templates.length > 0 && <details><summary className="cursor-pointer py-2">Template directory</summary>
      <Input value={filter} aria-label="Filter templates" placeholder="Name, language or status" onChange={e=>setFilter(e.target.value)}/>
      <ul className="max-h-56 divide-y overflow-auto">{templates.filter(t=>[t.name,t.language,t.status].join(" ").toLowerCase().includes(filter.trim().toLowerCase())).map((t,i)=>
        <li className="break-all py-2" key={i}>{t.name} · {t.language} · {t.status}</li>)}</ul></details>}
    <div className="flex flex-wrap gap-2">
      {matched && <><Button disabled={busy} variant="outline" onClick={()=>setMode("receive")}>Receive only</Button>
        <Button disabled={busy} variant="outline" onClick={()=>setMode("reply")}>Enable replies</Button></>}
      {(channel.inbound_enabled || channel.outbound_enabled) && <Button disabled={busy} variant="outline" onClick={()=>setMode("paused")}>Pause number</Button>}
    </div>
    {mode && <div className="space-y-2 rounded-lg border p-3">
      <p>{mode==="paused"?"Stop incoming messages and outgoing sends":mode==="receive"?"Allow incoming messages and stop outbound sends":"Allow incoming and outgoing messages"} for {channel.label}?</p>
      <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={confirmMode}>Confirm</Button>
      <Button disabled={busy} variant="outline" onClick={()=>setMode("")}>Cancel</Button></div></div>}
  </div>;
}

function MappingCheck({problem,data}) {
  const check=useServerFn(checkWhatsAppMapping);
  const [result,setResult]=useState(null);
  const [pending,setPending]=useState(false);
  async function run() {
    setPending(true);
    setResult(null);
    try { setResult(await check({data})); }
    catch { setResult({failed:true}); }
    finally { setPending(false); }
  }
  return <section className="space-y-2 rounded-xl border bg-muted/30 p-4 text-sm" aria-label="Workspace checks">
    <h3 className="font-semibold">Check before adding credentials</h3>
    <p>Check workspace access and two-step verification without contacting Meta or saving a number.</p>
    <Button type="button" variant="outline" disabled={!!problem || pending} onClick={run}>
      {pending ? "Checking…" : "Check workspace"}
    </Button>
    <div role="status" className="space-y-1">
      {problem || (result?.failed ? "Could not verify access. Check your workspace role and retry." :
        result && <>
          <p>{result.permitted ? (data.productKey==="omniqora" ? "Workspace administrator confirmed." : "Product connection and Connect access confirmed.") :
            <>Check the source tenant, product assignment and Connect subscription in <a href="/app/tenant-factory" target="_blank" rel="noopener noreferrer" className="underline">Tenant Factory</a>.</>}</p>
          <p>{result.mfa ? "Two-step verification confirmed." : <a className="underline" href="/app/settings" target="_blank" rel="noopener noreferrer">Verify your authenticator before activation</a>}</p>
          <p className="text-muted-foreground">Number ownership, webhook delivery and replies still need separate checks.</p>
        </>)}
    </div>
  </section>;
}

function ServiceSetup({channels,webhook}:{channels:Channel[];webhook:string}) {
  const [key,choose]=useState("motoresq");
  const contract=connectManifest(key);
  const senders=channels.filter(c=>c.product_key===key);
  const direct:Record<string,[string,string]>={
    motoresq:["https://dcrdsarvdlqfcicgwymq.supabase.co/functions/v1/whatsapp-webhook","Check coverage, customer sign-in and quote approval before secure payment. A chat does not dispatch a driver."],
    mealdeck:["https://mealdeck.co.uk/api/whatsapp/webhook","Luton collection and kerbside ordering use MealDeck’s own worker. Check the menu, approval switches, expiring checkout link and verified payment receipt."],
    fastremit:["/api/provider-callback/whatsapp","Use the verified MoneyBridge production origin with this path. Check sender isolation, opt-out and support. Keep identity and payment details in the authenticated app."]
  };
  const route=Object.hasOwn(direct,key)?direct[key]:undefined;
  const priority=["motoresq","epos","mealdeck","fastremit","dishbee","dishbee-plus","skillfinch","unipathways"];
  const rank=(k:string)=>priority.includes(k)?priority.indexOf(k):priority.length;
  const advice=key==="epos"?"Require the St Albans location binding for its menu. Confirm kitchen acceptance and payment independently. Exclude court details.":
    ["dishbee","dishbee-plus"].includes(key)?"Confirm the venue and marketplace owner. Recheck inventory and payment before kitchen handoff.":
    ["skillfinch","unipathways","traindirekt","quantminster","stemcoach","lessonahead","ilmvero"].includes(key)?"Match course identity, authorised school, approved revision and learner consent. Keep documents and fees in the portal.":
    ["gabley","premisora","immoviq","domureva","gabley-retrofit"].includes(key)?"Verify branch and property access before enabling viewing or maintenance updates. Keep keys, codes and documents private.":
    "Check the assigned business, consent and an authorised human handover.";
  return <details className="mb-5 min-w-0 rounded-xl border bg-card p-4">
    <summary className="cursor-pointer font-semibold">Business setup and checkout routes</summary>
    <div className="mt-4 grid min-w-0 gap-4 text-sm md:grid-cols-2">
      <div className="min-w-0">
        <label className="font-medium">Product
          <select className="mt-1 min-h-11 w-full min-w-0 rounded-md border bg-background px-2" value={key} onChange={e=>choose(e.target.value)}>
            {[...CONNECT_PRODUCT_MANIFESTS].sort((a,b)=>rank(a.product)-rank(b.product)||a.name.localeCompare(b.name)).map(m=>
              <option key={m.product} value={m.product}>{m.name}</option>)}
          </select>
        </label>
        <p className="my-2">{contract?.receiptOnly?"Omniqora accepts receipts only.":"Omniqora channel setup supported."} {senders.length} saved in this workspace.</p>
        <p className="break-words text-muted-foreground">Registered events · {contract?.events.join(", ")}</p>
      </div>
      <div aria-live="polite" className="min-w-0 space-y-2 rounded-lg bg-muted/50 p-3">
        <strong>{route?"Direct product callback":contract?.receiptOnly?"Messaging pending":"Omniqora callback on this site"}</strong>
        {(route||!contract?.receiptOnly)&&<code className="block break-all text-xs">{route?.[0]??webhook}</code>}
        <p>{route?.[1]??advice}</p>
        <p className="text-xs text-muted-foreground">Confirm production ownership and the app subscription before changes. Use one receiving route per number. This view does not verify deployment or change settings.</p>
      </div>
    </div>
  </details>;
}
