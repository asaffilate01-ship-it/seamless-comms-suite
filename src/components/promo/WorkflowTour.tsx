import { SaveProduct } from "./Shortlist";
import { useRef, useState } from "react";
import {
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  ChartNoAxesCombined,
  Clapperboard,
  MessagesSquare,
  GraduationCap,
  BriefcaseBusiness,
  Landmark,
  Layers3,
  BrainCircuit,
} from "lucide-react";
import workflows from "../../../native/workspace/workflows.json";
import type { PromoLang } from "@/lib/promo-content";

const icons = [
  ChartNoAxesCombined,
  Clapperboard,
  MessagesSquare,
  GraduationCap,
  BriefcaseBusiness,
  Landmark,
  Layers3,
  BrainCircuit,
];
export const workflowCopy = {
  en: ["Workflow preview", "Open in workspace", "Sign in for your own records"],
  de: ["Abläufe", "Im Arbeitsbereich öffnen", "Für eigene Daten anmelden"],
  fr: [
    "Aperçu des parcours",
    "Ouvrir dans mon espace",
    "Connexion requise pour vos données",
  ],
  ar: [
    "معاينة سير العمل",
    "افتح في مساحة العمل",
    "سجّل الدخول للوصول إلى بياناتك",
  ],
  tr: [
    "İş akışı önizlemesi",
    "Çalışma alanında aç",
    "Kayıtlarınız için oturum açın",
  ],
};
export function WorkflowTour({ lang }: { lang: PromoLang }) {
  const [active, select] = useState(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const direction = lang === "ar" ? -1 : 1;
  const current = workflows[active];
  const [label, open, hint] = workflowCopy[lang];
  const Icon = icons[active];
  const [previous, next] = {
    en: ["Previous workflow", "Next workflow"],
    de: ["Voriger Ablauf", "Nächster Ablauf"],
    fr: ["Parcours précédent", "Parcours suivant"],
    tr: ["Önceki iş akışı", "Sonraki iş akışı"],
    ar: ["المسار السابق", "المسار التالي"],
  }[lang];
  const move = (by: number) =>
    select((i) => (i + by + workflows.length) % workflows.length);
  return (
    <section aria-label={label} className="oq-tour">
      <div
        id="workflows"
        tabIndex={-1}
        className="oq-sheet"
        onTouchStart={(e) => {
          const first = e.touches[0];
          touch.current =
            e.touches.length === 1 && first
              ? { x: first.clientX, y: first.clientY }
              : null;
        }}
        onTouchCancel={() => {
          touch.current = null;
        }}
        onTouchEnd={(e) => {
          const start = touch.current;
          touch.current = null;
          const end = e.changedTouches[0];
          if (!start || !end || e.touches.length) return;
          const dx = start.x - end.clientX;
          if (
            Math.abs(dx) > 60 &&
            Math.abs(dx) > 2 * Math.abs(start.y - end.clientY)
          )
            move(direction * Math.sign(dx));
        }}
      >
        <div className="oq-tools">
          <h2>{label}</h2>
          <span dir="ltr">
            {String(active + 1).padStart(2, "0")} /{" "}
            {workflows.length.toString().padStart(2, "0")}
          </span>
          <button type="button" aria-label={previous} onClick={() => move(-1)}>
            <ArrowLeft size={18} />
          </button>
          <button type="button" aria-label={next} onClick={() => move(1)}>
            <ArrowRight size={18} />
          </button>
        </div>
        <div className="oq-track" aria-hidden>
          {workflows.map((w, i) => (
            <span key={w.path} data-current={i === active} />
          ))}
        </div>
        <div aria-live="polite" aria-atomic="true">
          <div key={current.path} className="oq-flow">
            <h3>
              <Icon aria-hidden size={24} />
              OmniQora {current.labels[lang]}
            </h3>
            <p>{current.description[lang]}</p>
            <ol>
              {current.steps[lang].map((step, i) => (
                <li key={step}>
                  <span>0{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
          </div>
        </div>
        <a href={current.path}>
          {open}
          <ArrowUpRight size={18} aria-hidden />
        </a>
        <p>{hint}</p>
        <SaveProduct path={current.path} lang={lang} />
      </div>
      <div role="group" aria-label={label} className="oq-switch">
        {workflows.map((w, i) => {
          const Mark = icons[i];
          return (
            <button
              type="button"
              key={w.path}
              aria-pressed={active === i}
              onKeyDown={(event) => {
                if (event.altKey || event.metaKey || event.ctrlKey) return;
                const key = event.key;
                if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(key))
                  return;
                event.preventDefault();
                const index =
                  key === "Home"
                    ? 0
                    : key === "End"
                      ? workflows.length - 1
                      : (i +
                          workflows.length +
                          (key === "ArrowRight" ? 1 : -1) * direction) %
                        workflows.length;
                select(index);
                event.currentTarget.parentElement
                  ?.querySelectorAll("button")
                  [index]?.focus();
              }}
              onClick={() => select(i)}
            >
              <Mark size={19} aria-hidden />
              {w.labels[lang]}
            </button>
          );
        })}
      </div>
    </section>
  );
}
