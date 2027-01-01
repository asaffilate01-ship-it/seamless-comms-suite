import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { ArrowRight, Plus, Check, X } from "lucide-react";
import products from "../../../native/workspace/workflows.json";
import type { PromoLang } from "@/lib/promo-content";

const strings = {
  en: [
    "Shortlist",
    "Add to shortlist",
    "Shortlisted",
    "Compare",
    "Compare products",
    "Remove",
    "Choose a plan",
    "Review quote request",
    "Add suggested products",
    "Save brief",
    "Your selected products will appear in the enquiry. Prices and access are confirmed separately.",
  ],
  de: [
    "Merkliste",
    "Vormerken",
    "Vorgemerkt",
    "Vergleichen",
    "Produkte vergleichen",
    "Entfernen",
    "Tarif wählen",
    "Anfrage prüfen",
    "Vorschläge übernehmen",
    "Übersicht speichern",
    "Ihre Produktauswahl erscheint in der Anfrage. Preise und Zugang werden separat bestätigt.",
  ],
  fr: [
    "Sélection",
    "Ajouter à la sélection",
    "Sélectionné",
    "Comparer",
    "Comparer les produits",
    "Retirer",
    "Choisir un forfait",
    "Vérifier la demande",
    "Ajouter les suggestions",
    "Enregistrer le résumé",
    "La demande reprend vos produits. Les tarifs et les accès seront confirmés séparément.",
  ],
  tr: [
    "Listem",
    "Listeye ekle",
    "Listede",
    "Karşılaştır",
    "Ürünleri karşılaştır",
    "Kaldır",
    "Plan seç",
    "Talebi incele",
    "Önerilenleri ekle",
    "Özeti kaydet",
    "Seçtiğiniz ürünler talebe eklenir. Ücretler ve erişim ayrıca doğrulanır.",
  ],
  ar: [
    "قائمتي",
    "أضف إلى قائمتي",
    "في قائمتي",
    "قارن",
    "مقارنة المنتجات",
    "إزالة",
    "اختر خطة",
    "راجع الطلب",
    "أضف المنتجات المقترحة",
    "حفظ الملخص",
    "تظهر المنتجات المختارة في الطلب. يتم تأكيد الأسعار والوصول بشكل منفصل.",
  ],
};
const key = "omniqora.shortlist.v1";
const Context = createContext<{
  paths: string[];
  toggle: (path: string) => void;
  add: (paths: string[]) => void;
} | null>(null);
export function ShortlistProvider({ children }: { children: ReactNode }) {
  const [paths, set] = useState<string[]>([]);
  const [ready, init] = useState(false);
  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
      if (Array.isArray(stored))
        set(products.filter((p) => stored.includes(p.path)).map((p) => p.path));
    } catch {
      /* Storage is optional. */
    }
    init(true);
  }, []);
  useEffect(() => {
    if (ready)
      try {
        sessionStorage.setItem(key, JSON.stringify(paths));
      } catch {
        /* In memory only. */
      }
  }, [paths, ready]);
  const toggle = (path: string) =>
    set((list) =>
      list.includes(path) ? list.filter((p) => p !== path) : [...list, path],
    );
  const add = (items: string[]) =>
    set((list) => [...new Set([...list, ...items])]);
  return (
    <Context.Provider value={{ paths, toggle, add }}>
      {children}
    </Context.Provider>
  );
}
export function useShortlist(lang: PromoLang) {
  const state = useContext(Context);
  const items = products.filter((p) => state?.paths.includes(p.path));
  const [
    label,
    save,
    saved,
    compare,
    title,
    remove,
    plan,
    review,
    suggestions,
    download,
    note,
  ] = strings[lang];
  return {
    state,
    items,
    label,
    save,
    saved,
    compare,
    title,
    remove,
    plan,
    review,
    suggestions,
    download,
    note,
  };
}
export function SaveProduct({ path, lang }: { path: string; lang: PromoLang }) {
  const { state, items, save, saved, compare } = useShortlist(lang);
  if (!state) return null;
  const active = state.paths.includes(path);
  return (
    <div className="oq-save">
      <button
        type="button"
        aria-pressed={active}
        onClick={() => state.toggle(path)}
      >
        {active ? (
          <Check size={17} aria-hidden />
        ) : (
          <Plus size={17} aria-hidden />
        )}
        {active ? saved : save}
      </button>
      {items.length > 0 && (
        <a href="#compare">
          {compare} ({items.length}) <ArrowRight size={15} aria-hidden />
        </a>
      )}
    </div>
  );
}
export function Comparison({
  lang,
  pricingPath = "",
}: {
  lang: PromoLang;
  pricingPath?: string;
}) {
  const { state, items, label, title, remove, plan, review, note } =
    useShortlist(lang);
  if (!items.length) return null;
  return (
    <section id="compare" tabIndex={-1} className="oq-compare">
      <div>
        <p className="oq-kicker">
          {label} · {items.length}
        </p>
        <h2>{title}</h2>
        <div className="oq-matrix">
          {items.map((item, index) => (
            <article key={item.path}>
              <div>
                <h3>{item.labels[lang]}</h3>
                <p>{item.description[lang]}</p>
              </div>
              <ol>
                {item.steps[lang].map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <button
                type="button"
                aria-label={remove + " " + item.labels[lang]}
                onClick={() => {
                  state?.toggle(item.path);
                  requestAnimationFrame(() => {
                    const remaining =
                      document.querySelectorAll<HTMLButtonElement>(
                        ".oq-matrix button",
                      );
                    const next =
                      remaining[Math.min(index, remaining.length - 1)];
                    if (next) next.focus({ preventScroll: true });
                    else document.getElementById("workflows")?.focus();
                  });
                }}
              >
                <X size={18} aria-hidden />
                {remove}
              </button>
            </article>
          ))}
        </div>
        <p>{note}</p>
        <footer>
          <a href={pricingPath + "#pricing"}>
            {plan}
            <ArrowRight size={17} aria-hidden />
          </a>
          <a href={pricingPath + "#quote-summary"}>{review}</a>
        </footer>
      </div>
    </section>
  );
}
