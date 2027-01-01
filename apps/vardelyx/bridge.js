import { Capacitor, registerPlugin } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { App } from "@capacitor/app";
export const native = Capacitor.isNativePlatform();
const plugin = registerPlugin("Vardelyx");
export async function position() {
  const { coords, timestamp } = await Geolocation.getCurrentPosition({
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: 0,
  });
  return {
    x: coords.latitude,
    y: coords.longitude,
    acc: coords.accuracy,
    stamp: new Date(timestamp).toISOString(),
  };
}
export async function tagReader(signal) {
  signal.throwIfAborted();
  const stop = () => plugin.cancelTag().catch(() => {});
  signal.addEventListener("abort", stop, { once: true });
  try {
    return (await plugin.readTag()).text;
  } finally {
    signal.removeEventListener("abort", stop);
  }
}
export function feedback() {
  if (native) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
}
export function onPause(stop) {
  if (!native) return;
  const handle = App.addListener("appStateChange", ({ isActive }) => {
    if (!isActive) stop();
  });
  return () => {
    handle.then((h) => h.remove()).catch(() => {});
  };
}
const env = import.meta.env ?? {};
export const integrityAvailable =
  native &&
  env.VITE_INTEGRITY_URL?.startsWith("https://") &&
  (Capacitor.getPlatform() === "ios" || !!env.VITE_PLAY_PROJECT);
export async function checkDevice(db, t, u, store) {
  if (!integrityAvailable) throw Error("Native verifier is not configured.");
  const { device: d, proof: key } = await store.identity();
  const { data, error } = await db.rpc("vx_challenge", { t, d });
  if (error) throw Error("Device challenge unavailable. Check your connection and access.");
  const n = data.nonce,
    text = ["vx-integrity-v1", t, u, d, n].join("|"),
    encoder = new TextEncoder();
  const proof = Array.from(
    new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(text))),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
  const message = text + "|" + proof;
  const hash = btoa(
    String.fromCharCode(
      ...new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(message))),
    ),
  )
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  const evidence = await plugin.attest({
    message,
    hash,
    project: env.VITE_PLAY_PROJECT,
    keyId: data.keyId,
  });
  const {
    data: { session },
  } = await db.auth.getSession();
  if (session?.user.id !== u) throw Error("Sign in again before verifying.");
  const response = await fetch(new URL("/verify", env.VITE_INTEGRITY_URL), {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(25000),
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + session.access_token,
    },
    body: JSON.stringify({ t, d, n, proof, platform: Capacitor.getPlatform(), ...evidence }),
  });
  if (!response.ok || !(await response.json()).checked)
    throw Error("Verification failed. Check the signed app and device with your supervisor.");
}
