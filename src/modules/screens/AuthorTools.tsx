import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { createCreativeBrief } from "@/modules/creative/functions";

type Text = { title: string; body: string };
type Engines = {
  Translator?: {
    availability: (opts: object) => Promise<string>;
    create: (opts: object) => Promise<{
      translate: (s: string) => Promise<string>;
      destroy: () => void;
    }>;
  };
  Summarizer?: {
    availability: (opts: object) => Promise<string>;
    create: (opts: object) => Promise<{
      summarize: (s: string) => Promise<string>;
      destroy: () => void;
    }>;
  };
};
export function AuthorTools({
  tenantId,
  title,
  body,
  apply,
}: { tenantId: string; apply: (text: Text) => void } & Text) {
  const brief = useServerFn(createCreativeBrief);
  const [language, setLanguage] = useState("ur"),
    [result, setResult] = useState<Text | null>(null),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  async function assist(
    mode: "translate" | "headline" | "brief",
    audience: string,
  ) {
    if (busy) return;
    setBusy(true);
    setResult(null);
    setStatus("Preparing…");
    try {
      if (mode === "brief") {
        if (!audience || audience.length < 2 || !title.trim() || !body.trim()) {
          setStatus("Choose an audience and enter both text fields first.");
          return;
        }
        await brief({
          data: {
            tenantId,
            objective:
              "Adapt for landscape and portrait screens. Preserve approved facts, prices and dates.",
            audience,
            channels: ["web"],
            assetTypes: ["image", "copy"],
            message: title + "\n" + body,
          },
        });
        setStatus(
          "Brief saved. Review production in Creative Studio. Nothing has been published.",
        );
        return;
      }
      const { Translator, Summarizer } = window as Engines;
      const unavailable =
        "This device or language is unavailable. You can still edit the notice manually.";
      if (mode === "translate") {
        const opts = { sourceLanguage: "en", targetLanguage: language };
        if (
          !Translator ||
          (await Translator.availability(opts)) === "unavailable"
        ) {
          setStatus(unavailable);
          return;
        }
        const translator = await Translator.create(opts);
        try {
          setResult({
            title: await translator.translate(title),
            body: await translator.translate(body),
          });
        } finally {
          translator.destroy();
        }
      } else {
        const opts = {
          type: "headline",
          length: "short",
          format: "plain-text",
        };
        if (
          !Summarizer ||
          (await Summarizer.availability(opts)) === "unavailable"
        ) {
          setStatus(unavailable);
          return;
        }
        const model = await Summarizer.create(opts);
        try {
          setResult({ title: (await model.summarize(body)).trim(), body });
        } finally {
          model.destroy();
        }
      }
      setStatus(
        "Check the wording, numbers and dates before using this draft.",
      );
    } catch {
      setStatus(
        mode === "brief"
          ? "Brief unavailable. Check your Creative Studio entitlement and access."
          : "The browser could not prepare a suggestion. Your original text is unchanged.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>AI & creative production</summary>
      <p>
        Browser AI may download a model. Start with English text. Suggestions
        always need review.
      </p>
      <label>
        Translate into
        <select
          value={language}
          onChange={(e) => {
            setLanguage(e.target.value);
            setResult(null);
          }}
        >
          {Object.entries({
            ur: "Urdu",
            ar: "Arabic",
            de: "German",
            fr: "French",
            es: "Spanish",
            pl: "Polish",
            hi: "Hindi",
            pa: "Punjabi",
          }).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <div className="oq-row">
        <button
          type="button"
          disabled={busy || !body.trim()}
          onClick={() => assist("headline", "")}
        >
          Suggest headline
        </button>
        <button
          type="button"
          disabled={busy || !body.trim() || !title.trim()}
          onClick={() => assist("translate", "")}
        >
          Translate draft
        </button>
      </div>
      {result && (
        <div className="oq-note">
          <b dir="auto">{result.title}</b>
          <p dir="auto">{result.body}</p>
          {result.title.length > 70 || result.body.length > 220 ? (
            <p>
              Suggestion exceeds the display limit. Shorten the source before
              retrying.
            </p>
          ) : (
            <button
              type="button"
              onClick={() => {
                apply(result);
                setResult(null);
                setStatus("Suggestion applied. Review before submitting.");
              }}
            >
              Use suggestion
            </button>
          )}
        </div>
      )}
      <p>
        Save a separate production request to your organisation’s Voxentri
        workspace.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={(e) =>
          assist(
            "brief",
            String(new FormData(e.currentTarget.form!).get("audience") || ""),
          )
        }
      >
        Save Creative Studio brief
      </button>
      <p role="status">{status}</p>
    </details>
  );
}
