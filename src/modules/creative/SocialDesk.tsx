import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { captions, networks, replySuggestion } from "./social-copy";
import type { BriefRow } from "./voxentri";

type Profile = { id: string; kit: string; channel: string; remote: string };
type Thread = {
  profile: string;
  ref: string;
  topic: string;
  state: string | null;
};
type Ops = {
  profiles: Profile[];
  threads: Thread[];
  admin: boolean;
  suggestions: {
    profile: string;
    topic: string;
    caption: string;
    uses: number;
  }[];
  dispatches: { id: string; receipt: string | null }[];
};
type Item = {
  profile?: string;
  id: string;
  kind: string;
  brand: string;
  channel: string;
  caption: string;
  brief: string;
  state: string;
  mine: boolean;
  stale: boolean;
  cover: string;
  video: string;
  reason: string;
  thread_ref: string;
};
type Desk = {
  items: Item[];
  alerts: { day: string; waiting: number }[];
  reviewer: boolean;
};
type Kit = {
  id: string;
  name: string;
  status: string;
  required_disclaimers?: string[];
  banned_terms?: string[];
};
type Brief = BriefRow & { brand_kit_id: string; channels: string[] };
type Proof = {
  brief: string;
  cover: string;
  video: string;
  imageUrl: string;
  videoUrl: string;
  trackUrl?: string;
  voiceLines?: string[];
};
const field =
  "mt-1 block w-full min-w-0 rounded-md border bg-background p-2 min-h-11";
const btn =
  "rounded-md border px-3 py-2 min-h-11 font-medium hover:bg-accent disabled:opacity-50";
const main =
  "rounded-md bg-primary px-4 py-2 text-primary-foreground min-h-11 disabled:opacity-50";
