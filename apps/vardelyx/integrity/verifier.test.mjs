import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { appId, validatePlay, verify } from "./verifier.mjs";
test("Play enforces package, build, pinned signing certificate, binding, freshness, licence and strong integrity", () => {
  const message = "synthetic challenge";
  const good = {
    requestDetails: {
      requestPackageName: appId,
      timestampMillis: Date.now(),
      requestHash: createHash("sha256").update(message).digest("base64url"),
    },
    appIntegrity: {
      appRecognitionVerdict: "PLAY_RECOGNIZED",
      packageName: appId,
      versionCode: "3",
      certificateSha256Digest: ["test-cert"],
    },
    deviceIntegrity: {
      deviceRecognitionVerdict: ["MEETS_STRONG_INTEGRITY", "MEETS_DEVICE_INTEGRITY"],
    },
    accountDetails: { appLicensingVerdict: "LICENSED" },
  };
  const check = (v) => validatePlay(v, message, "test-cert", 3);
  assert.equal(check(good).kind, "play-strong");
  for (const [key, overrides] of [
    ["requestDetails", { timestampMillis: 1 }],
    ["requestDetails", { requestHash: "different" }],
    ["appIntegrity", { versionCode: "2" }],
    ["appIntegrity", { certificateSha256Digest: [] }],
    ["appIntegrity", { packageName: "other" }],
    ["deviceIntegrity", { deviceRecognitionVerdict: ["MEETS_DEVICE_INTEGRITY"] }],
    ["accountDetails", { appLicensingVerdict: "UNLICENSED" }],
  ])
    assert.throws(() => check({ ...good, [key]: { ...good[key], ...overrides } }));
});
test("No simulated or invalid Apple or browser evidence can obtain an integrity stamp", async () => {
  for (const context of [{}, { keyId: "test", pem: "invalid", counter: 1 }]) {
    await assert.rejects(
      verify(
        { platform: "ios", token: "invalid", keyId: "test" },
        context,
        {},
        { APPLE_TEAM_ID: "TEST" },
      ),
    );
  }
  await assert.rejects(verify({ platform: "web" }, {}, {}, {}));
});
