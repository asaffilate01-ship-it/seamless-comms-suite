import { useEffect, useState } from "react";
import { Check, Sparkles, ArrowRight } from "lucide-react";
import {
  addonOrder,
  addonPrices,
  currencies,
  formatPrice,
  plans,
  type CurrencyCode,
} from "@/lib/pricing-data";
import { pricingContent, type PricingCopy } from "@/lib/pricing-content";
import type { PromoLang } from "@/lib/promo-content";
import { detectCurrency } from "@/lib/detect-locale";

const CURRENCY_KEY = "omniqora.currency";

function defaultCurrency(lang: PromoLang): CurrencyCode {
  if (lang === "en") return "GBP";
  if (lang === "tr") return "USD";
  if (lang === "ar") return "AED";
  return "EUR";
}

export function PricingSection({
  lang,
  onCta,
}: {
  lang: PromoLang;
  onCta?: () => void;
}) {
  const copy: PricingCopy = pricingContent[lang] ?? pricingContent.de;
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency(lang));

  /** Geofence: pick the visitor's currency after hydration (GBP in the UK,
   *  EUR in Europe, USD in the USA and rest of world), unless they chose one. */
  useEffect(() => {
    try {
      const saved = localStorage.getItem(CURRENCY_KEY) as CurrencyCode | null;
      if (saved && currencies.some((c) => c.code === saved)) {
        setCurrency(saved);
        return;
      }
    } catch {
      /* ignore */
    }
    setCurrency(detectCurrency());
  }, []);

  const [users,setUsers] = useState("2");
  const [channels,setChannels] = useState("2");
  const [finder, invalid, view] = {
    en: ["First plan that fits your team and channels", "Enter whole numbers of 1 or more.", "See plan"],
    de: ["Kleinster Tarif für Ihr Team und Ihre Kanäle", "Ganze Zahlen ab 1 eingeben.", "Tarif ansehen"],
    fr: ["Première offre adaptée à votre équipe et à vos canaux", "Saisissez des entiers positifs.", "Voir l’offre"],
    tr: ["Ekibiniz ve kanallarınız için en küçük plan", "1 veya daha büyük tam sayılar girin.", "Planı gör"],
    ar: ["أول خطة تناسب فريقك وقنواتك", "أدخل أعدادًا صحيحة تبدأ من 1.", "عرض الخطة"],
  }[lang];
  const match = [users,channels].every(value => /^\d+$/.test(value) && Number(value)>0 && Number.isSafeInteger(Number(value)))
    ? plans.find(plan => (plan.users === null || plan.users >= Number(users)) && (plan.channels === null || plan.channels >= Number(channels)))
    : undefined;

  const chooseCurrency = (code: CurrencyCode) => {
    setCurrency(code);
    try {
      localStorage.setItem(CURRENCY_KEY, code);
    } catch {
      /* ignore */
    }
  };

  return (
    <section id="pricing" className="scroll-mt-28 py-20">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-3xl font-semibold text-foreground sm:text-4xl">{copy.title}</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{copy.sub}</p>
        </div>

        <div className="mt-8 flex justify-center">
          <div className="flex flex-wrap items-center justify-center gap-1 rounded-full border border-border/70 bg-card/70 p-1 backdrop-blur">
            {currencies.map((cur) => {
              const active = cur.code === currency;
              return (
                <button
                  key={cur.code}
                  type="button"
                  onClick={() => chooseCurrency(cur.code)}
                  aria-pressed={active}
                  className={[
                    "min-h-11 rounded-full px-3 py-1.5 text-xs font-semibold tracking-wide transition-all",
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  ].join(" ")}
                >
                  {cur.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mx-auto mt-8 grid max-w-4xl items-center gap-5 rounded-2xl bg-[#eaf4f1] p-5 text-[#0b2138] md:grid-cols-[1fr_1.35fr] sm:p-7">
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-semibold">{copy.users}
              <input className="mt-2 block min-h-12 w-full rounded-lg border border-[#869b9e] bg-white px-3 text-lg" inputMode="numeric" value={users} onChange={event=>setUsers(event.target.value)}/>
            </label>
            <label className="text-sm font-semibold">{copy.channels}
              <input className="mt-2 block min-h-12 w-full rounded-lg border border-[#869b9e] bg-white px-3 text-lg" inputMode="numeric" value={channels} onChange={event=>setChannels(event.target.value)}/>
            </label>
          </div>
          <div>
            <div role="status" aria-atomic="true" className="text-sm">
              {match ? <>{finder}<strong className="mt-1 block text-xl">{copy.plans[match.key].name} · {formatPrice(match.price[currency],currency,copy.custom)} {match.price[currency]!==null && copy.perMonth}</strong></> : invalid}
            </div>
            {match && <a href={"#plan-"+match.key} className="inline-flex min-h-11 items-center gap-2 font-semibold text-[#163fb4] hover:underline">{view}<ArrowRight size={17}/></a>}
          </div>
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {plans.map((plan) => {
            const p = copy.plans[plan.key];
            const isEnterprise = plan.key === "enterprise";
            return (
              <article
                key={plan.key}
                id={"plan-"+plan.key}
                tabIndex={-1}
                style={{scrollMarginTop:"110px"}}
                className={[
                  "relative flex flex-col rounded-2xl border bg-card p-6 shadow-elegant transition-all duration-300 hover:-translate-y-1 hover:shadow-premium",
                  plan.highlight ? "border-primary/60 ring-1 ring-primary/25" : "border-border/70 hover:border-primary/35",
                ].join(" ")}
              >
                {plan.highlight && (
                  <span className="absolute -top-3 start-6 inline-flex items-center gap-1 rounded-full bg-gradient-primary px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-primary-foreground shadow-glow">
                    <Sparkles className="h-3 w-3" />
                    {copy.most}
                  </span>
                )}
                <h3 className="font-display text-lg font-semibold text-foreground">{p.name}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{p.fit}</p>
                <div className="mt-5 flex flex-wrap items-baseline gap-1.5">
                  <span className="font-display text-2xl font-semibold text-foreground [overflow-wrap:anywhere]">
                    {formatPrice(plan.price[currency], currency, copy.custom)}
                  </span>
                  {!isEnterprise && <span className="text-xs text-muted-foreground">{copy.perMonth}</span>}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-primary-soft px-2.5 py-1 text-[11px] font-semibold text-primary">
                    {plan.users ?? copy.unlimited} {copy.users}
                  </span>
                  <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                    {plan.channels ?? copy.unlimited} {copy.channels}
                  </span>
                </div>
                <ul className="mt-5 space-y-2">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-xs leading-relaxed text-foreground/80">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      {f}
                    </li>
                  ))}
                </ul>
                <a
                  href={isEnterprise
                    ? "mailto:hello@itechlounge.co.uk?subject=Omniqora%20Enterprise%20enquiry"
                    : "/auth"}
                  onClick={onCta ? (event) => { event.preventDefault(); onCta(); } : undefined}
                  className={[
                    "mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl text-xs font-semibold transition",
                    plan.highlight
                      ? "bg-gradient-primary text-primary-foreground shadow-glow hover:opacity-95"
                      : "border border-border text-foreground hover:border-primary/40 hover:text-primary",
                  ].join(" ")}
                >
                  {isEnterprise ? copy.ctaEnterprise : copy.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </article>
            );
          })}
        </div>

        <div className="mt-16">
          <div className="mx-auto max-w-2xl text-center">
            <h3 className="font-display text-2xl font-semibold text-foreground">{copy.addonsTitle}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{copy.addonsSub}</p>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {addonOrder.map((key) => {
              const a = copy.addons[key];
              const price = addonPrices[key][currency];
              return (
                <div
                  key={key}
                  className="flex items-start justify-between gap-4 rounded-2xl border border-border/70 bg-card p-5 shadow-elegant transition-colors hover:border-primary/35"
                >
                  <div>
                    <div className="text-sm font-semibold text-foreground">{a.name}</div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{a.desc}</p>
                  </div>
                  <div className="whitespace-nowrap text-end font-display text-sm font-semibold text-primary">
                    {price === null ? (
                      copy.onRequest
                    ) : (
                      <>
                        <span className="block text-[10px] font-normal uppercase tracking-wider text-muted-foreground">
                          {copy.fromLabel}
                        </span>
                        {formatPrice(price, currency, copy.onRequest)}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-12 rounded-2xl border border-border/70 bg-surface-2 p-6 sm:p-8">
          <h4 className="text-sm font-semibold uppercase tracking-wider text-primary">{copy.rulesTitle}</h4>
          <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {copy.rules.map((r) => (
              <li key={r} className="flex items-start gap-2 text-xs leading-relaxed text-foreground/80">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                {r}
              </li>
            ))}
          </ul>
          <p className="mt-5 text-[11px] leading-relaxed text-muted-foreground">{copy.note}</p>
        </div>
      </div>
    </section>
  );
}
