import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { captions, networks, replySuggestion } from "./social-copy";
import type { BriefRow } from "./voxentri";

type Item = {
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
      media({
        brief: m.brief,
        cover: m.cover,
        video: m.video,
        imageUrl: URL.createObjectURL(img),
        videoUrl: URL.createObjectURL(vid),
      });
    } catch {
      say(
        "Select the matching Voxentri proof.json, cover.png and proof.mp4 together.",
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
      await q.refetch();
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
        decision only. Publishing is manual.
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
          Voxentri media · select proof.json, cover.png and proof.mp4 together
          <input
            multiple
            type="file"
            accept=".png,.mp4,.json"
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
              aria-label="Silent video proof"
              controls
              src={proof.videoUrl}
            />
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
              rights, consent and disclosures.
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
