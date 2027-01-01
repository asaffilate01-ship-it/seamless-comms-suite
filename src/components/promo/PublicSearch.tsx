import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Search, X } from "lucide-react";
import products from "../../../native/workspace/workflows.json";
import { usePromo } from "@/lib/promo-lang";
import { pricingContent } from "@/lib/pricing-content";
import type { PromoLang } from "@/lib/promo-content";

export const publicLabels = {
  en: [
    "Search OmniQora",
    "Products",
    "Industry guides",
    "Trust & privacy",
    "Try the demo",
    "Sign in",
    "No results. Try a service or task.",
    "Close",
    "Contact us",
  ],
  de: [
    "OmniQora durchsuchen",
    "Produkte",
    "Branchen",
    "Datenschutz",
    "Demo starten",
    "Anmelden",
    "Keine Treffer. Andere Aufgabe suchen.",
    "Schließen",
    "Kontakt",
  ],
  fr: [
    "Rechercher dans OmniQora",
    "Produits",
    "Secteurs",
    "Confidentialité",
    "Essayer la démo",
    "Connexion",
    "Aucun résultat. Essayez un autre service.",
    "Fermer",
    "Nous contacter",
  ],
  ar: [
    "ابحث في OmniQora",
    "المنتجات",
    "القطاعات",
    "الثقة والخصوصية",
    "جرّب العرض",
    "تسجيل الدخول",
    "لا نتائج. جرّب خدمة أخرى.",
    "إغلاق",
    "تواصل معنا",
  ],
  tr: [
    "OmniQora’da ara",
    "Ürünler",
    "Sektörler",
    "Gizlilik",
    "Demoyu dene",
    "Giriş yap",
    "Sonuç yok. Başka bir hizmet deneyin.",
    "Kapat",
    "İletişim",
  ],
};
const synonyms: Record<string, string> = {
  Insight:
    "M&A audit acquisition due diligence Prüfung Übernahme denetim تدقيق",
  Connect:
    "calls voice chat reception inbox callbacks Telefon appels messages مكالمات",
  Learning: "courses LMS education Kurse formation cours eğitim تعليم",
  Growth: "sales leads prospects CRM Vertrieb vente satış مبيعات",
  Buzz: "marketing social media campaigns Kampagnen campagnes تسويق",
  Accounts: "finance payments bank Buchhaltung comptabilité ödeme حسابات",
  Intelligence: "AI KI agents IA automatisation yapay zeka ذكاء",
  One: "tasks operations Aufgaben tâches مهام",
};
export function searchTerms(value: string, lang: PromoLang) {
  return value
    .toLocaleLowerCase(lang)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}
export function productText(p: (typeof products)[number], lang: PromoLang) {
  return [
    "OmniQora",
    p.labels[lang],
    p.description[lang],
    ...p.steps[lang],
    synonyms[p.labels.en],
  ].join(" ");
}
export function PublicSearch() {
  const { lang, c, dir } = usePromo();
  const [
    label,
    catalog,
    industry,
    privacy,
    demo,
    signIn,
    empty,
    close,
    contact,
  ] = publicLabels[lang];
  const [query, setQuery] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const open = () => {
    setQuery("");
    dialog.current?.showModal();
    field.current?.focus();
  };
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !e.repeat &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const price = pricingContent[lang];
  const pages = [
    [demo, "/#screens", c.nav.screens + " demo"],
    [catalog, "/features", ""],
    [industry, "/workflow-packs", c.packs.items.map((p) => p.name).join(" ")],
    [
      price.nav,
      "/pricing",
      Object.values(price.plans)
        .map((p) => p.name)
        .join(" "),
    ],
    [
      price.addonsTitle,
      "/pricing#modules",
      Object.values(price.addons)
        .map((a) => a.name)
        .join(" "),
    ],
    [privacy, "/compliance", "GDPR DSGVO"],
    [c.nav.faq, "/#faq", "FAQ"],
    [contact, "/#access", ""],
    [signIn, "/auth", "login"],
    ...products.map((p) => [
      "OmniQora " + p.labels[lang],
      "/features#product-" + p.labels.en.toLowerCase(),
      productText(p, lang),
    ]),
  ];
  const terms = searchTerms(query, lang).split(/\s+/);
  const results = pages.filter(([name, , tags]) =>
    terms.every((term) => searchTerms(name + " " + tags, lang).includes(term)),
  );
  return (
    <>
      <button
        className="oq-lookup"
        type="button"
        title={label + " (Ctrl/⌘ K)"}
        aria-label={label}
        aria-haspopup="dialog"
        onClick={open}
      >
        <Search size={19} aria-hidden />
      </button>
      <dialog
        ref={dialog}
        aria-label={label}
        dir={dir}
        className="oq-finder"
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          const links = Array.from(e.currentTarget.querySelectorAll("a"));
          if (e.key === "Enter" && e.target === field.current) {
            e.preventDefault();
            links[0]?.click();
          }
          if ((e.key === "ArrowDown" || e.key === "ArrowUp") && links.length) {
            e.preventDefault();
            const index = links.indexOf(
              document.activeElement as HTMLAnchorElement,
            );
            if (index === 0 && e.key === "ArrowUp") field.current?.focus();
            else
              links[
                index < 0
                  ? e.key === "ArrowUp"
                    ? links.length - 1
                    : 0
                  : (index + (e.key === "ArrowDown" ? 1 : -1)) % links.length
              ]?.focus();
          }
        }}
      >
        <div>
          <Search size={20} aria-hidden />
          <input
            ref={field}
            type="search"
            placeholder={label}
            aria-label={label}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            aria-label={close}
            onClick={() => dialog.current?.close()}
          >
            <X size={19} />
          </button>
        </div>
        <section key={query}>
          {!results.length && <p role="status">{empty}</p>}
          {results.map(([name, href]) => (
            <a key={href} href={href} onClick={() => dialog.current?.close()}>
              {name}
              <ArrowUpRight size={17} aria-hidden />
            </a>
          ))}
        </section>
      </dialog>
    </>
  );
}
