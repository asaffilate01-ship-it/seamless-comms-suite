import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export function trustedStudio() {
  const origin = import.meta.env?.["VITE_VOXENTRI_ORIGIN"];
  try {
    return origin &&
      new URL(origin).protocol === "https:" &&
      new URL(origin).origin === origin
      ? String(origin)
      : null;
  } catch {
    return null;
  }
}
export function StudioLink({
  reviewed,
  verify,
}: {
  reviewed: string;
  verify: () => Promise<string>;
}) {
  const target = trustedStudio();
  const [connected, setConnected] = useState(false),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  const active = useRef<{ nonce: string; until: number } | null>(null);
  const sending = useRef(false);
  useEffect(() => {
    if (!target || !window.opener) return;
    function receive(e: MessageEvent) {
      if (e.origin !== target || !window.opener || e.source !== window.opener)
        return;
      const d = e.data;
      if (!d || typeof d.nonce !== "string" || !/^[-a-f0-9]{36}$/.test(d.nonce))
        return;
      if (d.type === "voxentri.invite.v1" && !active.current) {
        active.current = { nonce: d.nonce, until: Date.now() + 300000 };
        setConnected(true);
      } else if (
        d.type === "voxentri.received.v1" &&
        active.current?.nonce === d.nonce &&
        sending.current
      ) {
        active.current = null;
        setBusy(false);
        setConnected(false);
        setStatus(
          "Brief received for review. Return to Voxentri to choose a brand.",
        );
      }
    }
    const expire = setInterval(() => {
      if (
        active.current &&
        (active.current.until < Date.now() ||
          !window.opener ||
          window.opener.closed)
      ) {
        active.current = null;
        setConnected(false);
        setBusy(false);
        setStatus("Link expired. Reopen from Voxentri or download the brief.");
      }
    }, 1000);
    window.addEventListener("message", receive);
    return () => {
      active.current = null;
      clearInterval(expire);
      window.removeEventListener("message", receive);
    };
  }, [target]);
  async function send() {
    const session = active.current;
    if (!target || !session || sending.current) return;
    sending.current = true;
    setBusy(true);
    setStatus("Checking current brief and permissions…");
    try {
      const fresh = await verify();
      if (!active.current || session !== active.current) return;
      if (
        fresh !== reviewed ||
        session.until <= Date.now() ||
        !window.opener ||
        window.opener.closed
      )
        throw Error();
      window.opener.postMessage(
        { type: "omniqora.brief.v1", nonce: session.nonce, raw: fresh },
        target,
      );
      session.until = Math.min(session.until, Date.now() + 10000);
      setStatus("Waiting for the receiving wizard…");
    } catch {
      if (active.current === session) {
        sending.current = false;
        setBusy(false);
        setStatus("Transfer stopped. Refresh and review the brief again.");
      }
    }
  }
  if (!target) return null;
  return (
    <div className="space-y-2 text-sm">
      {connected && (
        <Button disabled={busy} onClick={send}>
          Send reviewed brief to Voxentri
        </Button>
      )}
      <p role="status">
        {status ||
          (connected
            ? "Destination · " + target
            : "Start a direct transfer from the Voxentri project wizard.")}
      </p>
    </div>
  );
}
