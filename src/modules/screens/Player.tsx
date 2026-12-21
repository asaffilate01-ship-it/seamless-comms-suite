import { useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { choose, type Playlist, type Slide } from "./rotation";
import "./screens.css";

export function Artwork({
  item,
}: {
  item: Pick<Slide, "theme" | "priority" | "title" | "body">;
}) {
  return (
    <article className={"oq-art oq-" + item.theme}>
      <div>{item.priority ? "Priority notice" : "Announcement"}</div>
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
        <Artwork item={current} />
      ) : (
        <p role="status">
          {offline
            ? "Reconnecting…"
            : list
              ? "Waiting for scheduled content"
              : "Connecting…"}
        </p>
      )}
      {secret && offline && current && <small>Offline</small>}
    </main>
  );
}
