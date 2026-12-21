import { Luton, isMenu } from "./Luton";
import { useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { choose, type Playlist, type Slide } from "./rotation";
import "./screens.css";

export function Artwork({
  item,
  offline = false,
  brand,
}: {
  offline?: boolean;
  brand?: string | null;
  item: Pick<Slide, "media" | "theme" | "priority" | "title" | "body">;
}) {
  if (isMenu(item)) return <Luton offline={offline} />;
  return (
    <article className={"oq-art oq-" + item.theme}>
      {item.media &&
        (/\.(mp4|webm)$/.test(item.media) ? (
          <video
            className="oq-bg"
            key={item.media}
            src={item.media}
            muted
            autoPlay
            playsInline
            loop
          />
        ) : (
          <img
            className="oq-bg"
            referrerPolicy="no-referrer"
            src={item.media}
            alt=""
          />
        ))}
      <div>{item.priority ? "Priority notice" : brand || "Announcement"}</div>
      <h2 dir="auto">{item.title}</h2>
      <p dir="auto">{item.body}</p>
    </article>
  );
}

const key = "oq.screen.v1";
export function ScreenPlayer() {
  const [secret, setSecret] = useState(""),
    [list, setList] = useState<Playlist | null>(null),
    [now, setNow] = useState(Date.now),
    [offline, setOffline] = useState(false),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const painted = useRef<string | null>(null);
  useEffect(() => {
    if (!secret || !navigator.wakeLock) return;
    let cancelled = false,
      lock: WakeLockSentinel | undefined;
    async function acquire() {
      if (document.visibilityState !== "visible" || cancelled) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (cancelled) await next.release();
        else lock = next;
      } catch {
        /* Kiosk policy may disallow screen wake locks. */
      }
    }
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
    };
  }, [secret]);
  const current = choose(list, now, offline);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved) setSecret(saved);
    } catch {
      setMessage("Allow storage on this device before pairing.");
    }
  }, []);
  useEffect(() => {
    if (!current || offline) return;
    let frame = 0;
    const mark = () => {
      if (document.visibilityState === "visible") painted.current = current.id;
    };
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(mark);
    });
    return () => cancelAnimationFrame(frame);
  }, [current?.id, offline, list]);
  useEffect(() => {
    if (!secret) return;
    let stopped = false,
      timer = 0;
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    async function poll() {
      try {
        const { data, error } = await (supabase as any)
          .rpc("oq_player", { secret, rendered: painted.current })
          .abortSignal(AbortSignal.timeout(8000));
        if (stopped) return;
        if (error || !data) throw Error();
        if (data.denied) {
          localStorage.removeItem(key);
          setSecret("");
          setList(null);
          setMessage("Device disconnected. Request another pairing code.");
          return;
        }
        painted.current = null;
        setList(data);
        setOffline(false);
      } catch {
        if (!stopped) setOffline(true);
      }
      if (!stopped) timer = window.setTimeout(poll, 10000);
    }
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(clock);
    };
  }, [secret]);
  return (
    <main className="oq-player">
      {!secret ? (
        <form
          className="oq-pair"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const code = String(
              new FormData(e.currentTarget).get("code"),
            ).replace(/[ -]/g, "");
            setBusy(true);
            setMessage("");
            try {
              const device = Array.from(
                crypto.getRandomValues(new Uint8Array(32)),
                (b) => b.toString(16).padStart(2, "0"),
              ).join("");
              localStorage.setItem(key + ".probe", "1");
              localStorage.removeItem(key + ".probe");
              const { data, error } = await (supabase as any)
                .rpc("oq_player", { secret: device, code })
                .abortSignal(AbortSignal.timeout(10000));
              if (error || !data) throw Error();
              if (data.denied) {
                setMessage(
                  "Invalid or expired code. Ask your administrator for a new one.",
                );
                return;
              }
              localStorage.setItem(key, device);
              setList(data);
              setSecret(device);
              setOffline(false);
            } catch {
              setMessage(
                "Pairing failed. Check network and device storage, then retry.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <strong>Omniqora Screens</strong>
          <h1>Pair this display</h1>
          <button
            type="button"
            onClick={() =>
              document.documentElement
                .requestFullscreen?.()
                .catch(() =>
                  setMessage(
                    "Full screen unavailable. Use the device display settings.",
                  ),
                )
            }
          >
            Enter full screen
          </button>
          <label>
            One-time code
            <input
              name="code"
              autoComplete="off"
              required
              minLength={12}
              maxLength={16}
              placeholder="XXXX XXXX XXXX"
            />
          </label>
          <button disabled={busy}>
            {busy ? "Connecting…" : "Connect display"}
          </button>
          <p role="status">{message}</p>
        </form>
      ) : current ? (
        <Artwork offline={offline} item={current} brand={list?.brand} />
      ) : (
        <p role="status">
          {offline
            ? "Reconnecting…"
            : list?.paused
              ? "Display paused"
              : list
                ? "Waiting for scheduled content"
                : "Connecting…"}
        </p>
      )}
      {secret && offline && current && <small>Offline</small>}
    </main>
  );
}
