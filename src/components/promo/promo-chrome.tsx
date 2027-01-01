import { PublicSearch, publicLabels } from "./PublicSearch";
import { Link } from "@tanstack/react-router";
import { Home, Sparkles, MonitorSmartphone, HelpCircle, Mail, Menu, X, Tag, Layers3, Boxes } from "lucide-react";
import { useEffect, useState } from "react";
import { OmniqoraLogo } from "@/components/brand/omniqora-logo";
import { usePromo, PromoLanguageSelect } from "@/lib/promo-lang";
import { useCookieConsent } from "@/lib/cookie-consent";
import { pricingContent } from "@/lib/pricing-content";
import { legalContent } from "@/lib/legal-content";
import { capabilitiesContent } from "@/lib/capabilities-content";

const sections = [
  { id: "top", key: "home", icon: Home },
  { id: "services", key: "services", icon: Layers3 },
  { id: "platform", key: "features", icon: Sparkles },
  { id: "capabilities", key: "capabilities", icon: Boxes },
  { id: "screens", key: "screens", icon: MonitorSmartphone },
  { id: "pricing", key: "pricing", icon: Tag },
  { id: "faq", key: "faq", icon: HelpCircle },
  { id: "access", key: "access", icon: Mail },
] as const;

/** Five slots only, so the mobile bar stays native-feeling. */
const bottomSections = sections.filter((s) => ["home", "features", "services", "pricing", "access"].includes(s.key));

function scrollTo(id: string) {
  if (typeof document === "undefined") return;
  const el = id === "top" ? document.body : document.getElementById(id);
  const reduceMotion = typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (el && id !== "top") {
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }
  el?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
}

function useCurrentSection() {
  const [current,setCurrent]=useState("top");
  useEffect(()=>{
    const items = Array.from(document.querySelectorAll<HTMLElement>("#omniqora-main section[id]")).filter(el=>sections.some(s=>s.id===el.id)||el.id==="solutions");
    if(!items.length)return;
    let frame=0;
    function update(){
      frame=0;
      const active=items.filter(el=>el.getBoundingClientRect().top<=Math.min(200,window.innerHeight*.35)).pop();
      setCurrent(active?.id??"top");
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(update)}
    update();
    window.addEventListener("scroll",schedule,{passive:true});
    window.addEventListener("resize",schedule);
    return ()=>{cancelAnimationFrame(frame);window.removeEventListener("scroll",schedule);window.removeEventListener("resize",schedule)};
  },[]);
  return current;
}

export function PromoHeader() {
  const current=useCurrentSection();
  const { c, dir, lang } = usePromo();
  const [open, setOpen] = useState(false);
  const menuLabels = {
    en: { open: "Open navigation", close: "Close navigation" },
    de: { open: "Navigation öffnen", close: "Navigation schließen" },
    tr: { open: "Menüyü aç", close: "Menüyü kapat" },
    ar: { open: "فتح القائمة", close: "إغلاق القائمة" },
    fr: { open: "Ouvrir le menu", close: "Fermer le menu" },
  }[lang];
  const labels: Record<string, string> = {
    home: "OmniQora",
    features: {en:"Platform",de:"Plattform",tr:"Platform",ar:"المنصة",fr:"Plateforme"}[lang],
    services: {en:"Services",de:"Leistungen",tr:"Hizmetler",ar:"الخدمات",fr:"Services"}[lang],
    capabilities: capabilitiesContent[lang].nav,
    screens: c.nav.screens,
    pricing: pricingContent[lang].nav,
    faq: c.nav.faq,
    access: {en:"Contact",de:"Kontakt",tr:"İletişim",ar:"تواصل",fr:"Contact"}[lang],
  };
  const signIn = {en:"Sign in",de:"Anmelden",tr:"Giriş yap",ar:"تسجيل الدخول",fr:"Connexion"}[lang];
  const solutionLabel = {en:"Solutions",de:"Lösungen",tr:"Çözümler",ar:"الحلول",fr:"Solutions"}[lang];
  const desktopNav = [
    { id: "services", label: labels.services },
    { id: "platform", label: labels.features },
    { id: "capabilities", label: capabilitiesContent[lang].nav },
    { id: "solutions", label: solutionLabel },
    { id: "pricing", label: pricingContent[lang].nav },
    { id: "faq", label: c.nav.faq },
  ];
  return (
    <header
      dir={dir}
      onBlur={event=>{if(open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)}}
      onKeyDown={event=>{if(open&&event.key==="Escape"){setOpen(false);event.currentTarget.querySelector<HTMLButtonElement>('[aria-controls="omniqora-mobile-navigation"]')?.focus()}}}
      className="sticky top-0 z-50 border-b border-border bg-background/90 backdrop-blur-xl"
    >
      <div className="mx-auto flex h-16 sm:h-20 max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-6">
        <Link to="/" className="flex items-center" onClick={() => scrollTo("top")}>
          <OmniqoraLogo slogan={`${c.hero.titleA} ${c.hero.titleB}`} size="sm" showSlogan={false} />
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-3 xl:flex">
          {desktopNav.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-current={(current==="screens"?"platform":current)===s.id?"location":undefined}
              onClick={() => scrollTo(s.id)}
                className="rounded-sm text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              {s.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <PublicSearch />
          <div className="hidden sm:block">
            <PromoLanguageSelect />
          </div>
          <Link to="/auth" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-md px-2 text-sm font-semibold text-foreground hover:bg-surface-2 focus-visible:outline-ring sm:inline-flex">
            {signIn}
          </Link>
          <button
            type="button"
            onClick={() => scrollTo("access")}
             className="hidden min-h-11 items-center rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-glow transition hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:inline-flex"
          >
             {labels.access}
          </button>
          <button
            type="button"
            aria-label={open ? menuLabels.close : menuLabels.open}
            aria-controls="omniqora-mobile-navigation"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
             className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-border text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring xl:hidden"
          >
            {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {open && (
        <div id="omniqora-mobile-navigation" className="absolute inset-x-0 top-full max-h-[calc(100dvh-10rem)] overscroll-contain shadow-2xl overflow-y-auto border-t border-border bg-background px-5 py-4 xl:hidden">
          <div className="grid gap-1">
            <button type="button" onClick={() => { setOpen(false); scrollTo("solutions"); }} className="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm hover:bg-surface-2">
              <Boxes aria-hidden="true" className="h-4 w-4 text-primary" />{solutionLabel}
            </button>
            {sections.slice(1).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setOpen(false);
                  scrollTo(s.id);
                }}
                className="flex min-h-11 items-center gap-3 rounded-md px-3 py-2.5 text-sm text-foreground hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <s.icon className="h-4 w-4 text-primary" />
                {labels[s.key]}
              </button>
            ))}
          </div>
          <div className="mt-3">
            <PromoLanguageSelect />
          </div>
        </div>
      )}
    </header>
  );
}

