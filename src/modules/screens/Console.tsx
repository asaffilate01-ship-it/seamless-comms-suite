import { menuCopy, isMenu } from "./Luton";
import { screenPreset } from "./sources";
import { AuthorTools } from "./AuthorTools";
import { Sources } from "./ConnectSuggestions";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Monitor, Radio, Clock3 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Artwork } from "./Player";
import type { Slide } from "./rotation";

type Device = {
  id: string;
  label: string;
  audience: string;
  seen: string | null;
  paired: boolean;
  expires: string;
};
type Post = Slide & {
  day_start: string | null;
  day_end: string | null;
  zone: string;
  audience: string;
  author: string;
  approved_by: string | null;
  renders: number;
  latest: string | null;
  origin: string;
};
type Snapshot = {
  plan?: {
    active: boolean;
    edition: string | null;
    capacity: number | null;
    until: string | null;
  };
  role: string;
  user: string;
  devices: Device[];
  posts: Post[];
  art: { id: string; uri: string; kind: string }[];
  history: {
    title: string;
    audience: string;
    withdrawn_at: string | null;
    ends: string;
    renders: number;
  }[];
};
const time = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
const local = (n: number) =>
  new Date(n - new Date(n).getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
const blank = {
  asset: "",
  title: "",
  body: "",
  theme: "indigo",
  priority: false,
};
export function ScreensConsole({
  tenantId,
  luton = false,
}: {
  tenantId: string;
  luton?: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [code, setCode] = useState(""),
    [draft, setDraft] = useState(() => ({
      ...blank,
      ...(typeof window === "undefined"
        ? null
        : screenPreset(window.location.hash)),
    })),
    [confirm, setConfirm] = useState(""),
    [request, setRequest] = useState("");
  const rpc = async (action: string, p: object = {}) => {
    const { data, error } = await (supabase as any)
      .rpc("oq_screens", { t: tenantId, action, p })
      .abortSignal(AbortSignal.timeout(12000));
    if (error)
      throw new Error(
        error.code === "PGRST202"
          ? "Screens needs its database update. Contact the platform administrator."
          : error.message.includes("access denied")
            ? "Your role does not have screen access."
            : "Could not complete this action. Check permissions, dates and connectivity.",
      );
    return data;
  };
  const q = useQuery<Snapshot>({
    queryKey: ["oq-screens", tenantId],
    queryFn: () => rpc("read"),
    retry: false,
    refetchInterval: 20000,
    enabled: !!tenantId,
  });
  if (!tenantId) return <p>Select a workspace first.</p>;
  if (q.error)
    return (
      <div role="alert">
        {q.error.message}{" "}
        <button className="underline" onClick={() => q.refetch()}>
          Retry
        </button>
      </div>
    );
  if (!q.data) return <p role="status">Checking screen access…</p>;
  const { devices, posts, user, role, art = [], history = [] } = q.data;
  const plan = q.data.plan,
    enabled = !!plan?.active;
  const admin = ["admin", "owner"].includes(role),
    audiences = [...new Set(devices.map((d) => d.audience))];
  const online = (d: Device) =>
    d.seen && Date.now() - Date.parse(d.seen) < 45000;
  async function run(
    action: string,
    p: object,
    success: string,
    done?: () => void,
  ) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      const result = await rpc(action, p);
      if (result.code) setCode(result.code);
      done?.();
      setConfirm("");
      setNotice(success);
      await q.refetch();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }
  function remove(action: string, id: string, label: string) {
    return confirm === id ? (
      <div className="oq-row">
        <button
          disabled={busy}
          className="oq-danger"
          onClick={() => run(action, { id }, label + " confirmed")}
        >
          Confirm {label.toLowerCase()}
        </button>
        <button onClick={() => setConfirm("")}>Cancel</button>
      </div>
    ) : (
      <button disabled={busy} onClick={() => setConfirm(id)}>
        {label}
      </button>
    );
  }
  return (
    <section className="oq-console">
      <header className="oq-row">
        <div>
          <h2>Omniqora Screens</h2>
          <p>Manage shared displays and approve public notices.</p>
        </div>
        <a href="/screens-player" target="_blank" rel="noopener noreferrer">
          Open player ↗
        </a>
      </header>
      {enabled ? (
        <p>
          {plan?.edition?.replaceAll("_", " ")} · {plan?.capacity} display
          allowance
        </p>
      ) : (
        <p className="oq-note" role="status">
          Screens is inactive. Ask your platform administrator to verify this
          workspace’s plan. You can still disconnect displays and withdraw
          notices.
        </p>
      )}
      <div className="oq-counts">
        <span>
          <Monitor size={18} />
          {devices.length} displays
        </span>
        <span>
          <Radio size={18} />
          {devices.filter(online).length} online
        </span>
        <span>
          <Clock3 size={18} />
          {posts.filter((p) => !p.approved_by).length} pending
        </span>
      </div>
      {notice && (
        <p role="status" className="oq-note">
          {notice}
        </p>
      )}
      <div className="oq-columns">
        <div>
          <section>
            <h3>Displays</h3>
            {admin && enabled && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = e.currentTarget;
                  setCode("");
                  void run(
                    "register",
                    Object.fromEntries(new FormData(f)),
                    "Display registered",
                    () => f.reset(),
                  );
                }}
              >
                <label>
                  Display name
                  <input
                    name="label"
                    placeholder="Entrance TV"
                    required
                    maxLength={70}
                  />
                </label>
                <label>
                  Audience group
                  <input
                    name="audience"
                    list="oq-groups"
                    placeholder="Luton · Reception"
                    required
                    maxLength={70}
                  />
                </label>
                <datalist id="oq-groups">
                  {audiences.map((a) => (
                    <option key={a} value={a} />
                  ))}
                </datalist>
                <button className="oq-primary" disabled={busy}>
                  Create pairing code
                </button>
              </form>
            )}
            {code && (
              <div className="oq-note" role="status">
                On the display, open {location.origin}/screens-player and enter{" "}
                <strong>{code}</strong> within 10 minutes.{" "}
                <button onClick={() => setCode("")}>Hide</button>
              </div>
            )}
            {!devices.length && (
              <p>
                No displays yet. An owner or administrator can register one.
              </p>
            )}
            {devices.map((d) => (
              <div className="oq-item" key={d.id}>
                <b>{d.label}</b>
                <p>
                  {d.audience} ·{" "}
                  {online(d)
                    ? "Online"
                    : d.paired
                      ? "Offline"
                      : Date.parse(d.expires) < Date.now()
                        ? "Code expired"
                        : "Awaiting pairing"}
                </p>
                {d.seen && <p>Last seen {time(d.seen)}</p>}
                {admin && remove("revoke", d.id, "Disconnect")}
              </div>
            ))}
          </section>
          <section>
            <h3>Review & schedule</h3>
            <p>
              Only a different owner or administrator can approve a submission.
            </p>
            {!posts.length && <p>No upcoming or active notices.</p>}
            {posts.map((p) => (
              <div className="oq-item" key={p.id}>
                <small>
                  {p.priority ? "Priority · " : ""}
                  {p.approved_by
                    ? Date.parse(p.starts) > Date.now()
                      ? "Scheduled"
                      : "Approved"
                    : "Pending review"}{" "}
                  · {p.audience}
                </small>
                {(p.media || isMenu(p)) && (
                  <div className="oq-preview">
                    <Artwork item={p} />
                  </div>
                )}
                {isMenu(p) && (
                  <p>
                    Approval includes changing public menu prices and the
                    MealDeck ordering QR code.
                  </p>
                )}
                <h4 dir="auto">{p.title}</h4>
                {p.day_start && (
                  <p>
                    Daily {p.day_start} – {p.day_end} ({p.zone})
                  </p>
                )}
                <div dir="auto">{p.body}</div>
                <p>
                  {time(p.starts)} – {time(p.ends)}
                </p>
                <p>
                  {p.origin} · {p.renders} devices reported rendering
                  {p.latest ? " · " + time(p.latest) : ""}
                </p>
                {admin && (
                  <div className="oq-row">
                    {enabled && !p.approved_by && p.author !== user && (
                      <button
                        className="oq-primary"
                        disabled={busy}
                        onClick={() =>
                          run(
                            "approve",
                            { id: p.id },
                            "Approved for scheduled playback",
                          )
                        }
                      >
                        Approve
                      </button>
                    )}
                    {remove("withdraw", p.id, "Withdraw")}
                  </div>
                )}
              </div>
            ))}
          </section>
          <section>
            <details>
              <summary>Recent history ({history.length})</summary>
              {history.map((p, i) => (
                <div className="oq-item" key={i}>
                  <b>{p.title}</b>
                  <p>
                    {p.audience} · {p.withdrawn_at ? "Withdrawn" : "Ended"}{" "}
                    {time(p.withdrawn_at || p.ends)} · {p.renders} devices
                    reported rendering
                  </p>
                </div>
              ))}
            </details>
          </section>
        </div>
        <section>
          <h3>New notice</h3>
          {luton && (
            <button
              type="button"
              onClick={() => {
                if (
                  (draft.title || draft.body || draft.asset) &&
                  !window.confirm(
                    "Replace this draft with the Luton menu board?",
                  )
                )
                  return;
                setRequest("");
                setDraft({ ...blank, ...menuCopy });
              }}
            >
              Use live MealDeck Luton menu
            </button>
          )}
          {isMenu({ ...draft, media: draft.asset }) && (
            <p>
              Live board · Public Load’d prices refresh automatically. Editing
              the text, adding media or marking this as priority switches to a
              static notice.
            </p>
          )}
          <Sources
            tenantId={tenantId}
            onChoose={(title, body) => {
              if (
                (draft.title || draft.body) &&
                !window.confirm("Replace the current headline and message?")
              )
                return;
              setRequest("");
              setDraft({ ...draft, title, body });
            }}
          />
          <div className="oq-preview">
            <Artwork
              item={{
                ...draft,
                media: art.find((a) => a.id === draft.asset)?.uri,
                title: draft.title || "Your headline",
                body: draft.body || "Preview your message here.",
              }}
            />
          </div>
          <form
            onChange={() => setRequest("")}
            onSubmit={(e) => {
              e.preventDefault();
              const f = e.currentTarget,
                data = Object.fromEntries(new FormData(f));
              const start = new Date(String(data.starts)),
                end = new Date(String(data.ends));
              if (
                !(end > start) ||
                end.getTime() <= Date.now() ||
                +end - +start > 90 * 86400000
              ) {
                setNotice(
                  "Choose a future end time after the start, within 90 days.",
                );
                return;
              }
              if (
                (data.day_start || data.day_end) &&
                (!data.day_start ||
                  !data.day_end ||
                  String(data.day_start) >= String(data.day_end))
              ) {
                setNotice(
                  "Choose both daily times, ending later the same day.",
                );
                return;
              }
              const id = request || crypto.randomUUID();
              setRequest(id);
              void run(
                "draft",
                {
                  ...draft,
                  audience: data.audience,
                  zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                  day_start: data.day_start,
                  day_end: data.day_end,
                  starts: start.toISOString(),
                  ends: end.toISOString(),
                  request: id,
                },
                "Submitted for independent review",
                () => {
                  setDraft(blank);
                  setRequest("");
                  f.reset();
                },
              );
            }}
          >
            <label>
              Audience
              <select name="audience" required>
                <option value="">Choose a group</option>
                {audiences.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <label>
              Headline
              <input
                required
                maxLength={70}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              Message
              <textarea
                rows={3}
                required
                maxLength={220}
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              />
            </label>
            <label>
              Approved Creative Studio media
              <select
                value={draft.asset}
                onChange={(e) => setDraft({ ...draft, asset: e.target.value })}
              >
                <option value="">Text only</option>
                {art.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.kind} · {a.uri.split("/").pop()}
                  </option>
                ))}
              </select>
            </label>
            <AuthorTools
              tenantId={tenantId}
              title={draft.title}
              body={draft.body}
              apply={(copy) => {
                setRequest("");
                setDraft({ ...draft, ...copy });
              }}
            />
            <label>
              Colour theme
              <select
                value={draft.theme}
                onChange={(e) => setDraft({ ...draft, theme: e.target.value })}
              >
                <option value="indigo">Indigo</option>
                <option value="forest">Forest</option>
                <option value="ember">Ember</option>
              </select>
            </label>
            <label>
              Starts · local time
              <input
                type="datetime-local"
                name="starts"
                required
                defaultValue={local(Date.now())}
              />
            </label>
            <label>
              Ends · local time
              <input
                type="datetime-local"
                name="ends"
                required
                defaultValue={local(Date.now() + 86400000)}
              />
            </label>
            <details>
              <summary>Limit to daily hours</summary>
              <p>
                Optional same-day window in{" "}
                {Intl.DateTimeFormat().resolvedOptions().timeZone}. Leave both
                fields empty for continuous playback.
              </p>
              <label>
                From
                <input type="time" name="day_start" />
              </label>
              <label>
                Until
                <input type="time" name="day_end" />
              </label>
            </details>
            {admin && (
              <label>
                <input
                  type="checkbox"
                  checked={draft.priority}
                  onChange={(e) =>
                    setDraft({ ...draft, priority: e.target.checked })
                  }
                />{" "}
                Override normal rotation
              </label>
            )}
            <p>
              Public text only. Avoid personal data, live prices and sensitive
              details. Offline displays can retain normal notices for five
              minutes.
            </p>
            <button
              disabled={busy || !enabled || !audiences.length}
              className="oq-primary"
            >
              Submit for review
            </button>
          </form>
        </section>
      </div>
    </section>
  );
}
