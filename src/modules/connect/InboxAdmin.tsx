import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { inboxAdministration, updateInboxAccess } from "@/lib/whatsapp.functions";

type Data = Awaited<ReturnType<typeof inboxAdministration>>;

export function InboxAdmin({ tenantId }: { tenantId: string }) {
  const load = useServerFn(inboxAdministration);
  const edit = useServerFn(updateInboxAccess);
  const [data, show] = useState<Data | null>(null);
  const [channel, choose] = useState("");
  const [busy, pending] = useState(false);
  const [error, fail] = useState(false);
  async function refresh(change?: { actor: string; grant: boolean }) {
    pending(true);
    fail(false);
    try {
      if (change) await edit({ data: {tenantId,channelId:channel,...change} });
      show(await load({data:{tenantId}}));
    } catch { show(null); fail(true); } finally { pending(false); }
  }
  return <details className="mb-4 rounded-xl border bg-card p-3" onToggle={e=>{
    if(e.currentTarget.open && !busy) void refresh();
  }}>
    <summary className="cursor-pointer text-sm font-medium">Manage number access and review Twilio reception</summary>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">Owners and administrators see all numbers. Assign each agent or viewer individually.</p>
      <Button variant="outline" size="sm" disabled={busy} onClick={()=>refresh()}>Refresh</Button>
    </div>
    {error && <p role="alert">Unable to confirm access. Refresh before trying again.</p>}
    {busy && <p role="status">Checking workspace access…</p>}
    {data && <div className="mt-3 grid min-w-0 gap-5 lg:grid-cols-2">
      <section className="min-w-0">
        <label className="text-sm font-medium">WhatsApp number
          <select disabled={busy} value={channel} onChange={e=>choose(e.target.value)}
            className="mt-1 block min-h-11 w-full rounded-lg border bg-background px-2">
            <option value="">Select a sender</option>
            {data.channels.map(c=><option key={c.id} value={c.id}>{[c.label,c.product_key,c.scope_id,c.display_phone || c.id].filter(Boolean).join(" · ")}</option>)}
          </select>
        </label>
        {channel && data.channels.some(c=>c.id===channel) && <ul className="mt-2 max-h-72 divide-y overflow-y-auto">
          {!data.staff.length && <li>No agents or viewers in this workspace.</li>}
          {data.staff.map(s=>{
            const assigned=data.assignments.some(a=>a.user_id===s.user_id && a.channel_id===channel);
            return <li key={s.user_id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <div>{s.role}<div className="break-all font-mono text-xs">{s.user_id}</div></div>
              <Button disabled={busy} variant="outline" aria-label={`${assigned?"Revoke":"Grant"} access for ${s.user_id}`}
                onClick={()=>refresh({actor:s.user_id,grant:!assigned})}>{assigned?"Revoke access":"Grant access"}</Button>
            </li>;
          })}
        </ul>}
      </section>
      <section><h3 className="text-sm font-semibold">Recent Twilio sessions</h3>
        <p className="text-xs text-muted-foreground">Voice, SMS and WhatsApp · status only</p>
        <ul className="max-h-72 divide-y overflow-y-auto">
          {!data.sessions.length && <li className="py-3 text-sm">No sessions recorded.</li>}
          {data.sessions.map(s=><li key={s.id} className="break-words py-2 text-sm">
            {s.product_key} · {s.channel} · {s.status.replaceAll("_"," ")}
            <div className="text-xs text-muted-foreground">{new Date(s.updated_at).toLocaleString()}</div>
          </li>)}
        </ul>
      </section>
    </div>}
  </details>;
}
