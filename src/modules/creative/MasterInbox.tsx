import { useEffect, useRef, useState } from "react";
import { reviewFile } from "./master";
import { trustedStudio } from "./StudioLink";

export function MasterInbox({
  reviewed,
  verify,
}: {
  reviewed: string;
  verify: () => Promise<string>;
}) {
  const target = trustedStudio();
  const [linked, link] = useState(false),
    [status, say] = useState(""),
    [busy, wait] = useState(false);
  const [receipt, show] = useState<{ url: string; sha: string; job: string }>();
  const [decoded, ready] = useState(false);
  const session = useRef<{
    nonce: string;
    until: number;
    stage: string;
  } | null>(null);
  const check = useRef(verify);
  check.current = verify;
  useEffect(() => {
    if (!target || !window.opener) return;
    const origin = target;
    const peer = window.opener as Window;
    const { source, requestId } = JSON.parse(reviewed);
    let url = "";
    function stop(message: string) {
      session.current = null;
      link(false);
      wait(false);
      say(message);
    }
    async function receive(e: MessageEvent) {
      if (
        e.origin !== origin ||
        e.source !== peer ||
        peer !== window.opener ||
        !e.data ||
        typeof e.data.nonce !== "string" ||
        !/^[-a-f0-9]{36}$/.test(e.data.nonce)
      )
        return;
      const d = e.data;
      if (d.type === "voxentri.master.offer" && !session.current && !url) {
        session.current = {
          nonce: d.nonce,
          until: Date.now() + 300000,
          stage: "offer",
        };
        link(true);
        return;
      }
      const s = session.current;
      if (
        !s ||
        s.nonce !== d.nonce ||
        s.until <= Date.now() ||
        s.stage !== "waiting"
      )
        return;
      if (d.type === "voxentri.master.stop") {
        stop("Transfer stopped. Check the brief and reopen from Finishing.");
        return;
      }
      if (d.type !== "voxentri.master.file") return;
      s.stage = "checking";
      try {
        const result = await reviewFile(d, requestId, source);
        if ((await check.current()) !== reviewed || s.until <= Date.now())
          throw Error();
        if (session.current !== s) return;
        url = URL.createObjectURL(result.file);
        show({ url, sha: result.sha, job: result.job });
        stop(
          "Private preview received. Watch the complete video and check rights before any further use.",
        );
        peer.postMessage(
          { type: "omniqora.master.received", nonce: s.nonce },
          origin,
        );
      } catch {
        if (session.current === s)
          stop("File, access or brief check failed. Review again.");
      }
    }
    const timer = setInterval(() => {
      if (
        session.current &&
        (Date.now() >= session.current.until || peer.closed)
      )
        stop("Transfer closed. Reopen from Finishing.");
    }, 1000);
    window.addEventListener("message", receive);
    return () => {
      session.current = null;
      clearInterval(timer);
      window.removeEventListener("message", receive);
      if (url) URL.revokeObjectURL(url);
    };
  }, [target, reviewed]);
  async function request() {
    const s = session.current;
    if (!target || !s || s.stage !== "offer") return;
    s.stage = "checking";
    wait(true);
    try {
      if (
        (await verify()) !== reviewed ||
        Date.now() >= s.until ||
        !window.opener ||
        window.opener.closed
      )
        throw Error();
      if (s !== session.current) return;
      const { requestId, source } = JSON.parse(reviewed);
      s.stage = "waiting";
      window.opener.postMessage(
        { type: "omniqora.master.request", nonce: s.nonce, requestId, source },
        target,
      );
      say("Waiting for the approved MP4 from Voxentri…");
    } catch {
      if (session.current === s) {
        session.current = null;
        link(false);
        wait(false);
        say("Access or brief changed. Review again.");
      }
    }
  }
  if (!linked && !status && !receipt) return null;
  return (
    <div className="space-y-3 break-words text-sm">
      {linked && (
        <>
          <p>
            Request this brief’s MP4 from {target}. Only the brief identifier
            and production type are sent. The preview is held in this tab until
            you change the brief or close it.
          </p>
          <button
            type="button"
            className="min-h-11 rounded-md bg-primary px-4 text-primary-foreground"
            disabled={busy}
            onClick={request}
          >
            Receive private MP4
          </button>
        </>
      )}
      <p role="status">{status}</p>
      {receipt && (
        <>
          <video
            className="w-full rounded-lg"
            controls
            playsInline
            src={receipt.url}
            onLoadedMetadata={(e) =>
              ready(
                e.currentTarget.videoWidth > 0 &&
                  Number.isFinite(e.currentTarget.duration) &&
                  e.currentTarget.duration > 0,
              )
            }
            onError={() => {
              ready(false);
              say("Playback failed. Check the video format.");
            }}
          />
          <p className="break-all">
            Master {receipt.job} · SHA-256 {receipt.sha}
          </p>
          {decoded && (
            <a
              className="inline-block min-h-11 underline"
              download={"review-" + receipt.job + ".mp4"}
              href={receipt.url}
            >
              Save private review copy
            </a>
          )}
        </>
      )}
    </div>
  );
}
