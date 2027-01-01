import { createHash } from "node:crypto";
import { verifyAttestation, verifyAssertion } from "node-app-attest";
export const appId = "uk.co.itechlounge.vardelyx";
export function boundMessage({ t, u, d, n, proof }) {
  return ["vx-integrity-v1", t, u, d, n, proof].join("|");
}
export function validatePlay(verdict, message, cert, minVersion, now = Date.now()) {
  const { requestDetails: r, appIntegrity: a, deviceIntegrity: d, accountDetails: b } = verdict;
  const age = now - Number(r?.timestampMillis);
  if (
    !cert ||
    !Number.isSafeInteger(minVersion) ||
    minVersion < 1 ||
    r?.requestPackageName !== appId ||
    r?.requestHash !== createHash("sha256").update(message).digest("base64url") ||
    !(age >= -5000 && age <= 120000) ||
    a?.appRecognitionVerdict !== "PLAY_RECOGNIZED" ||
    a.packageName !== appId ||
    !Array.isArray(a.certificateSha256Digest) ||
    !a.certificateSha256Digest.includes(cert) ||
    !(Number(a.versionCode) >= minVersion) ||
    !Array.isArray(d?.deviceRecognitionVerdict) ||
    !d.deviceRecognitionVerdict.includes("MEETS_STRONG_INTEGRITY") ||
    !d.deviceRecognitionVerdict.includes("MEETS_DEVICE_INTEGRITY") ||
    b?.appLicensingVerdict !== "LICENSED"
  )
    throw Error("Play verdict declined");
  return { kind: "play-strong", kid: null, pub: null, seq: null };
}
export async function verify(input, context, expected, config, decodePlay) {
  const message = boundMessage(expected);
  if (input.platform === "android" && input.token && !context.keyId) {
    const verdict = await decodePlay(input.token);
    return validatePlay(
      verdict,
      message,
      config.PLAY_CERT_SHA256_BASE64URL,
      Number(config.PLAY_MIN_BUILD),
    );
  }
  if (input.platform !== "ios" || !config.APPLE_TEAM_ID || !input.keyId || !input.token)
    throw Error("Unsupported attestation");
  const settings = { bundleIdentifier: appId, teamIdentifier: config.APPLE_TEAM_ID };
  const token = Buffer.from(input.token, "base64");
  if (context.keyId) {
    if (context.keyId !== input.keyId) throw Error("Wrong key");
    const { signCount } = verifyAssertion({
      ...settings,
      payload: message,
      assertion: token,
      publicKey: context.pem,
      signCount: context.counter,
    });
    return { kind: "apple-production", kid: input.keyId, pub: null, seq: signCount };
  }
  const { keyId, publicKey } = verifyAttestation({
    ...settings,
    attestation: token,
    challenge: message,
    keyId: input.keyId,
    allowDevelopmentEnvironment: false,
  });
  return { kind: "apple-production", kid: keyId, pub: publicKey, seq: 0 };
}