async function digest(f: File) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await f.arrayBuffer()),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
export function SocialDesk({
  tenantId,
  briefs,
  kits,
}: {
  tenantId: string;
  briefs: Brief[];
  kits: Kit[];
}) {
  const [day, date] = useState(() =>
    new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/London" }).format(
      new Date(),
    ),
  );
  const [proof, media] = useState<Proof | null>(null),
    [busy, lock] = useState(false),
    [note, say] = useState("");
  const [edits, edit] = useState<Record<string, string>>({}),
    [omit, skip] = useState<string[]>([]);
  const [reply, respond] = useState(false),
    [ref, thread] = useState(""),
    [answer, write] = useState(""),
    [channel, network] = useState("Facebook"),
    [briefId, choose] = useState("");
  const [checked, check] = useState(false),
    [reason, why] = useState(""),
    [notify, enable] = useState(false);
  const last = useRef("");
  const ready = briefs.filter(
    (b) =>
      b.tenant_id === tenantId &&
      b.status === "ready" &&
      b.channels?.includes("social") &&
      kits.some((k) => k.id === b.brand_kit_id && k.status === "approved"),
  );
  const active = ready.find((b) => b.id === (reply ? briefId : proof?.brief));
  const kit = kits.find((k) => k.id === active?.brand_kit_id);
  const posts =
    active && day ? captions(active, day, kit?.required_disclaimers ?? []) : [];
  async function rpc(action: string, payload: object = {}) {
    const { data, error } = await (supabase.rpc as any)("social_desk", {
      _tenant: tenantId,
      _day: day,
      _action: action,
      _payload: payload,
    });
    if (error || !data)
      throw Error(
        "Check permissions, duplicate slots, source status and brand rules.",
      );
    return data as Desk;
  }
  const q = useQuery({
    queryKey: ["social-desk", tenantId, day],
    queryFn: () => rpc("list"),
    enabled: !!day,
    refetchInterval: 60000,
    refetchIntervalInBackground: true,
    retry: false,
  });
  const [kitId, pickKit] = useState(""),
    [remote, setRemote] = useState(""),
    [target, setTarget] = useState("Facebook");
  const [manual, setManual] = useState(""),
    [manualRef, setManualRef] = useState("");
  async function operations(action: string, input: object = {}) {
    const { data, error } = await (supabase.rpc as any)("social_ops", {
      _tenant: tenantId,
      _action: action,
      _input: input,
    });
    if (error || !data?.profiles) throw Error();
    return data as Ops;
  }
  const feed = useQuery({
    queryKey: ["social-ops", tenantId],
    queryFn: () => operations("list"),
    retry: false,
    refetchInterval: 60000,
  });
  const inbox = feed.isError ? undefined : feed.data;
  const profiles = inbox?.profiles ?? [];
  const currentKit = kits.find(
    (k) => k.id === kitId && k.status === "approved",
  );
  async function change(action: string, input: object) {
    lock(true);
    say("");
    try {
      await operations(action, input);
      await feed.refetch();
      setRemote("");
      setManualRef("");
      check(false);
      say("Workspace updated. No platform action taken.");
    } catch {
      say("Check account details, duplicates and access.");
    } finally {
      lock(false);
    }
  }
  const alerts = q.isError ? [] : (q.data?.alerts ?? []);
  const total = alerts.reduce((n, a) => n + a.waiting, 0);
  useEffect(() => {
    const signature = JSON.stringify(alerts);
    if (
      notify &&
      total &&
      last.current !== signature &&
      Notification.permission === "granted"
    ) {
      try {
        new Notification("Omniqora · Social review", {
          body: total + " items awaiting review in Creative Studio",
          tag: "social-" + tenantId,
        });
      } catch {
        enable(false);
        say("Browser notices unavailable. Use the review queue.");
      }
    }
    last.current = signature;
  }, [notify, total, q.data, tenantId]);
  useEffect(
    () => () => {
      if (proof) {
        URL.revokeObjectURL(proof.imageUrl);
        URL.revokeObjectURL(proof.videoUrl);
        if (proof.trackUrl) URL.revokeObjectURL(proof.trackUrl);
      }
    },
    [proof],
  );
  function reset() {
    edit({});
    skip([]);
    check(false);
    why("");
    say("");
    write("");
    thread("");
  }
  async function open(files: FileList | null) {
    media(null);
    reset();
    if (!files) return;
    lock(true);
    try {
      const list = Array.from(files),
        img = list.find((f) => f.name === "cover.png"),
        vid = list.find((f) => f.name === "proof.mp4"),
        json = list.find((f) => f.name === "proof.json");
      if (
        !json ||
        !img ||
        !vid ||
        json.size > 4096 ||
        vid.size > 50000000 ||
        img.size > 10000000
      )
        throw Error();
      const m = JSON.parse(await json.text());
      if (
        m.format !== "voxentri.social-proof.v1" ||
        m.status !== "review" ||
        m.cover !== (await digest(img)) ||
        m.video !== (await digest(vid))
      )
        throw Error();
      const track = list.find((f) => f.name === "captions.vtt");
      if (
        m.audio &&
        (!track ||
          track.size > 30000 ||
          m.audio.captions !== (await digest(track)) ||
          !Array.isArray(m.audio.script) ||
          m.audio.script.length !== 3 ||
          !m.audio.script.every((s: unknown) => typeof s === "string"))
      )
        throw Error();
      media({
        trackUrl:
          m.audio && track
            ? URL.createObjectURL(new Blob([track], { type: "text/vtt" }))
            : undefined,
        voiceLines: m.audio?.script,
        brief: m.brief,
        cover: m.cover,
        video: m.video,
        imageUrl: URL.createObjectURL(img),
        videoUrl: URL.createObjectURL(vid),
      });
    } catch {
      say(
        "Select the matching Voxentri proof.json, cover.png, proof.mp4 and any captions.vtt together.",
      );
    } finally {
      lock(false);
    }
  }
  async function run(action: string, data: object) {
    lock(true);
    say("");
    try {
      await rpc(action, {
        ...data,
        rightsChecked: checked,
        cover: proof?.cover,
        video: proof?.video,
        reason,
      });
      reset();
      say("Review queue updated. Nothing was sent.");
      await Promise.all([q.refetch(), feed.refetch()]);
    } catch {
      say(
        "Could not save. Refresh and check permissions, daily limits, source status and brand rules.",
      );
    } finally {
      lock(false);
    }
  }
  const rows = q.isError ? [] : (q.data?.items ?? []);
  const reviewSet = rows.map((i) => i.id + i.state + String(i.stale)).join(",");
  useEffect(() => {
    check(false);
  }, [reviewSet]);
  const matches = (i: Item) =>
    i.kind === "reply" ||
    (proof?.brief === i.brief &&
      proof?.cover === i.cover &&
      proof?.video === i.video);
  const batch = rows.filter(
    (i) =>
      !i.mine &&
      i.kind === "post" &&
      matches(i) &&
      !i.stale &&
      i.state === "pending",
  );
  return (
    <section className="my-6 min-w-0 space-y-4 rounded-xl border bg-card p-4 text-sm [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Daily social review</h2>
        <button className={btn} onClick={() => q.refetch()} disabled={busy}>
          Refresh
        </button>
      </div>
      <p>
        One post per brand and network per London day. Approval records a
        decision only. External delivery requires a separate action.
      </p>
      {q.isError && (
        <p role="alert">
          Queue unavailable. Check Creative access and database setup.
        </p>
      )}
      <div role="status" className="flex flex-wrap items-center gap-2">
        {q.isLoading ? "Loading moderation requests…" : note}
        {q.data?.reviewer && (
          <>
            <strong>{total} awaiting your review</strong>
            {alerts.map((a) => (
              <button
                disabled={busy}
                key={a.day}
                className={btn}
                onClick={() => {
                  reset();
                  date(a.day);
                }}
              >
                {a.day} ({a.waiting})
              </button>
            ))}
            <button
              className={btn}
              onClick={async () => {
                try {
                  if (notify) {
                    enable(false);
                    return;
                  }
                  if (
                    !("Notification" in window) ||
                    (await Notification.requestPermission()) !== "granted"
                  )
                    throw Error();
                  last.current = "";
                  enable(true);
                } catch {
                  say(
                    "Notifications unavailable. Keep this page open for in-app alerts.",
                  );
                }
              }}
            >
              {notify
                ? "Disable tab alerts"
                : "Enable browser alerts while open"}
            </button>
          </>
        )}
      </div>
      <fieldset disabled={busy || q.isError} className="min-w-0 space-y-4">
        <details className="min-w-0 rounded-lg border p-3">
          <summary className="min-h-11 cursor-pointer font-semibold">
            Accounts, weekly plan and inbox · {inbox?.threads.length ?? 0} open
          </summary>
          {feed.isError && (
            <p role="alert">
              Inbox unavailable. Check the operations migration and access.
            </p>
          )}
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <label className="min-w-0">
              Approved brand
              <select
                className={field}
                value={kitId}
                onChange={(e) => pickKit(e.target.value)}
              >
                <option value="">Select a brand</option>
                {kits
                  .filter((k) => k.status === "approved")
                  .map((k) => (
                    <option value={k.id} key={k.id}>
                      {k.name}
                    </option>
                  ))}
              </select>
            </label>
            {inbox?.admin && (
              <>
                <label>
                  Platform
                  <select
                    className={field}
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                  >
                    {networks.map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Public account ID · never enter credentials
                  <input
                    className={field}
                    value={remote}
                    onChange={(e) => setRemote(e.target.value)}
                  />
                </label>
                <button
                  className={btn}
                  disabled={!currentKit || !remote}
                  onClick={() =>
                    change("register", { kit: kitId, channel: target, remote })
                  }
                >
                  Register account reference
                </button>
              </>
            )}
          </div>
          <p className="my-2 text-muted-foreground">
            References do not grant access. The server must verify the provider
            identity separately.
          </p>
          {profiles.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-2 border-t py-2"
            >
              <span>
                {kits.find((k) => k.id === p.kit)?.name} · {p.channel} ·{" "}
                {p.remote}
                <br />
                Profile {p.id}
              </span>
              {inbox?.admin && (
                <button
                  className={btn}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Disconnect this reference and block further delivery?",
                      )
                    )
                      void change("disable", { profile: p.id });
                  }}
                >
                  Disconnect
                </button>
              )}
            </div>
          ))}
          {currentKit && day && (
            <div className="my-4">
              <h3 className="font-semibold">
                Next seven days · suggested briefs from {day}
              </h3>
              <p>
                One ready brief per day. Review this plan before preparing the
                media.
              </p>
              {Array.from({ length: 7 }, (_, i) => {
                const b = ready.filter((b) => b.brand_kit_id === kitId)[i];
                const d = new Date(day + "T12:00:00Z");
                d.setUTCDate(d.getUTCDate() + i);
                return (
                  <p key={i} className="border-b py-2">
                    {d.toISOString().slice(0, 10)} ·{" "}
                    {b?.objective || "Brief needed"}
                  </p>
                );
              })}
            </div>
          )}
          <h3 className="mt-4 font-semibold">Public comments</h3>
          <div className="my-3 grid min-w-0 gap-2 md:grid-cols-3">
            <label className="min-w-0">
              Account
              <select
                className={field}
                value={manual}
                onChange={(e) => setManual(e.target.value)}
              >
                <option value="">Select account</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.channel} · {p.remote}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Comment ID
              <input
                className={field}
                value={manualRef}
                onChange={(e) => setManualRef(e.target.value)}
              />
            </label>
            <button
              className={btn}
              disabled={!manual || !manualRef}
              onClick={() =>
                change("ingest", {
                  profile: manual,
                  events: [{ ref: manualRef, topic: "escalate" }],
                })
              }
            >
              Add for manual review
            </button>
          </div>
          {inbox?.threads.map((t) => {
            const p = profiles.find((p) => p.id === t.profile);
            if (!p) return null;
            const b = ready.find((b) => b.brand_kit_id === p.kit);
            const learned = inbox.suggestions.find(
              (v) => v.profile === p.id && v.topic === t.topic,
            );
            return (
              <article
                className="space-y-2 border-t py-3"
                key={t.profile + t.ref}
              >
                <strong>
                  {p.channel} · {p.remote} · {t.ref}
                </strong>
                <p>
                  {t.topic === "escalate"
                    ? "Manual review in the original inbox required"
                    : t.topic}{" "}
                  · {t.state ?? "Unanswered"}
                </p>
                {learned && (
                  <p>
                    Suggested wording approved {learned.uses} times. Check the
                    conversation first.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {b && !t.state && t.topic !== "escalate" && (
                    <button
                      className={btn}
                      onClick={() => {
                        reset();
                        respond(true);
                        choose(b.id);
                        network(p.channel);
                        thread(t.ref);
                        write(learned?.caption ?? replySuggestion(t.topic));
                        say("Check the conversation before requesting review.");
                      }}
                    >
                      Prepare reviewed reply
                    </button>
                  )}
                  <button
                    className={btn}
                    onClick={() =>
                      change("close", { profile: p.id, ref: t.ref })
                    }
                  >
                    Close locally
                  </button>
                </div>
              </article>
            );
          })}
        </details>
        <label className="block">
          Review date
          <input
            className={field}
            type="date"
            value={day}
            onChange={(e) => {
              reset();
              date(e.target.value);
            }}
          />
        </label>
        <label className="block">
          Voxentri media · select proof.json, cover.png, proof.mp4 and any
          captions.vtt together
          <input
            multiple
            type="file"
            accept=".png,.mp4,.json,.vtt"
            className={field}
            onChange={(e) => void open(e.target.files)}
          />
        </label>
        {proof && (
          <div className="grid grid-cols-2 gap-3">
            <img
              className="max-h-96 w-full object-contain"
              src={proof.imageUrl}
              alt="Voxentri cover for review"
            />
            <video
              className="max-h-96 w-full"
              aria-label="Video proof for moderation"
              key={proof.videoUrl}
              controls
              playsInline
              src={proof.videoUrl}
            >
              {proof.trackUrl && (
                <track
                  kind="captions"
                  srcLang="en"
                  label="English"
                  src={proof.trackUrl}
                  default
                />
              )}
            </video>
            {proof.voiceLines && (
              <div className="col-span-2 space-y-2">
                <strong>Narration transcript</strong>
                {proof.voiceLines.map((line, i) => (
                  <p key={i}>
                    {i + 1}. {line}
                  </p>
                ))}
                <p>
                  Listen to the entire video. Check pronunciation, timing,
                  captions and permission to use the voice.
                </p>
              </div>
            )}
          </div>
        )}
        <label className="block">
          <input
            type="checkbox"
            checked={reply}
            onChange={(e) => {
              reset();
              respond(e.target.checked);
            }}
          />{" "}
          Draft a reply instead of a post
        </label>
        {reply && (
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <label>
              Social brief
              <select
                className={field}
                value={briefId}
                onChange={(e) => {
                  reset();
                  choose(e.target.value);
                }}
              >
                <option value="">Select brief</option>
                {ready.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.objective}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Network
              <select
                className={field}
                value={channel}
                onChange={(e) => network(e.target.value)}
              >
                {networks.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label>
              Comment ID only
              <input
                className={field}
                value={ref}
                onChange={(e) => thread(e.target.value)}
              />
            </label>
            <label>
              Greeting or thanks · checked locally
              <input
                className={field}
                onChange={(e) => {
                  const next = replySuggestion(e.target.value);
                  write(next);
                  say(
                    next
                      ? "Check the suggested reply."
                      : "Escalate anything sensitive. No automatic reply suggested.",
                  );
                }}
              />
            </label>
            <label className="md:col-span-2">
              Response for human review
              <textarea
                className={field}
                value={answer}
                onChange={(e) => write(e.target.value)}
              />
            </label>
          </div>
        )}
        {!active ? (
          <p>
            Choose a ready social brief with an approved brand kit. For posts,
            use the advert handoff below and load its local proofs.
          </p>
        ) : (
          <>
            <h3 className="font-semibold">
              {kit?.name} · {active.objective}
            </h3>
            <p>
              Excluded terms:{" "}
              {kit?.banned_terms?.join(", ") || "None specified"}. Required
              copy: {kit?.required_disclaimers?.join(" · ") || "None specified"}
              .
            </p>
            {!reply && (
              <div className="grid gap-3 md:grid-cols-2">
                {posts.map((p) => (
                  <div className="min-w-0" key={p.channel}>
                    <label>
                      <input
                        type="checkbox"
                        checked={!omit.includes(p.channel)}
                        onChange={(e) =>
                          skip(
                            e.target.checked
                              ? omit.filter((n) => n !== p.channel)
                              : [...omit, p.channel],
                          )
                        }
                      />{" "}
                      {p.channel}
                    </label>
                    <textarea
                      aria-label={p.channel + " caption"}
                      className={field}
                      rows={6}
                      disabled={omit.includes(p.channel)}
                      value={edits[p.channel] ?? p.caption}
                      onChange={(e) =>
                        edit({ ...edits, [p.channel]: e.target.value })
                      }
                    />
                  </div>
                ))}
              </div>
            )}
            <button
              className={main}
              disabled={!day || (reply ? !ref || !answer : omit.length === 6)}
              onClick={() =>
                run("submit", {
                  brief: active.id,
                  kind: reply ? "reply" : "post",
                  ref,
                  items: reply
                    ? [{ channel, caption: answer }]
                    : posts
                        .filter((p) => !omit.includes(p.channel))
                        .map((p) => ({
                          ...p,
                          caption: edits[p.channel] ?? p.caption,
                        })),
                })
              }
            >
              Request moderation
            </button>
          </>
        )}
        <h3 className="font-semibold">Review queue · {rows.length}</h3>
        {q.data?.reviewer && (
          <>
            <label className="block">
              Feedback for returned drafts
              <input
                className={field}
                value={reason}
                onChange={(e) => why(e.target.value)}
              />
            </label>
            <label className="block">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => check(e.target.checked)}
              />{" "}
              I checked the complete copy, matching media or conversation,
              audio, voice rights, captions, consent and disclosures.
            </label>
          </>
        )}
        {rows.map((i) => (
          <article key={i.id} className="space-y-2 border-t pt-3">
            <strong>
              {i.brand} · {i.channel} · {i.kind} {i.thread_ref} ·{" "}
              {i.stale ? "Source changed" : i.state}
            </strong>
            <p className="whitespace-pre-wrap">{i.caption}</p>
            <p className="text-xs">
              Review {i.id} ·{" "}
              {i.profile
                ? (profiles.find((p) => p.id === i.profile)?.remote ??
                  "Unavailable account")
                : "Manual only"}
            </p>
            {inbox?.dispatches
              .filter((x) => x.id === i.id)
              .map((x) => (
                <p key={x.id}>
                  {x.receipt
                    ? "Recorded receipt " + x.receipt
                    : "Reserved · check provider before any further action"}
                </p>
              ))}
            {i.reason && <p>{i.reason}</p>}
            {!matches(i) && i.state !== "returned" && (
              <p>Load matching media for brief {i.brief}.</p>
            )}
            <div className="flex flex-wrap gap-2">
              {q.data?.reviewer && !i.mine && i.state === "pending" && (
                <>
                  <button
                    className={btn}
                    disabled={!checked || !matches(i) || i.stale}
                    onClick={() => run("approve", { ids: [i.id] })}
                  >
                    Approve {i.channel}
                  </button>
                  <button
                    className={btn}
                    disabled={reason.trim().length < 3}
                    onClick={() => run("return", { ids: [i.id] })}
                  >
                    Return for changes
                  </button>
                </>
              )}
              {i.mine && i.state !== "returned" && (
                <button
                  className={btn}
                  onClick={() => run("withdraw", { id: i.id })}
                >
                  Withdraw
                </button>
              )}
              {i.state === "approved" && !i.stale && matches(i) && (
                <button
                  className={btn}
                  onClick={() =>
                    rpc("list")
                      .then((fresh) => {
                        if (
                          !fresh.items.some(
                            (x) =>
                              x.id === i.id &&
                              x.state === "approved" &&
                              !x.stale &&
                              matches(x),
                          )
                        )
                          throw Error();
                        return navigator.clipboard.writeText(i.caption);
                      })
                      .then(() => say("Copied for manual use."))
                      .catch(() =>
                        say(
                          "Could not confirm or copy. Refresh and review again.",
                        ),
                      )
                  }
                >
                  Copy reviewed text
                </button>
              )}
            </div>
          </article>
        ))}
        {q.data?.reviewer && batch.length > 1 && (
          <button
            className={main}
            disabled={!checked}
            onClick={() => run("approve", { ids: batch.map((i) => i.id) })}
          >
            Approve all {batch.length} matching captions
          </button>
        )}
      </fieldset>
    </section>
  );
}