/** Native-app style bottom navigation for mobile. */
export function PromoBottomNav() {
  const current=useCurrentSection();
  const { c, dir, lang } = usePromo();
  const labels: Record<string, string> = {
    home: "Start",
    features: {en:"Platform",de:"Plattform",tr:"Platform",ar:"المنصة",fr:"Plateforme"}[lang],
    services: {en:"Services",de:"Leistungen",tr:"Hizmetler",ar:"الخدمات",fr:"Services"}[lang],
    screens: c.nav.screens,
    pricing: pricingContent[lang].nav,
    faq: c.nav.faq,
    access: {en:"Contact",de:"Kontakt",tr:"İletişim",ar:"تواصل",fr:"Contact"}[lang],
  };
  return (
    <nav
      dir={dir}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
      aria-label="Sections"
    >
      <div className="grid grid-cols-5">
        {bottomSections.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-current={current===s.id?"location":undefined}
              onClick={() => scrollTo(s.id)}
            className="flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2.5 text-[11px] font-semibold text-muted-foreground transition-colors active:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <s.icon className="h-[18px] w-[18px]" />
            <span className="w-full text-center leading-tight [overflow-wrap:anywhere]">{labels[s.key]}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

export function PromoFooter() {
  const { c, dir, lang } = usePromo();
  const legal = legalContent[lang] ?? legalContent.de;
  const { openSettings } = useCookieConsent();
  return (
    <footer dir={dir} className="border-t border-border/60 bg-surface-2 pb-24 lg:pb-0">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-14 md:grid-cols-3">
        <div>
          <OmniqoraLogo slogan={`${c.hero.titleA} ${c.hero.titleB}`} size="lg" />
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm text-primary">
            <a href="/features">{publicLabels[lang][1]}</a>
            <a href="/workflow-packs">{publicLabels[lang][2]}</a>
            <a href="/compliance">{publicLabels[lang][3]}</a>
          </div>
          <p className="mt-3 max-w-xs text-xs text-muted-foreground">{c.footer.trading}</p>
        </div>
        <div>
          <h2 className="text-sm font-semibold text-foreground">{c.footer.legal}</h2>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li><Link to="/impressum" className="hover:text-foreground">{legal.imprint.title}</Link></li>
            <li><Link to="/datenschutz" className="hover:text-foreground">{legal.privacy.title}</Link></li>
            <li><Link to="/agb" className="hover:text-foreground">{legal.terms.title}</Link></li>
            <li><Link to="/cookies" className="hover:text-foreground">{c.cookies.policy}</Link></li>
            <li>
              <button type="button" onClick={openSettings} className="hover:text-foreground">
                {c.footer.cookieSettings}
              </button>
            </li>
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-semibold text-foreground">{c.footer.contact}</h2>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>ItechLounge Ltd · United Kingdom</li>

            <li><a href="mailto:hello@itechlounge.co.uk" className="hover:text-foreground">hello@itechlounge.co.uk</a></li>
          </ul>
          <div className="mt-4">
            <PromoLanguageSelect compact />
          </div>
        </div>
      </div>
      <div className="border-t border-border/60">
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-6 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getUTCFullYear()} ItechLounge Ltd · {c.footer.rights}</span>
          <span>{c.hero.titleA} {c.hero.titleB}</span>
        </div>
      </div>
    </footer>
  );
}
