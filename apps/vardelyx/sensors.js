import { native, position, tagReader } from "./bridge.js";
import jsQR from "jsqr";
export const locate = () =>
  native
    ? position()
    : new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(
          (p) =>
            resolve({
              x: p.coords.latitude,
              y: p.coords.longitude,
              acc: p.coords.accuracy,
              stamp: new Date(p.timestamp).toISOString(),
            }),
          () => reject(Error("Allow precise location and try again outside.")),
          { maximumAge: 0, enableHighAccuracy: true, timeout: 15000 },
        ),
      );
export async function scan(mode, signal, video) {
  if (mode === "GPS") return null;
  if (mode === "NFC") {
    if (native) return tagReader(signal);
    if (!window.NDEFReader)
      throw Error("Web NFC unavailable. Use an NFC-enabled Android browser over HTTPS.");
    const reader = new window.NDEFReader();
    await reader.scan({ signal });
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      reader.onreadingerror = () => reject(Error("Unreadable NFC tag"));
      reader.onreading = ({ message }) => {
        const r = message.records.find((r) => r.recordType === "text");
        if (!r) return reject(Error("Use a Vardelyx text tag"));
        resolve(new TextDecoder().decode(r.data));
      };
    });
  }
  const media = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: "environment" }, width: { ideal: 720 } },
  });
  try {
    signal.throwIfAborted();
    video.srcObject = media;
    await video.play();
    const canvas = document.createElement("canvas"),
      ctx = canvas.getContext("2d", { willReadFrequently: true });
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    while (!signal.aborted) {
      ctx.drawImage(video, 0, 0);
      const { width, height } = canvas;
      const qr = jsQR(ctx.getImageData(0, 0, width, height).data, width, height);
      if (qr) return qr.data;
      await new Promise((resolve) => setTimeout(resolve, 180));
    }
    signal.throwIfAborted();
  } finally {
    media.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  }
}
