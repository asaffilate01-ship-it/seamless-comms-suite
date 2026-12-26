// Use inside the existing callback owner, never as a second subscription.
// Only the source worker receives phone numbers, precise pins and free text.
import {
  parseMetaWhatsAppPayload,
  verifyMetaWhatsAppSignature,
} from "../../../src/modules/connect/meta-whatsapp-security";
import { z } from "zod";
const input = z
  .object({
    phoneId: z.string().regex(/^\d{3,30}$/),
    wabaId: z.string().regex(/^\d{3,30}$/),
    secret: z.string().min(32),
  })
  .strict();
const pin = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
const msg = z.object({
  id: z.string().min(1).max(255),
  from: z.string().regex(/^\d{7,20}$/),
  timestamp: z.string().regex(/^\d{10}$/),
  type: z.string().max(60),
  text: z.object({ body: z.string().min(1).max(4096) }).optional(),
  location: pin.optional(),
});
export async function verifiedTurns(
  raw: string,
  signature: string | null,
  registration: z.input<typeof input>,
  now = Date.now(),
) {
  const cfg = input.parse(registration);
  if (!(await verifyMetaWhatsAppSignature(raw, signature, cfg.secret)))
    throw Error("Invalid signature");
  const { body } = parseMetaWhatsAppPayload(raw);
  const turns = [];
  const ids = new Set<string>();
  for (const e of body.entry)
    for (const c of e.changes) {
      if (c.field !== "messages") continue;
      if (e.id !== cfg.wabaId || c.value.metadata?.phone_number_id !== cfg.phoneId)
        throw Error("Wrong account or sender");
      for (const rawMessage of c.value.messages ?? []) {
        const m = msg.parse(rawMessage),
          received = Number(m.timestamp) * 1000;
        if (received > now + 60000 || now - received >= 86400000) throw Error("Review timestamp");
        if (ids.has(m.id)) continue;
        ids.add(m.id);
        // Signed choices, media, calls and delivery receipts stay on the source handler.
        const source =
          m.type === "text" && m.text
            ? { kind: "text" as const, text: m.text.body }
            : m.type === "location" && m.location
              ? { kind: "location" as const, ...m.location }
              : null;
        if (source) turns.push({ sender: m.from, messageId: m.id, received, source });
      }
    }
  return turns;
}
