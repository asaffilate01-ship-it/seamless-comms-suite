import { useEffect, useState } from "react";

type Take = {
  brand: string;
  voice: string;
  locale: string;
  lines: string[];
  purpose: string;
  studio: string;
  phone: string;
};
const languages: Record<string, [string, string]> = {
  "en-GB": [
    "English · UK",
    "Hello, thanks for calling #. I'm your virtual receptionist. How can I help today?",
  ],
  "ur-PK": [
    "اردو · Pakistan",
    "السلام علیکم، # میں خوش آمدید۔ میں آپ کا ورچوئل اسسٹنٹ ہوں۔ بتائیے، میں آپ کی کیا مدد کروں؟",
  ],
  "en-PK": [
    "English · Pakistan",
    "Welcome to #. I'm your virtual receptionist. How can I help you today?",
  ],
  "en-US": [
    "English · US",
    "Hi, thanks for calling #. I'm your virtual receptionist. How can I help?",
  ],
  "ar-SA": [
    "العربية · السعودية",
    "مرحباً بكم في #. أنا مساعد الاستقبال الافتراضي. كيف يمكنني مساعدتكم؟",
  ],
  "de-DE": [
    "Deutsch",
    "Willkommen bei #. Hier ist der virtuelle Empfang. Wie kann ich Ihnen helfen?",
  ],
  "fr-FR": [
    "Français",
    "Bienvenue chez #. Vous êtes à l’accueil virtuel. Comment puis-je vous aider ?",
  ],
  "es-ES": [
    "Español",
    "Gracias por llamar a #. Soy su asistente virtual. ¿En qué puedo ayudarle?",
  ],
  "hi-IN": [
    "हिन्दी",
    "# में आपका स्वागत है। मैं आपका वर्चुअल सहायक हूँ। बताइए, मैं आपकी क्या मदद करूँ?",
  ],
};
const profiles: Record<string, string[]> = {
  "en-GB": ["swansea-f", "highlands-m", "bf_emma", "bm_george"],
  "en-US": ["af_heart", "am_michael"],
  "en-PK": ["karachi-f"],
  "ur-PK": ["islamabad-f", "lahore-m"],
};
const names: Record<string, string> = {
  "swansea-f": "Swansea",
  "highlands-m": "Scottish Highlands",
  "karachi-f": "Karachi",
  "islamabad-f": "Islamabad",
  "lahore-m": "Lahore",
  bf_emma: "UK · Emma",
  bm_george: "UK · George",
  af_heart: "US · Heart",
  am_michael: "US · Michael",
};
const field =
  "mt-1 mb-3 block w-full min-w-0 rounded-lg border bg-background p-3";
