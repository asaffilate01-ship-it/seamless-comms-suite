import { useShortlist } from "./Shortlist";
import { useEffect, useState } from "react";
import { Check, Sparkles, ArrowRight, X } from "lucide-react";
import {
  addonOrder,
  addonPrices,
  currencies,
  formatPrice,
  plans,
  type CurrencyCode,
  type AddonKey,
  type PlanKey,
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
  const shortlist = useShortlist(lang);
  const names = shortlist.items.map((item) => "OmniQora " + item.labels[lang]);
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

  const [users, setUsers] = useState("2");
  const [channels, setChannels] = useState("2");
  const [finder, invalid, view] = {
    en: [
      "First plan that fits your team and channels",
      "Enter whole numbers of 1 or more.",
      "See plan",
    ],
    de: [
      "Kleinster Tarif für Ihr Team und Ihre Kanäle",
      "Ganze Zahlen ab 1 eingeben.",
      "Tarif ansehen",
    ],
    fr: [
      "Première offre adaptée à votre équipe et à vos canaux",
      "Saisissez des entiers positifs.",
      "Voir l’offre",
    ],
    tr: [
      "Ekibiniz ve kanallarınız için en küçük plan",
      "1 veya daha büyük tam sayılar girin.",
      "Planı gör",
    ],
    ar: [
      "أول خطة تناسب فريقك وقنواتك",
      "أدخل أعدادًا صحيحة تبدأ من 1.",
      "عرض الخطة",
    ],
  }[lang];
  const match = [users, channels].every(
    (value) =>
      /^\d+$/.test(value) &&
      Number(value) > 0 &&
      Number.isSafeInteger(Number(value)),
  )
    ? plans.find(
        (plan) =>
          (plan.users === null || plan.users >= Number(users)) &&
          (plan.channels === null || plan.channels >= Number(channels)),
      )
    : undefined;

  const [requested, request] = useState<PlanKey>();
  const [selected, setSelected] = useState<AddonKey[]>([]);
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem("omniqora.quote.v1") ?? "null",
      );
      const valid = (value: unknown) =>
        typeof value === "string" &&
        /^\d+$/.test(value) &&
        Number.isSafeInteger(Number(value)) &&
        Number(value) > 0;
      if (valid(saved?.users) && valid(saved?.channels)) {
        setUsers(saved.users);
        setChannels(saved.channels);
        request(
          plans.find(
            (plan) =>
              plan.key === saved.plan &&
              (plan.users === null || plan.users >= Number(saved.users)) &&
              (plan.channels === null ||
                plan.channels >= Number(saved.channels)),
          )?.key,
        );
      }
      if (Array.isArray(saved?.modules)) {
        setSelected(addonOrder.filter((key) => saved.modules.includes(key)));
      }
    } catch {
      /* The calculator also works without browser storage. */
    }
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.setItem(
        "omniqora.quote.v1",
        JSON.stringify({
          users: match ? String(Number(users)) : undefined,
          channels: match ? String(Number(channels)) : undefined,
          plan: requested,
          modules: selected,
        }),
      );
    } catch {
      /* Storage is optional. */
    }
  }, [users, channels, match, requested, selected, restored]);
  const choice = plans.find((p) => p.key === requested) ?? match;
  const [edit, remove, review] = {
    en: ["Edit team size", "Remove", "Review your selection"],
    de: ["Teamgröße ändern", "Entfernen", "Auswahl prüfen"],
    fr: ["Modifier les effectifs", "Retirer", "Vérifier ma sélection"],
    tr: ["Ekip boyutunu değiştir", "Kaldır", "Seçimi incele"],
    ar: ["تعديل حجم الفريق", "إزالة", "مراجعة الاختيارات"],
  }[lang];
  const guide = (key: AddonKey) => {
    const price = addonPrices[key][currency];
    return price === null
      ? copy.onRequest
      : copy.fromLabel +
          " " +
          formatPrice(price, currency, copy.onRequest) +
          " " +
          copy.perMonth;
  };
  const draft = choice
    ? [
        "OmniQora · " + copy.plans[choice.key].name + " · " + currency,
        Number(users) +
          " " +
          copy.users +
          " · " +
          Number(channels) +
          " " +
          copy.channels,
        ...names,
        ...selected.map((key) => copy.addons[key].name + " · " + guide(key)),
      ].join("\r\n")
    : "";
  const fileText = choice
    ? [
        draft,
        "",
        copy.plans[choice.key].name +
          " · " +
          formatPrice(choice.price[currency], currency, copy.custom) +
          (choice.price[currency] === null ? "" : " " + copy.perMonth),
        copy.note,
        ...(names.length ? [shortlist.note] : []),
        ...copy.rules,
        "",
        "hello@itechlounge.co.uk",
      ].join("\r\n")
    : "";
  const enquiry =
    "mailto:hello@itechlounge.co.uk?subject=" +
    encodeURIComponent("OmniQora · " + copy.quote) +
    "&body=" +
    encodeURIComponent(draft);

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
          <h2 className="font-display text-3xl font-semibold text-foreground sm:text-4xl">
            {copy.title}
          </h2>
          {names.length > 0 && (
            <a
              href="#compare"
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary/10 px-4 font-semibold text-primary"
            >
              {shortlist.label} ({names.length}) · {shortlist.compare}
            </a>
          )}
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {copy.sub}
          </p>
          {choice &&
          (requested ||
            selected.length ||
            names.length ||
            users !== "2" ||
            channels !== "2") ? (
            <a
              href="#quote-summary"
              className="mt-4 flex min-h-12 flex-wrap items-center justify-center gap-2 rounded-xl border border-primary/50 px-4 py-3 text-sm font-semibold text-primary hover:bg-primary/10"
            >
              {review} · {copy.plans[choice.key].name}{" "}
              <ArrowRight size={16} aria-hidden />
            </a>
          ) : null}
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
            <label className="text-sm font-semibold">
              {copy.users}
              <input
                className="mt-2 block min-h-12 w-full rounded-lg border border-[#869b9e] bg-white px-3 text-lg"
                id="team-size"
                style={{ scrollMarginTop: "130px" }}
                inputMode="numeric"
                value={users}
                onChange={(event) => {
                  setUsers(event.target.value);
                  request(undefined);
                }}
              />
            </label>
            <label className="text-sm font-semibold">
              {copy.channels}
              <input
                className="mt-2 block min-h-12 w-full rounded-lg border border-[#869b9e] bg-white px-3 text-lg"
                inputMode="numeric"
                value={channels}
                onChange={(event) => {
                  setChannels(event.target.value);
                  request(undefined);
                }}
              />
            </label>
          </div>
          <div>
            <div role="status" aria-atomic="true" className="text-sm">
              {match ? (
                <>
                  {finder}
                  <strong className="mt-1 block text-xl">
                    {copy.plans[match.key].name} ·{" "}
                    {formatPrice(match.price[currency], currency, copy.custom)}{" "}
                    {match.price[currency] !== null && copy.perMonth}
                  </strong>
                </>
              ) : (
                invalid
              )}
            </div>
            {match && (
              <a
                href={"#plan-" + match.key}
                className="inline-flex min-h-11 items-center gap-2 font-semibold text-[#163fb4] hover:underline"
              >
                {view}
                <ArrowRight size={17} />
              </a>
            )}
          </div>
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {plans.map((plan) => {
            const p = copy.plans[plan.key];
            const isEnterprise = plan.key === "enterprise";
            return (
              <article
                key={plan.key}
                id={"plan-" + plan.key}
                tabIndex={-1}
                style={{ scrollMarginTop: "110px" }}
                className={[
                  "relative flex flex-col rounded-2xl border bg-card p-6 shadow-elegant transition-all duration-300 hover:-translate-y-1 hover:shadow-premium",
                  match?.key === plan.key
                    ? "border-primary/60 ring-1 ring-primary/25"
                    : "border-border/70 hover:border-primary/35",
                ].join(" ")}
              >
                {match?.key === plan.key && (
                  <span className="absolute -top-3 start-6 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary-foreground shadow-glow">
                    <Sparkles className="h-3 w-3" />
                    {copy.most}
                  </span>
                )}
                <h3 className="font-display text-lg font-semibold text-foreground">
                  {p.name}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">{p.fit}</p>
                <div className="mt-5 flex flex-wrap items-baseline gap-1.5">
                  <span className="font-display text-2xl font-semibold text-foreground [overflow-wrap:anywhere]">
                    {formatPrice(plan.price[currency], currency, copy.custom)}
                  </span>
                  {!isEnterprise && (
                    <span className="text-xs text-muted-foreground">
                      {copy.perMonth}
                    </span>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">
                    {plan.users ?? copy.unlimited} {copy.users}
                  </span>
                  <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                    {plan.channels ?? copy.unlimited} {copy.channels}
                  </span>
                </div>
                <ul className="mt-5 space-y-2">
                  {p.features.map((f) => (
                    <li
                      key={f}
                      className="flex items-start gap-2 text-sm leading-relaxed text-foreground"
                    >
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      {f}
                    </li>
                  ))}
                </ul>
                {match &&
                  (plan.users === null || plan.users >= Number(users)) &&
                  (plan.channels === null ||
                    plan.channels >= Number(channels)) && (
                    <a
                      href="#modules"
                      onClick={() => request(plan.key)}
                      className="mt-5 flex min-h-11 items-center justify-center rounded-xl bg-primary px-3 py-2 text-center text-sm font-semibold text-primary-foreground hover:underline"
                      aria-label={copy.choose + " · " + p.name}
                    >
                      {copy.choose}
                    </a>
                  )}
                <a
                  href={
                    isEnterprise
                      ? "mailto:hello@itechlounge.co.uk?subject=Omniqora%20Enterprise%20enquiry"
                      : "/auth"
                  }
                  onClick={
                    onCta
                      ? (event) => {
                          event.preventDefault();
                          onCta();
                        }
                      : undefined
                  }
                  className={[
                    "mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition",
                    "text-foreground hover:underline hover:text-primary",
                  ].join(" ")}
                >
                  {isEnterprise ? copy.ctaEnterprise : copy.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </article>
            );
          })}
        </div>

        <div id="modules" tabIndex={-1} className="mt-16 scroll-mt-28">
          <div className="mx-auto max-w-2xl text-center">
            <h3 className="font-display text-2xl font-semibold text-foreground">
              {copy.addonsTitle}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {copy.addonsSub}
            </p>
          </div>
          {choice && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 rounded-xl border border-border px-4 py-2 text-sm">
              <span>
                {copy.selection} ·{" "}
                <strong>{copy.plans[choice.key].name}</strong> · {currency}
              </span>
              <a
                className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary hover:underline"
                href="#quote-summary"
              >
                {copy.quote} ({selected.length}){" "}
                <ArrowRight size={16} aria-hidden />
              </a>
            </div>
          )}
          <div
            className="mt-8 grid gap-3 lg:grid-cols-2"
            role="group"
            aria-label={copy.addonsTitle}
          >
            {addonOrder.map((key) => {
              const active = selected.includes(key);
              const item = copy.addons[key];
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setSelected(
                      active
                        ? selected.filter((k) => k !== key)
                        : [...selected, key],
                    )
                  }
                  className={
                    "flex min-w-0 items-start gap-3 rounded-2xl border p-5 text-start transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary " +
                    (active
                      ? "border-primary bg-primary/10"
                      : "border-border bg-card hover:border-primary/70")
                  }
                >
                  <span
                    aria-hidden
                    className={
                      "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border " +
                      (active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-muted-foreground")
                    }
                  >
                    {active && <Check size={15} />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3 gap-y-1">
                    <strong className="text-base">{item.name}</strong>
                    <bdi className="text-sm font-semibold text-primary">
                      {guide(key)}
                    </bdi>
                    <span className="w-full text-sm leading-6 text-muted-foreground">
                      {item.desc}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <div
            id="quote-summary"
            tabIndex={-1}
            className="mt-5 scroll-mt-28 rounded-2xl bg-[#eaf4f1] p-6 text-[#10253d]"
          >
            <h4 className="text-lg font-semibold">{copy.selection}</h4>
            <div aria-live="polite" aria-atomic="true">
              {choice ? (
                <div>
                  <p className="mt-2 font-semibold">
                    {copy.plans[choice.key].name} · {currency} ·{" "}
                    {formatPrice(choice.price[currency], currency, copy.custom)}{" "}
                    {choice.price[currency] !== null && copy.perMonth}
                  </p>
                  <p className="mt-1">
                    {Number(users)} {copy.users} · {Number(channels)}{" "}
                    {copy.channels}
                  </p>
                  <a
                    href="#team-size"
                    className="inline-flex min-h-11 items-center text-sm font-semibold underline"
                  >
                    {edit}
                  </a>
                </div>
              ) : (
                <a href="#pricing" className="underline">
                  {invalid}
                </a>
              )}
              {names.length > 0 && (
                <div className="my-3 border-y border-[#b1c9c7] py-3">
                  <a href="#compare" className="font-semibold underline">
                    {shortlist.title} ({names.length})
                  </a>
                  <p className="mt-2">{names.join(" · ")}</p>
                  <p className="mt-2 text-sm">{shortlist.note}</p>
                </div>
              )}
              {selected.length > 0 && (
                <ul className="mt-3 list-inside list-disc text-sm leading-7">
                  {selected.map((key) => (
                    <li
                      key={key}
                      className="flex items-center justify-between gap-2 border-t border-[#bdcece] py-1"
                    >
                      <span>
                        {copy.addons[key].name} · <bdi>{guide(key)}</bdi>
                      </span>
                      <button
                        type="button"
                        aria-label={remove + " " + copy.addons[key].name}
                        className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-[#d2e6e3]"
                        onClick={() => {
                          setSelected(selected.filter((item) => item !== key));
                          document
                            .getElementById("quote-summary")
                            ?.focus({ preventScroll: true });
                        }}
                      >
                        <X aria-hidden size={17} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="mt-3 text-sm">{copy.note}</p>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              {choice && (
                <a
                  href={enquiry}
                  className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#10253d] px-5 py-2 font-semibold text-white hover:underline"
                >
                  {copy.quote}
                  <ArrowRight size={16} aria-hidden />
                </a>
              )}
              {choice && (
                <a
                  download="OmniQora.txt"
                  href={
                    "data:text/plain;charset=utf-8," +
                    encodeURIComponent(fileText)
                  }
                  className="inline-flex min-h-11 items-center px-2 font-semibold underline"
                >
                  {shortlist.download}
                </a>
              )}
              {(selected.length > 0 ||
                requested ||
                users !== "2" ||
                channels !== "2") && (
                <button
                  type="button"
                  className="min-h-11 underline"
                  onClick={() => {
                    setSelected([]);
                    setUsers("2");
                    setChannels("2");
                    request(undefined);
                    document
                      .querySelector<HTMLInputElement>("#pricing input")
                      ?.focus();
                  }}
                >
                  {copy.reset}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="mt-12 rounded-2xl border border-border/70 bg-surface-2 p-6 sm:p-8">
          <h4 className="text-sm font-semibold uppercase tracking-wider text-primary">
            {copy.rulesTitle}
          </h4>
          <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {copy.rules.map((r) => (
              <li
                key={r}
                className="flex items-start gap-2 text-xs leading-relaxed text-foreground/80"
              >
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                {r}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
