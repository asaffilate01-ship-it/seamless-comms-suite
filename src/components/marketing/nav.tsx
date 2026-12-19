import { Menu } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Link } from "@tanstack/react-router";
import { OmniqoraLogo } from "@/components/brand/omniqora-logo";
import { LanguageToggle, useT, useTx } from "@/lib/i18n";

export function MarketingNav() {
  const t = useT();
  const tx = useTx();
  const links = [
    ["/features", t("nav.product")],
    ["/workflow-packs", t("nav.packs")],
    ["/pricing", t("nav.pricing")],
    ["/compliance", t("nav.compliance")],
    ["/auth", t("nav.signIn")],
  ] as const;
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/95 backdrop-blur">
      <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6 lg:min-h-24">
        <Link to="/" className="rounded-md focus-visible:outline-2 focus-visible:outline-primary">
          <OmniqoraLogo size="sm" className="sm:hidden" showSlogan={false} />
          <OmniqoraLogo slogan={t("footer.tagline")} size="md" className="hidden sm:inline-flex" />
        </Link>
        <nav aria-label={tx("Hauptnavigation","Main navigation")} className="hidden flex-wrap items-center gap-5 lg:flex">
          {links.map(([to,label]) => <Link key={to} to={to}
            activeProps={{className:"font-semibold text-primary underline underline-offset-8"}}
            className="rounded-sm py-2 text-sm text-foreground/80 hover:text-primary">{label}</Link>)}
        </nav>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="shrink-0 [&_button]:min-h-10 [&_button]:min-w-10 [&_button:focus-visible]:outline-2 [&_button:focus-visible]:-outline-offset-4">
            <LanguageToggle />
          </div>
          <Link to="/app" className="hidden min-h-10 items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 sm:inline-flex">
            {t("nav.openDemo")}
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger className="inline-flex size-11 items-center justify-center rounded-lg border bg-card focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
              aria-label={tx("Menü","Menu")}>
              <Menu aria-hidden="true" className="size-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className="w-64 max-w-[calc(100vw-1.5rem)] p-2 lg:hidden">
              {links.map(([to,label]) => <DropdownMenuItem key={to} asChild>
                <Link to={to} activeProps={{className:"bg-muted font-semibold"}} className="min-h-11 cursor-pointer break-words">{label}</Link>
              </DropdownMenuItem>)}
              <DropdownMenuItem asChild className="sm:hidden">
                <Link to="/app" className="min-h-11 cursor-pointer font-semibold text-primary">{t("nav.openDemo")}</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}

export function MarketingFooter() {
  const t = useT();
  return (
    <footer className="border-t border-border/60 bg-surface-2">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-14 md:grid-cols-4">
        <div>
          <div className="flex h-16 items-center gap-2">
            <OmniqoraLogo slogan={t("footer.tagline")} size="lg" />
          </div>
        </div>
        <div>
          <h4 className="text-sm font-semibold">{t("footer.product")}</h4>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li><Link to="/features" className="hover:text-foreground">{t("footer.features")}</Link></li>
            <li><Link to="/workflow-packs" className="hover:text-foreground">{t("footer.packs")}</Link></li>
            <li><Link to="/pricing" className="hover:text-foreground">{t("footer.pricing")}</Link></li>
            <li><Link to="/app" className="hover:text-foreground">{t("footer.liveDemo")}</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="text-sm font-semibold">{t("footer.trust")}</h4>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li><Link to="/compliance" className="hover:text-foreground">{t("footer.gdpr")}</Link></li>
            <li><span className="hover:text-foreground">{t("footer.security")}</span></li>
            <li><span className="hover:text-foreground">{t("footer.dpa")}</span></li>
            <li><span className="hover:text-foreground">{t("footer.subprocessors")}</span></li>
          </ul>
        </div>
        <div>
          <h4 className="text-sm font-semibold">{t("footer.company")}</h4>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>iTechLounge Ltd · UK</li>
            <li>iTechLounge GmbH · Deutschland</li>
            <li><a href="mailto:hallo@omniqora.com" className="hover:text-foreground">hallo@omniqora.com</a></li>
            <li><Link to="/impressum" className="hover:text-foreground">Impressum</Link></li>
            <li><Link to="/datenschutz" className="hover:text-foreground">Datenschutz</Link></li>
            <li><Link to="/agb" className="hover:text-foreground">AGB</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border/60">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-6 py-5 text-xs text-muted-foreground md:flex-row md:items-center">
          <span>{t("footer.madeIn")}</span>
          <span>{t("footer.metaLine")}</span>
        </div>
      </div>
    </footer>
  );
}
