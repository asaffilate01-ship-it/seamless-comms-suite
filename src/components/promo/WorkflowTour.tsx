import { useState } from "react";
import {
  ArrowUpRight,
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
const copy = {
  en: ["Workflow preview", "Open in workspace", "Sign in for your own records"],
  de: ["Abläufe", "Im Arbeitsbereich öffnen", "Für eigene Daten anmelden"],
  fr: ["Aperçu des parcours", "Ouvrir dans mon espace", "Connexion requise pour vos données"],
  ar: ["معاينة سير العمل", "افتح في مساحة العمل", "سجّل الدخول للوصول إلى بياناتك"],
  tr: ["İş akışı önizlemesi", "Çalışma alanında aç", "Kayıtlarınız için oturum açın"],
};
export function WorkflowTour({ lang }: { lang: PromoLang }) {
  const [active, select] = useState(0);
  const current = workflows[active];
  const [label, open, hint] = copy[lang];
  return (
    <section
      id="workflows"
      tabIndex={-1}
      aria-label={label}
      className="scroll-mt-24 overflow-hidden rounded-3xl bg-[#f6f8ff] text-[#102046] shadow-premium focus-visible:outline-4 focus-visible:outline-primary"
    >
      <div className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-7">
        <h2 className="font-semibold">{label}</h2>
        <span className="font-mono text-xs text-[#475472]">0{active + 1} / 08</span>
      </div>
      <div
        className="grid grid-cols-2 gap-1.5 p-4 sm:grid-cols-4 sm:p-6"
        role="group"
        aria-label={label}
      >
        {workflows.map((w, i) => {
          const Icon = icons[i];
          return (
            <button
              key={w.path}
              type="button"
              aria-pressed={i === active}
              onClick={() => select(i)}
              className="flex min-h-14 flex-col items-start justify-center gap-1.5 rounded-xl border border-[#dae0ef] bg-white px-2.5 py-2 text-start [overflow-wrap:anywhere] text-xs font-semibold text-[#233359] transition-colors hover:border-[#485bee] focus-visible:outline-2 focus-visible:outline-[#4250d1] aria-pressed:border-[#1645dc] aria-pressed:bg-[#1645dc] aria-pressed:text-white"
            >
              <Icon aria-hidden size={19} />
              {w.labels[lang]}
            </button>
          );
        })}
      </div>
      <div className="border-t border-[#dbe2f0] bg-white px-5 py-5 sm:px-7">
        <div aria-live="polite" aria-atomic="true">
          <h3 className="font-display text-2xl font-semibold">OmniQora {current.labels[lang]}</h3>
          <p className="mt-1 text-sm text-[#475472]">{current.description[lang]}</p>
          <ol className="my-3">
            {current.steps[lang].map((step, i) => (
              <li
                className="flex min-h-10 items-center gap-3 border-b border-[#e4e9f4] py-2 text-sm"
                key={step}
              >
                <span className="font-mono text-xs font-semibold text-[#4153a5]">0{i + 1}</span>
                {step}
              </li>
            ))}
          </ol>
        </div>
        <a
          href={current.path}
          className="inline-flex min-h-11 items-center gap-2 font-semibold text-[#283caa] hover:underline"
        >
          {open}
          <ArrowUpRight size={18} aria-hidden />
        </a>
        <p className="text-xs text-[#50607b]">{hint}</p>
      </div>
    </section>
  );
}
