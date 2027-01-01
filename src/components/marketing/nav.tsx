import { useState } from "react";
import { Menu, X } from "lucide-react";
import { OmniqoraLogo } from "@/components/brand/omniqora-logo";
import { PublicSearch, publicLabels } from "@/components/promo/PublicSearch";
import { usePromo, PromoLanguageSelect } from "@/lib/promo-lang";
import { pricingContent } from "@/lib/pricing-content";
import { legalContent } from "@/lib/legal-content";

export function MarketingNav({ active }: { active: string }) {
  const { lang } = usePromo();
  const [open, setOpen] = useState(false);
  const [, products, industry, trust, demo, login] = publicLabels[lang];
  return (
    <header
      className="oq-subnav"
      data-expanded={open}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          setOpen(false);
          e.currentTarget
            .querySelector<HTMLButtonElement>(".oq-toggle")
            ?.focus();
        }
      }}
    >
      <div>
        <a href="/" aria-label="OmniQora">
          <OmniqoraLogo size="sm" showSlogan={false} />
        </a>
        <PublicSearch />
        <a href="/auth">{login}</a>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="guide-nav"
          aria-label={
            open
              ? publicLabels[lang][7]
              : {
                  en: "Menu",
                  de: "Menü",
                  ar: "القائمة",
                  tr: "Menü",
                  fr: "Menu",
                }[lang]
          }
          className="oq-toggle"
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
      <nav id="guide-nav">
        {[
          [products, "/features"],
          [industry, "/workflow-packs"],
          [pricingContent[lang].nav, "/pricing"],
          [trust, "/compliance"],
          [demo, "/#screens"],
        ].map(([label, href]) => (
          <a
            key={href}
            href={href}
            aria-current={href === active ? "page" : undefined}
          >
            {label}
          </a>
        ))}
      </nav>
      <PromoLanguageSelect compact />
    </header>
  );
}
export function MarketingFooter() {
  const { lang, c } = usePromo();
  const legal = legalContent[lang];
  return (
    <footer className="oq-subfoot">
      <strong>OmniQora</strong>
      <a href="/impressum">{legal.imprint.title}</a>
      <a href="/datenschutz">{legal.privacy.title}</a>
      <a href="/agb">{legal.terms.title}</a>
      <a href="/cookies">{c.cookies.policy}</a>
      <a href="mailto:hello@itechlounge.co.uk">hello@itechlounge.co.uk</a>
    </footer>
  );
}
