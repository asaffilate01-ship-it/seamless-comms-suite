import { inQueue, type Queue } from "@/modules/connectors/service-review";
import { advice, predict, type Product } from "@/modules/connect/service/policy";
import { InboxAdmin } from "@/modules/connect/InboxAdmin";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AppShell, StatusBadge } from "@/components/app/shell";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useTenant, canWrite } from "@/hooks/useTenant";
import { listInboxWorkspaces } from "@/lib/tenant.functions";
import { claimConversation, listConversations, listMessages, sendMessage } from "@/lib/whatsapp.functions";
import { createCase } from "@/lib/app.functions";
import { toast } from "sonner";
import { useTx, useI18nSafe } from "@/lib/i18n";
import { Send, Lock, MessageCircle, Loader2, FolderPlus } from "lucide-react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/app/inbox")({
  head: () => ({
    meta: [
      { title: "Inbox — OmniQora" },
      { name: "description", content: "All conversations in one shared team inbox." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Inbox,
});

type Conversation = {
  assignee: string | null;
  sender: string | null;
  serviceProduct?: Product | null;
  serviceReplies?: {label:string;text:string}[];
  reachable: boolean;
  id: string;
  status: string;
  last_message_at: string;
  contact: { id: string; display_name: string | null; wa_id: string } | null;
};

type Message = {
  id: string;
  direction: string;
  msg_type: string;
  body: string | null;
  status: string | null;
  created_at: string;
};

const initials = (name: string) =>
  name.split(" ").map((s) => s[0]).slice(0, 2).join("").toUpperCase();

function time(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function Inbox() {
  const initial = useTenant();
  const list = useServerFn(listInboxWorkspaces);
  const [workspaces, setWorkspaces] = useState<Awaited<ReturnType<typeof listInboxWorkspaces>>>([]);
  const [chosen, choose] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!initial.tenantId) return;
    let stale = false;
    list().then(rows => {
      if (stale) return;
      setWorkspaces(rows);
      if (rows.length === 1) choose(rows[0].id);
      if (!rows.length) setFailed(true);
    }).catch(() => { if (!stale) setFailed(true); });
    return () => { stale = true; };
  }, [initial.tenantId, list]);
  const active = workspaces.find(w => w.id === chosen);
  if (failed || initial.error) return <AppShell title="Inbox"><p role="alert">Workspace access unavailable. Sign in again or check your membership.</p></AppShell>;
  const selector = <label className="mb-4 flex min-w-0 flex-wrap items-center gap-2 text-sm font-medium">
    Inbox workspace
    <select className="min-h-11 max-w-full rounded-lg border bg-background px-3" value={chosen}
      onChange={e => choose(e.target.value)}>
      <option value="" disabled>Select a workspace</option>
      {workspaces.map(w => <option key={w.id} value={w.id}>{w.name} · {w.slug} · {w.role}</option>)}
    </select>
  </label>;
  if (!active) return <AppShell title="Inbox">{workspaces.length ? selector : <p role="status">Loading workspaces…</p>}</AppShell>;
  return <WorkspaceInbox key={active.id} tenantId={active.id} role={active.role} userId={active.userId} selector={selector} />;
}

function WorkspaceInbox({ tenantId, role, userId, selector }: {
  tenantId: string; role: string; userId: string; selector: React.ReactNode;
}) {
  const supervisor = role === "owner" || role === "admin";
  const threadPanel = useRef<HTMLDivElement>(null);
  const claim = useServerFn(claimConversation);
  const [revision, refresh] = useState(0);
  const [failed, setFailed] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [queue, setQueue] = useState<Queue>("all");
  const [query, setQuery] = useState("");
  const attempt = useRef<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  const fetchConvos = useServerFn(listConversations);
  const fetchMsgs = useServerFn(listMessages);
  const sendFn = useServerFn(sendMessage);
  const createCaseFn = useServerFn(createCase);
  const tx = useTx();
  const loc = (useI18nSafe()?.lang ?? "en") === "de" ? "de-DE" : "en-GB";

  useEffect(() => {
    if (!tenantId) return;
    let cancelled = false;
    fetchConvos({ data: { tenantId } })
      .then((rows) => {
        if (cancelled) return;
        const list = rows as Conversation[];
        setConversations(list);
        if (activeId && !list.some(c => c.id === activeId)) {
          setMessages([]); setDraft(""); attempt.current = null;
        }
        setActiveId(cur => list.some(c => c.id === cur) ? cur : list[0]?.id ?? null);
      })
      .catch(() => { if (!cancelled) setFailed(true); })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [tenantId, fetchConvos, revision, activeId]);

  useEffect(() => {
    if (!activeId) return;
    let stale = false;
    fetchMsgs({ data: { conversationId: activeId } }).then((m) => {
      if (!stale) setMessages(m as Message[]);
    }).catch(() => { if (!stale) toast.error("Message history unavailable"); });
    return () => { stale = true; };
  }, [activeId, fetchMsgs]);

  useEffect(() => {
    const timer = window.setInterval(() => refresh(n => n + 1), 60000);
    return () => window.clearInterval(timer);
  }, []);

  // Realtime inbound/outbound updates
  useEffect(() => {
    if (!tenantId) return;
    const ch = supabase
      .channel(`inbox-${tenantId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages", filter: `tenant_id=eq.${tenantId}` },
        (payload) => {
          const m = payload.new as Message & { conversation_id: string };
          if (payload.eventType === "DELETE") return;
          if (m.conversation_id === activeId) setMessages((prev) =>
            prev.some(item => item.id === m.id) ? prev.map(item => item.id === m.id ? m : item) : [...prev, m]);
          if (payload.eventType === "INSERT") refresh(n => n + 1);
        },
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations", filter: `tenant_id=eq.${tenantId}` },
        () => refresh(n => n + 1))
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [tenantId, activeId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();

    return conversations.filter((c) => inQueue(c, queue, userId) &&
      `${c.contact?.display_name ?? ""} ${c.contact?.wa_id ?? ""} ${c.sender ?? ""}`.toLowerCase().includes(q),
    );
  }, [conversations, query, queue, userId]);

  const selected = conversations.find((c) => c.id === activeId) ?? null;
  const writable = canWrite(role) && selected?.reachable && selected.status === "open" &&
    (!selected.assignee || selected.assignee === userId);
  const latest = messages.at(-1);
  const suggestion = selected?.serviceProduct && latest?.direction === "inbound" && latest.body &&
    latest.msg_type === "text" && Date.now() - Date.parse(latest.created_at) < 86400000
    ? advice(selected.serviceProduct, predict(latest.body)) : null;
  async function changeOwner() {
    if (!selected) return;
    try {
      await claim({ data: { tenantId, conversationId: selected.id, release: selected.assignee === userId } });
      refresh(n => n + 1);
    } catch { toast.error("Assignment changed or access unavailable"); refresh(n => n + 1); }
  }

  async function handleSend() {
    if (!writable || !tenantId || !activeId || !draft.trim()) return;
    if (sending) return;
    attempt.current ??= crypto.randomUUID();
    setSending(true);
    try {
      await sendFn({ data: { tenantId, conversationId: activeId, text: draft.trim(), attempt: attempt.current } });
      attempt.current = null;
      setDraft("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tx("Senden fehlgeschlagen", "Sending failed"));
    } finally {
      setSending(false);
    }
  }

  async function handleCreateCase() {
    if (!tenantId || !selected) return;
    try {
      await createCaseFn({
        data: {
          tenantId,
          conversationId: selected.id,
          title: `WhatsApp · ${selected.contact?.display_name ?? selected.contact?.wa_id ?? "Kontakt"}`,
          priority: "normal",
        },
      });
      toast.success(tx("Fall erstellt", "Case created"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tx("Fall konnte nicht erstellt werden", "Could not create case"));
    }
  }

  const busy = loading;

  return (
    <AppShell
      title="Inbox"
      subtitle={`${conversations.filter((c) => c.status === "open").length} ${tx("offen", "open")} · ${conversations.length} ${tx("Gespräche insgesamt", "conversations total")}`}
      actions={
        selected && writable ? (
          <Button size="sm" variant="outline" onClick={handleCreateCase}>
            <FolderPlus className="mr-1.5 h-3.5 w-3.5" />
            {tx("Fall anlegen", "Create case")}
          </Button>
        ) : null
      }
    >
      {selector}
      {supervisor && <InboxAdmin tenantId={tenantId} />}
      {failed ? <div role="alert">Inbox unavailable. <Button variant="outline" onClick={() => { setFailed(false); refresh(n => n + 1); }}>Retry</Button></div> : busy ? (
        <div className="grid gap-4 lg:grid-cols-[340px_1fr_320px]">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[60vh] w-full rounded-xl" />
          ))}
        </div>
      ) : conversations.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-14 text-center">
            <MessageCircle className="h-8 w-8 text-muted-foreground" />
            <h3 className="font-display text-lg font-semibold">{tx("Noch keine Gespräche", "No conversations yet")}</h3>
            <p className="max-w-md text-sm text-muted-foreground">
              {tx("Verbinde einen Kanal in den Einstellungen. Eingehende Nachrichten erscheinen hier automatisch in Echtzeit.", "Connect a channel in settings. Incoming messages appear here automatically in real time.")}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 xl:h-[calc(100dvh-19rem)] xl:min-h-[32rem] lg:grid-cols-[16rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)_16rem]">
          <Card className="flex max-h-[48dvh] flex-col overflow-hidden lg:max-h-[70dvh]">
            <div className="border-b border-border p-3">
              <select aria-label={tx("Warteschlange","Conversation queue")} className="mb-2 min-h-11 w-full rounded-md border bg-background px-2 text-sm" value={queue} onChange={e=>setQueue(e.target.value as Queue)}>
                {(["all","unassigned","mine"] as const).map(k=><option key={k} value={k}>{k==="all"?tx("Alle","All"):k==="mine"?tx("Meine offenen","My open conversations"):tx("Nicht zugewiesen","Unassigned")} ({conversations.filter(c=>inQueue(c,k,userId)).length})</option>)}
              </select>
              <Input
                aria-label={tx("Gespräche suchen","Search conversations")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tx("Suchen…", "Search…")}
                className="h-9"
              />
            </div>
            <div className="flex-1 overflow-y-auto">
              {!filtered.length && <p className="p-3 text-sm" role="status">{tx("Keine Treffer","No matching conversations")}</p>}
              {filtered.map((c) => {
                const name = c.contact?.display_name ?? c.contact?.wa_id ?? tx("Unbekannt", "Unknown");
                const active = c.id === activeId;
                return (
                  <button
                    key={c.id}
                    disabled={sending}
                    onClick={() => {
                      if (window.matchMedia("(max-width: 1023px)").matches) {
                        threadPanel.current?.focus({preventScroll:true});
                        threadPanel.current?.scrollIntoView({block:"center"});
                      }
                      if (c.id === activeId) return;
                      setMessages([]); setDraft(""); attempt.current = null; setActiveId(c.id);
                    }}
                    className={cn(
                      "flex w-full gap-3 border-b border-border px-3 py-3 text-left transition-colors",
                      active ? "bg-primary-soft/50" : "hover:bg-surface-2",
                    )}
                  >
                    <Avatar className="h-9 w-9 shrink-0">
                      <AvatarFallback className="bg-primary/10 text-xs text-primary">
                        {initials(name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">{name}</span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {time(c.last_message_at)}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
                        +{c.contact?.wa_id} · {c.sender ?? "Sender unavailable"}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card ref={threadPanel} tabIndex={-1} aria-label="Selected conversation" className="flex h-[65dvh] min-h-[25rem] min-w-0 flex-col overflow-hidden xl:h-full">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <div className="text-sm font-semibold">
                  {selected?.contact?.display_name ?? selected?.contact?.wa_id ?? "—"}
                </div>
                <div className="font-mono text-xs text-muted-foreground">+{selected?.contact?.wa_id}</div>
              </div>
              {selected && <StatusBadge status={selected.status} />}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-4 py-2 text-xs">
              <span className="min-w-0 break-words">{selected?.sender ?? "Original sender unavailable"} · {selected?.assignee ? selected.assignee === userId ? "Assigned to you" : "With another agent" : "Unassigned"}</span>
              {canWrite(role) && selected?.status === "open" && (supervisor || !selected.assignee || selected.assignee === userId) &&
                <Button size="sm" variant="outline" onClick={changeOwner}>{selected.assignee === userId ? "Release" : "Take over"}</Button>}
            </div>
            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-surface-2/40 p-4">
              {messages.length === 0 && (
                <p className="py-10 text-center text-sm text-muted-foreground">{tx("Keine Nachrichten.", "No messages yet.")}</p>
              )}
              {messages.map((m) => (
                <div key={m.id} className={cn("flex", m.direction === "inbound" ? "justify-start" : "justify-end")}>
                  <div
                    className={cn(
                      "max-w-[75%] rounded-2xl px-4 py-2.5 text-sm shadow-sm",
                      m.direction === "inbound"
                        ? "rounded-tl-sm border border-border bg-card"
                        : "rounded-tr-sm bg-primary text-primary-foreground",
                    )}
                  >
                    <div className="whitespace-pre-wrap break-words">{m.body ?? `[${m.msg_type}]`}</div>
                    <div
                      className={cn(
                        "mt-1 text-[10px]",
                        m.direction === "inbound" ? "text-muted-foreground" : "text-primary-foreground/70",
                      )}
                    >
                      {time(m.created_at)}
                      {m.status ? ` · ${m.status}` : ""}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-border p-3">
              {writable && suggestion && (
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                  {suggestion.action === "suppress" ? "Opt-out detected. Do not reply." :
                    suggestion.action === "staff" ? "Staff review required. Automation paused for this suggestion." :
                    <Button type="button" variant="outline" size="sm" disabled={sending || !!draft.trim()}
                      className="min-h-11 whitespace-normal"
                      onClick={() => { attempt.current=null; setDraft(suggestion.text); }}>
                      Review AI draft · {suggestion.action}
                    </Button>}
                </div>
              )}
              {writable && !!selected?.serviceReplies?.length && (
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">Draft a reply</span>
                  {selected.serviceReplies.map(reply => <Button key={reply.label} type="button" variant="outline" size="sm"
                    className="min-h-11 whitespace-normal" disabled={sending || !!draft.trim()}
                    onClick={()=>{ attempt.current=null; setDraft(reply.text); }}>{reply.label}</Button>)}
                </div>
              )}
              <div className="rounded-lg border border-border">
                <textarea
                  value={draft}
                  onChange={(e) => { attempt.current = null; setDraft(e.target.value); }}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") void handleSend();
                  }}
                  disabled={!writable || sending}
                  placeholder={writable ? tx("Antwort schreiben… (Cmd+↵ senden)", "Write a reply… (Cmd+↵ to send)") : tx("Nur Leserechte", "Read-only access")}
                  className="w-full resize-none rounded-t-lg bg-transparent px-3 py-2 text-sm outline-none disabled:opacity-60"
                  rows={2}
                />
                <div className="flex items-center justify-end border-t border-border px-2 py-1.5">
                  <Button size="sm" onClick={handleSend} disabled={!writable || sending || !draft.trim()}>
                    {sending ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {tx("Senden", "Send")}
                  </Button>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                <Lock className="mr-1 inline h-3 w-3" />
                {tx("Sensible Dokumente werden über kurzlebige Portal-Links erfasst, nicht als Chat-Anhang.", "Sensitive documents are collected via short-lived portal links, not chat attachments.")}
              </p>
            </div>
          </Card>

          <Card className="overflow-y-auto">
            <CardContent className="space-y-5 p-5">
              <div>
                <h4 className="text-xs uppercase tracking-wide text-muted-foreground">Kontakt</h4>
                <div className="mt-2 rounded-lg border border-border p-3 text-sm">
                  <div className="font-semibold">
                    {selected?.contact?.display_name ?? tx("Unbekannt", "Unknown")}
                  </div>
                  <div className="font-mono text-xs text-muted-foreground">+{selected?.contact?.wa_id}</div>
                  <div className="mt-2">
                    <Badge variant="secondary" className="text-[10px]">WhatsApp</Badge>
                  </div>
                </div>
              </div>
              <div>
                <h4 className="text-xs uppercase tracking-wide text-muted-foreground">{tx("Gespräch", "Conversation")}</h4>
                <div className="mt-2 space-y-1.5 rounded-lg border border-border p-3 text-xs text-muted-foreground">
                  <div>
                    Status: <span className="capitalize text-foreground">{selected?.status}</span>
                  </div>
                  <div>
                    {tx("Letzte Nachricht", "Last message")}:{" "}
                    <span className="text-foreground">
                      {selected ? new Date(selected.last_message_at).toLocaleString(loc) : "—"}
                    </span>
                  </div>
                  <div>
                    {tx("Nachrichten", "Messages")}: <span className="text-foreground">{messages.length}</span>
                  </div>
                </div>
              </div>
              <div>
                <h4 className="text-xs uppercase tracking-wide text-muted-foreground">{tx("Rolle", "Role")}</h4>
                <p className="mt-2 text-xs text-muted-foreground">
                  {tx("Angemeldet als", "Signed in as")} <span className="font-medium capitalize text-foreground">{role ?? "—"}</span>.{" "}
                  {writable ? tx("Antworten erlaubt.", "Replies allowed.") : tx("Nur Lesezugriff.", "Read-only access.")}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
