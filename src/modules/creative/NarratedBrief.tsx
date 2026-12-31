import { useState } from "react";
import { makeVideoBrief } from "./voxentri";
type Kit = {
  name: string;
  id: string;
  status: string;
  product_key: string | null;
  tenant_id: string;
};
type Save = {
  tenantId: string;
  brandKitId: string;
  productKey: string | null;
  objective: string;
  message: string;
  audience: string;
  callToAction: string;
  channels: ("social" | "video")[];
  assetTypes: string[];
};
const field =
  "block mt-1 min-h-11 min-w-0 w-full rounded-lg border bg-background p-3 text-foreground";
export function NarratedBrief({
  tenantId = "offline",
  kits = [],
  save,
}: {
  tenantId?: string;
  kits?: Kit[];
  save?: (data: Save) => Promise<string>;
}) {
  const [kitId, select] = useState(""),
    [name, brand] = useState(""),
    [voice, speak] = useState("awb"),
    [layout, frame] = useState("portrait"),
    [duration, length] = useState(0),
    [pace, speed] = useState(1);
  const [copy, change] = useState(["", "", ""]),
    [spoken, narrate] = useState(["", "", ""]),
    [direction, describe] = useState(""),
    [audience, target] = useState(""),
    [rights, allow] = useState(false);
  const [busy, lock] = useState(false),
    [notice, say] = useState("");
  const options = kits.filter(
    (k) => k.tenant_id === tenantId && k.status === "approved",
  );
  const kit = options.find((k) => k.id === kitId);
  const label = (save ? (kit?.name ?? "") : name).trim();
  const script = spoken.map((line, i) => line.trim() || copy[i].trim());
  const estimate = Math.ceil(
    (script.join(" ").trim().split(/\s+/).length * 60) / (150 * pace) + 2,
  );
  async function generate() {
    lock(true);
    say("");
    try {
      if (
        !label ||
        label.length > 24 ||
        !rights ||
        !copy.every((c) => c.trim().length >= 3) ||
        audience.trim().length < 2 ||
        script.some((t) => /[<>\x00-\x1f]/.test(t)) ||
        copy.some((x, i) =>
          x.split(/\s+/).some((w) => w.length > (i === 1 ? 29 : 18)),
        )
      ) {
        say(
          "Check brand length, audience, rights and short plain-text lines. Split long words.",
        );
        return;
      }
      const [objective, message, callToAction] = copy.map((c) => c.trim());
      const request = {
        tenantId,
        brandKitId: kitId,
        productKey: kit?.product_key ?? null,
        objective,
        message,
        callToAction,
        audience: audience.trim(),
        channels: ["social", "video"] as Save["channels"],
        assetTypes: ["video", "image", "audio"],
      };
      const id = save ? await save(request) : crypto.randomUUID();
      const base = makeVideoBrief(
        {
          tenant_id: tenantId,
          id,
          status: "ready",
          objective,
          message,
          audience,
          offer: null,
          call_to_action: callToAction,
        },
        tenantId,
        "advert",
        "English (UK)",
        "",
      );
      const b = {
        ...base,
        brand: label,
        style: "Kinetic typography",
        formats: [layout],
        direction,
        production: {
          voice,
          layout,
          duration,
          pace,
          script,
          recordingRights: voice === "recording" && rights,
        },
      };
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(b, null, 2)], { type: "application/json" }),
      );
      a.download = "Voxentri-" + id.slice(0, 8) + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 15000);
      say(
        (save ? "Creative brief saved. " : "") +
          "Brief exported. Render the JSON locally and review the finished video before use.",
      );
    } catch {
      say(
        "Cannot export. Check the creative service, role and browser download settings.",
      );
    } finally {
      lock(false);
    }
  }
  return (
    <section className="my-5 min-w-0 space-y-4 rounded-xl border bg-card p-5 text-sm">
      <div>
        <p className="text-sm font-medium text-primary">
          VOXENTRI · PRODUCTION
        </p>
        <h2 className="text-xl font-semibold">Create a narrated video</h2>
        <p className="text-muted-foreground">
          Three animated text scenes with English narration. Your script stays
          editable until export. No automatic publishing.
        </p>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void generate();
        }}
      >
        <fieldset disabled={busy} className="grid min-w-0 gap-4 md:grid-cols-2">
          {save ? (
            <label>
              Approved brand
              <select
                required
                className={field}
                value={kitId}
                onChange={(e) => {
                  select(e.target.value);
                  allow(false);
                }}
              >
                <option value="">Select brand</option>
                {options.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              Brand
              <input
                required
                placeholder="MotoResQ"
                className={field}
                value={name}
                onChange={(e) => brand(e.target.value)}
                maxLength={24}
              />
            </label>
          )}
          <label>
            Audience
            <input
              required
              placeholder="UK drivers"
              className={field}
              value={audience}
              maxLength={300}
              onChange={(e) => target(e.target.value)}
            />
          </label>
          <label className="md:col-span-2">
            Content and visual direction · reviewer notes
            <textarea
              className={field}
              rows={2}
              maxLength={500}
              placeholder="Explain one useful tip. Keep it friendly and direct. Note any mandatory wording."
              value={direction}
              onChange={(e) => describe(e.target.value)}
            />
            <small>
              These notes travel with the brief. The renderer uses the text,
              format and voice settings below.
            </small>
          </label>
          {["Opening question", "Key message", "Call to action"].map(
            (heading, i) => (
              <div
                key={i}
                className="grid min-w-0 gap-3 rounded-lg border p-3 md:col-span-2 md:grid-cols-2"
              >
                <label>
                  0{i + 1} · {heading}
                  <textarea
                    required
                    rows={3}
                    maxLength={[80, 170, 90][i]}
                    className={field}
                    value={copy[i]}
                    onChange={(e) =>
                      change(copy.map((v, j) => (i === j ? e.target.value : v)))
                    }
                    placeholder={
                      [
                        "What belongs in your service log?",
                        "Keep the date, mileage and work done together.",
                        "Start with your last receipt.",
                      ][i]
                    }
                  />
                </label>
                <label>
                  Voice line {i + 1}
                  <textarea
                    className={field}
                    maxLength={230}
                    rows={3}
                    value={spoken[i]}
                    onChange={(e) =>
                      narrate(
                        spoken.map((v, j) => (i === j ? e.target.value : v)),
                      )
                    }
                    placeholder={copy[i] || "Defaults to the on-screen words"}
                  />
                </label>
              </div>
            ),
          )}
          <label>
            Video format
            <select
              className={field}
              value={layout}
              onChange={(e) => frame(e.target.value)}
            >
              <option value="portrait">Vertical · 9:16</option>
              <option value="landscape">Landscape · 16:9</option>
              <option value="square">Square · 1:1</option>
            </select>
          </label>
          <label>
            Voice
            <select
              className={field}
              value={voice}
              onChange={(e) => {
                speak(e.target.value);
                speed(1);
                allow(false);
              }}
            >
              <option value="awb">English · AWB</option>
              <option value="slt">English · SLT</option>
              <option value="rms">English · RMS</option>
              <option value="recording">
                My three authorised WAV recordings
              </option>
            </select>
          </label>
          <label>
            Length
            <select
              className={field}
              value={duration}
              onChange={(e) => length(+e.target.value)}
            >
              <option value={0}>Fit to narration · up to 60s</option>
              {[15, 30, 45].map((t) => (
                <option key={t} value={t}>
                  {t} seconds
                </option>
              ))}
            </select>
          </label>
          <label>
            Speech pace
            <select
              className={field}
              value={pace}
              disabled={voice === "recording"}
              onChange={(e) => speed(+e.target.value)}
            >
              <option value="0.9">Measured</option>
              <option value="1">Normal</option>
              <option value="1.1">Brisk</option>
            </select>
          </label>
          <p className="md:col-span-2">
            {voice === "recording"
              ? "Place voice-1.wav, voice-2.wav and voice-3.wav beside the exported JSON. Match each voice line to its recording."
              : "Estimated narration length " +
                estimate +
                "s. " +
                (duration && estimate > duration
                  ? "Shorten the script or choose Fit to narration."
                  : "Timing is checked during rendering.")}
          </p>
          <label className="md:col-span-2">
            <input
              required
              type="checkbox"
              checked={rights}
              onChange={(e) => allow(e.target.checked)}
            />{" "}
            I have permission to use this material and any supplied voice
            recordings.
          </label>
          <button
            className="min-h-11 rounded-lg bg-primary px-5 py-3 text-primary-foreground"
            disabled={busy}
          >
            {busy
              ? "Preparing…"
              : save
                ? "Save and export video brief"
                : "Export video brief"}
          </button>
          <p role="status">{notice}</p>
        </fieldset>
      </form>
    </section>
  );
}