export function VoiceDesk({
  brand,
  takes = [],
}: {
  brand: string;
  takes?: Take[];
}) {
  const relevant = takes.filter((t) => t.brand === brand);
  const [locale, select] = useState(relevant[0]?.locale ?? "en-GB");
  const [voice, choose] = useState(relevant[0]?.voice ?? "swansea-f");
  const [custom, edit] = useState<string | null>(null);
  const [phone, toggle] = useState(false);
  const [purpose, setPurpose] = useState("reception");
  const [devices, setDevices] = useState<SpeechSynthesisVoice[]>([]);
  const [device, pick] = useState("");
  const [notice, notify] = useState("");
  const [notes, note] = useState("");
  useEffect(() => {
    const s = window.speechSynthesis;
    if (!s) return;
    const update = () =>
      setDevices(
        s
          .getVoices()
          .filter(
            (v) =>
              v.localService &&
              v.lang.toLowerCase().replace("_", "-") === locale.toLowerCase(),
          ),
      );
    update();
    s.addEventListener("voiceschanged", update);
    return () => {
      s.removeEventListener("voiceschanged", update);
      if (device) s.cancel();
    };
  }, [locale, device]);
  const take = relevant.find(
    (t) => t.locale === locale && t.voice === voice && t.purpose === purpose,
  );
  const script =
    custom ??
    take?.lines.join("\n") ??
    (purpose === "video" ? "" : languages[locale][1].replace("#", brand));
  const match = take && script === take.lines.join("\n");
  const list = profiles[locale] ?? ["request-f", "request-m"];
  const ready =
    script.split("\n").length === (purpose === "video" ? 3 : 1) &&
    script.split("\n").every((x) => x.trim().length > 0 && x.length <= 230);
  function reset() {
    edit(null);
    notify("");
    note("");
  }
  function save() {
    const job = {
      status: "review",
      brand,
      locale,
      voice,
      purpose,
      lines: script.split("\n"),
      notes,
      requiresRecording: !match && !voice.includes("_"),
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(job, null, 2)], { type: "application/json" }),
    );
    a.download = "voice-" + locale + "-" + voice + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    notify("Review request exported. No settings changed.");
  }
  return (
    <section className="min-w-0 rounded-xl border p-4">
      <h3 className="mb-2 font-semibold">Voice rehearsal · {brand}</h3>
      <p className="mb-3 text-sm">
        Private draft only. Check pronunciation and tone with a fluent reviewer.
      </p>
      <label>
        Use
        <select
          className={field}
          value={purpose}
          onChange={(e) => {
            setPurpose(e.target.value);
            reset();
          }}
        >
          <option value="reception">Receptionist</option>
          <option value="video">Video narration</option>
        </select>
      </label>
      <label>
        Language
        <select
          className={field}
          value={locale}
          onChange={(e) => {
            select(e.target.value);
            choose(profiles[e.target.value]?.[0] ?? "request-f");
            pick("");
            reset();
          }}
        >
          {Object.entries(languages).map(([key, [label]]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Voice
        <select
          className={field}
          value={voice}
          onChange={(e) => {
            choose(e.target.value);
            reset();
          }}
        >
          {list.map((v) => (
            <option key={v} value={v}>
              {names[v] ?? "Request recording"} ·{" "}
              {v.endsWith("-f") || v[1] === "f" ? "Female" : "Male"}
              {v.includes("_") ? " · Local model" : ""}
            </option>
          ))}
        </select>
      </label>
      <label>
        {purpose === "video"
          ? "Narration · one line per scene, three scenes"
          : "Greeting"}
        <textarea
          className={field}
          rows={4}
          dir="auto"
          lang={locale}
          value={script}
          onChange={(e) => {
            edit(e.target.value);
            notify("");
          }}
        />
      </label>
      {custom !== null && (
        <button
          type="button"
          className="mb-3 underline"
          onClick={() => edit(null)}
        >
          Restore script
        </button>
      )}
      {match ? (
        <>
          <label className="block">
            <input
              type="checkbox"
              checked={phone}
              onChange={(e) => toggle(e.target.checked)}
            />{" "}
            Simulate phone audio
          </label>
          <audio
            className="my-3 w-full"
            controls
            key={take.voice + purpose + phone}
            src={phone ? take.phone : take.studio}
          />
        </>
      ) : (
        <p>
          {voice.includes("_")
            ? "Requires an installed local model."
            : "A matching private recording is required for this script."}
        </p>
      )}
      {devices.length > 0 && (
        <>
          <label>
            Separate device preview
            <select
              className={field}
              value={device}
              onChange={(e) => pick(e.target.value)}
            >
              <option value="">Choose installed voice</option>
              {devices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={!device || !ready}
            onClick={() => {
              const item = devices.find(
                (v) => v.voiceURI === device && v.localService,
              );
              if (!item) return;
              const u = new SpeechSynthesisUtterance(script);
              u.voice = item;
              u.lang = locale;
              u.onerror = () => notify("Device playback unavailable.");
              speechSynthesis.cancel();
              speechSynthesis.speak(u);
            }}
          >
            Play device voice
          </button>
        </>
      )}
      <label className="mt-3 block">
        Reviewer notes
        <input
          className={field}
          value={notes}
          maxLength={300}
          placeholder="Pronunciation, pace or changes"
          onChange={(e) => note(e.target.value)}
        />
      </label>
      <button
        type="button"
        className="rounded-lg bg-primary p-3 text-primary-foreground disabled:opacity-50"
        disabled={!ready}
        onClick={save}
      >
        Export review request
      </button>
      <p role="status">{notice}</p>
    </section>
  );
}
