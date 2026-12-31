import test from "node:test";
import assert from "node:assert/strict";
import QRCode from "qrcode";
import { scan, locate } from "./sensors.js";
test("Synthetic GPS and denied permission", async () => {
  navigator.geolocation = {
    getCurrentPosition: (ok) =>
      ok({ coords: { latitude: 51, longitude: 0, accuracy: 5 }, timestamp: 1000 }),
  };
  assert.deepEqual(await locate(), { x: 51, y: 0, acc: 5, stamp: "1970-01-01T00:00:01.000Z" });
  navigator.geolocation.getCurrentPosition = (_, fail) => fail();
  await assert.rejects(locate(), /precise/);
});
test("Web NFC unavailable and simulated NDEF text", async () => {
  globalThis.window = {};
  const controller = new AbortController();
  await assert.rejects(scan("NFC", controller.signal), /unavailable/);
  window.NDEFReader = class {
    async scan() {
      setTimeout(
        () =>
          this.onreading({
            message: { records: [{ recordType: "text", data: new TextEncoder().encode("abc") }] },
          }),
        5,
      );
    }
  };
  assert.equal(await scan("NFC", controller.signal), "abc");
  controller.abort();
});
test("Read QR pixels and release camera", async () => {
  const token = crypto.randomUUID();
  const canvas = {
    getContext: () => ({
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      clearRect() {},
      putImageData(img) {
        canvas.img = img;
      },
      drawImage() {},
      getImageData() {
        return canvas.img;
      },
    }),
    style: {},
  };
  await QRCode.toCanvas(canvas, token);
  let stopped = false;
  globalThis.document = { createElement: () => canvas };
  navigator.mediaDevices = {
    getUserMedia: async () => ({
      getTracks: () => [
        {
          stop: () => {
            stopped = true;
          },
        },
      ],
    }),
  };
  assert.equal(
    await scan("QR", new AbortController().signal, {
      play: async () => {},
      videoWidth: canvas.width,
      videoHeight: canvas.height,
    }),
    token,
  );
  assert.equal(stopped, true);
});
