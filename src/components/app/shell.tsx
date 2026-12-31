import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { ReactNode, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Inbox, LayoutDashboard, Users, GitBranch, Megaphone, BarChart3, ContactRound,
  Handshake, Settings, Search, MessageCircle, ShieldCheck,
  Menu, LogOut, Boxes, Cpu, ShoppingBasket, Truck, Store, Wrench, Palette, Landmark, BriefcaseBusiness,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { LanguageToggle, useT, useTx } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { OmniqoraLogo } from "@/components/brand/omniqora-logo";
import { groupWorkspaceItems, isWorkspacePageActive, mobilePaths } from "./workspace-navigation";

type NavItem = {
  to: string;
  labelKey: string;
  label?: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
  badge?: string;
};
const nav: NavItem[] = [
  { to: "/app/education", labelKey: "", label: "Education & LMS", icon: Boxes },
  { to: "/app/mcp-review", labelKey: "", label: "MCP review", icon: ShieldCheck },
  { to: "/app/aegis", labelKey: "", label: "Aegis Command", icon: ShieldCheck },
  { to: "/app", labelKey: "app.nav.overview", icon: LayoutDashboard, exact: true },
  { to: "/app/whatsapp", labelKey: "app.nav.whatsapp", icon: MessageCircle },
  { to: "/app/order-intake", labelKey: "", label: "Assisted Ordering", icon: ShoppingBasket },
  { to: "/app/dispatch", labelKey: "", label: "Dispatch & Tracking", icon: Truck },
  { to: "/app/routing", labelKey: "", label: "Native Routing & VRP", icon: GitBranch },
  { to: "/app/agent", labelKey: "", label: "Field Agent", icon: Users },
  { to: "/app/commerce", labelKey: "", label: "Syndriva Commerce", icon: Store },
  { to: "/app/connected-operations", labelKey: "", label: "Operations & Screens", icon: Wrench },
  { to: "/app/inbox", labelKey: "app.nav.inbox", icon: Inbox },
  { to: "/app/service-desk", labelKey: "", label: "Service Desk", icon: MessageCircle },
  { to: "/app/cases", labelKey: "app.nav.cases", icon: MessageCircle },
  { to: "/app/contacts", labelKey: "app.nav.contacts", icon: Users },
  { to: "/app/crm", labelKey: "", label: "CRM & Customer 360", icon: ContactRound },
  { to: "/app/sales", labelKey: "", label: "Omniqora Sales", icon: Handshake },
  { to: "/app/intelligence", labelKey: "", label: "AI Control & Governance", icon: Cpu },
  { to: "/app/ai-employees", labelKey: "", label: "AI Workforce", icon: Cpu },
  { to: "/app/shared-engines", labelKey: "", label: "Shared Engines", icon: Boxes },
  { to: "/app/contact-centre", labelKey: "", label: "Omniqora Contact", icon: MessageCircle },
  { to: "/app/growth", labelKey: "", label: "Omniqora Growth", icon: Megaphone, exact: true },
  { to: "/app/growth-lab", labelKey: "", label: "Growth Lab", icon: Megaphone },
  { to: "/app/franchise-sales", labelKey: "", label: "Franchise & Territories", icon: Handshake },
  { to: "/app/decision-intelligence", labelKey: "", label: "Decision Intelligence", icon: Cpu },
  { to: "/app/platform-depth", labelKey: "", label: "Billing, Mobile & Depth", icon: Boxes },
  { to: "/app/daily-brief", labelKey: "", label: "Welcome to your day", icon: BarChart3 },
  { to: "/app/finance-connectors", labelKey: "", label: "Accounts & Finance Connectors", icon: Landmark },
  { to: "/app/marketplace-factory", labelKey: "", label: "Marketplace Factory", icon: Store },
  { to: "/app/practice", labelKey: "", label: "Practice Operations", icon: BriefcaseBusiness },
  { to: "/app/embedded-finance", labelKey: "", label: "Embedded Finance", icon: Store },
  { to: "/app/access-control", labelKey: "", label: "Access Control", icon: ShieldCheck },
  { to: "/landlord", labelKey: "", label: "Landlord Control Centre", icon: Boxes },
  { to: "/app/finance-ai", labelKey: "", label: "Finance & Tax AI", icon: BarChart3 },
  { to: "/app/treasury-analyst", labelKey: "", label: "Finvessa Treasury Analysts", icon: BarChart3 },
  { to: "/app/connector-hub", labelKey: "", label: "Connector Hub", icon: GitBranch },
  { to: "/app/identity", labelKey: "", label: "Identity & Portal", icon: ShieldCheck },
  { to: "/app/workflows", labelKey: "app.nav.workflows", icon: GitBranch },
  { to: "/app/campaigns", labelKey: "app.nav.campaigns", icon: Megaphone },
  { to: "/app/creative-studio", labelKey: "", label: "Voxentri Creative Studio", icon: Palette },
  { to: "/app/feedback", labelKey: "", label: "Feedback & NPS", icon: MessageCircle },
  { to: "/app/analytics", labelKey: "app.nav.analytics", icon: BarChart3 },
  { to: "/app/partners", labelKey: "app.nav.partners", icon: Handshake },
  { to: "/app/transformation", labelKey: "", label: "Business360 · M&A and audit", icon: BarChart3 },
  { to: "/app/compliance-intelligence", labelKey: "", label: "Knowledge & compliance", icon: ShieldCheck },
  { to: "/app/regulatory-monitoring", labelKey: "", label: "Regulatory Monitoring", icon: ShieldCheck },
  { to: "/app/integrations", labelKey: "", label: "Product connections", icon: GitBranch },
  { to: "/app/procurement-readiness", labelKey: "", label: "Procurement readiness", icon: ShieldCheck },
  { to: "/app/tenant-factory", labelKey: "", label: "SaaS Factory · Tenants and Dishbee", icon: Boxes },
  { to: "/app/control-plane", labelKey: "", label: "Portfolio Control Plane", icon: Boxes },
  { to: "/app/migration-factory", labelKey: "", label: "Migration Factory", icon: GitBranch },
  { to: "/app/platform-kernel", labelKey: "", label: "Platform Kernel", icon: Cpu },
  { to: "/app/utilities", labelKey: "", label: "Platform Utilities", icon: Wrench },
  { to: "/app/vertical-packages", labelKey: "", label: "Vertical Packages", icon: Boxes },
  { to: "/app/automotive", labelKey: "", label: "Automotive Intelligence", icon: Truck },
  { to: "/app/childcare", labelKey: "", label: "Childcare Operations", icon: Users },
  { to: "/app/settings", labelKey: "app.nav.settings", icon: Settings },
];

/** Workspace-page navigation. This is deliberately not presented as a cross-product data search. */
function NavigationSearch() {
  const navigate = useNavigate();
  const t = useT();
  const tx = useTx();
  const [query, setQuery] = useState("");
  const term = query.trim().toLocaleLowerCase();
  const matches = term
    ? nav.filter((item) => (item.label ?? t(item.labelKey)).toLocaleLowerCase().includes(term)
      || item.to.toLocaleLowerCase().includes(term)).slice(0, 7)
    : [];

  function openPage(to: string) {
    setQuery("");
    navigate({ to: to as "/app" });
  }

  return (
    <div className="relative hidden max-w-sm flex-1 md:block">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        aria-label={tx("Omniqora-Seite finden", "Find an Omniqora workspace page")}
        placeholder={tx("Seite finden (CRM, Wachstum…)", "Find a page (CRM, Growth, Dispatch…)")}
        className="pl-9"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setQuery("");
          if (event.key === "Enter" && matches[0]) openPage(matches[0].to);
        }}
      />
      {term && (
        <div role="group" aria-label={tx("Passende Seiten", "Matching workspace pages")}
          className="absolute left-0 right-0 top-full z-50 mt-2 max-h-80 overflow-y-auto rounded-md border border-border bg-background p-1 shadow-lg">
          {matches.length ? matches.map((item) => (
            <button key={item.to} type="button"
              onClick={() => openPage(item.to)}
              className="flex w-full items-center gap-3 rounded px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted">
              <item.icon className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span>{item.label ?? t(item.labelKey)}</span>
            </button>
          )) : (
            <p className="px-3 py-2 text-sm text-muted-foreground">{tx("Keine passende Seite.", "No matching workspace page.")}</p>
          )}
        </div>
      )}
    </div>
  );
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const t = useT();
  const tx = useTx();
  const [filter, setFilter] = useState("");
  const term = filter.trim().toLocaleLowerCase();
  const groups = groupWorkspaceItems(nav.filter(item => !term || (item.label ?? t(item.labelKey)).toLocaleLowerCase().includes(term) || item.to.toLocaleLowerCase().includes(term)));
  return (
    <>
      <div className="flex h-16 shrink-0 items-center gap-2 border-b border-sidebar-border px-5 pr-10">
        <OmniqoraLogo slogan={t("footer.tagline")} theme="dark" size="sm" />
      </div>
      <div className="relative shrink-0 px-3 pt-4">
        <Search aria-hidden="true" className="pointer-events-none absolute left-6 top-7 h-4 w-4 text-sidebar-foreground/60" />
        <Input aria-label={tx("Arbeitsbereiche filtern", "Filter workspace pages")}
          placeholder={tx("Seite finden…", "Find a workspace…")} value={filter}
          onChange={event => setFilter(event.target.value)}
          onKeyDown={event => { if (event.key === "Escape") setFilter(""); }}
          className="h-10 border-sidebar-border bg-sidebar-accent/40 pl-9 text-sidebar-foreground placeholder:text-sidebar-foreground/60 focus-visible:ring-sidebar-ring" />
      </div>
      <nav aria-label={tx("Arbeitsbereich-Navigation", "Workspace navigation")} className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-3 py-4">
        {groups.map(group => (
          <section key={group.key} aria-label={tx(group.de, group.en)}>
            <h2 className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/60">{tx(group.de, group.en)}</h2>
            <div className="space-y-0.5">
              {group.items.map(item => {
                const active = isWorkspacePageActive(pathname, item.to, item.exact);
                const Icon = item.icon;
                return (
                  <Link key={item.to} to={item.to as "/app"} activeOptions={{ exact: item.exact ?? false }} onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn("group flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring motion-reduce:transition-none",
                      active ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground" : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground")}>
                    <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1 break-words">{item.label ?? t(item.labelKey)}</span>
                    {item.badge && <span className="rounded-full bg-sidebar-primary/20 px-2 py-0.5 text-[10px] font-medium text-sidebar-primary">{item.badge}</span>}
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
        {!groups.length && <p role="status" className="px-3 py-3 text-sm text-sidebar-foreground/70">{tx("Keine passende Seite.", "No matching workspace page.")}</p>}
      </nav>
      <div className="shrink-0 space-y-3 border-t border-sidebar-border p-4">
        <LanguageToggle variant="sidebar" />
        <div className="flex items-center gap-3 rounded-md bg-sidebar-accent/40 p-3">
          <ShieldCheck className="h-4 w-4 text-sidebar-primary" />
          <div className="text-xs">
            <div className="font-medium text-sidebar-accent-foreground">{t("app.gdpr")}</div>
            <div className="text-sidebar-foreground/60">{t("app.region")}</div>
          </div>
        </div>
      </div>
    </>
  );
}

function AccountMenu() {
  const t = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);

  const initials = (email ?? "K").slice(0, 2).toUpperCase();

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="rounded-full outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-ring" aria-label={t("app.account")}>
          <Avatar className="h-9 w-9">
            <AvatarFallback className="bg-primary-soft text-primary">{initials}</AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="truncate text-xs font-normal text-muted-foreground">
          {email ?? "—"}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/app/settings">{t("app.nav.settings")}</Link>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={signOut}>
          <LogOut className="mr-2 h-4 w-4" /> {t("app.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppShell({ children, title, subtitle, actions }: {
  children: ReactNode; title: string; subtitle?: string; actions?: ReactNode;
}) {
  const t = useT();
  const tx = useTx();
  const pathname = useRouterState({ select: s => s.location.pathname });
  const [mobileOpen, setMobileOpen] = useState(false);
  const shortcuts = mobilePaths.flatMap(path => nav.filter(item => item.to === path));
  const mobileLabels: Record<string, string> = {
    "/app": tx("Start", "Home"), "/app/inbox": tx("Postfach", "Inbox"),
    "/app/crm": "CRM", "/app/intelligence": tx("KI", "AI"),
  };

  return (
    <div className="flex min-h-dvh bg-surface-2">
      <a href="#workspace-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-background focus:px-4 focus:py-3 focus:text-foreground focus:ring-2 focus:ring-ring">{tx("Zum Hauptinhalt", "Skip to workspace content")}</a>
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col self-start border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex xl:w-72">
        <SidebarNav />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-16 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6">
          <Link to="/app" className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden">
            <OmniqoraLogo size="xs" showSlogan={false} />
          </Link>
          <NavigationSearch />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <LanguageToggle />
            <AccountMenu />
          </div>
        </header>

        <div className="border-b border-border bg-background px-4 py-5 sm:px-6 lg:py-7">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
              {subtitle && <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">{subtitle}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">{actions}</div>
          </div>
        </div>

        <main id="workspace-main" tabIndex={-1} className="min-w-0 flex-1 px-4 pt-6 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] sm:px-6 lg:pb-6">{children}</main>
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <nav aria-label={tx("Mobile Hauptnavigation", "Primary mobile navigation")}
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-background/95 px-1 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom,0px))] shadow-elegant backdrop-blur lg:hidden">
          {shortcuts.map(item => {
            const active = isWorkspacePageActive(pathname, item.to, item.exact);
            const Icon = item.icon;
            return <Link key={item.to} to={item.to as "/app"} activeOptions={{ exact: item.exact ?? false }} aria-current={active ? "page" : undefined}
              aria-label={item.label ?? t(item.labelKey)}
              className={cn("flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "bg-primary-soft text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
              <Icon aria-hidden="true" className={cn("h-5 w-5", active && "text-primary")} />
              <span className="max-w-full truncate">{mobileLabels[item.to]}</span>
            </Link>;
          })}
          <SheetTrigger asChild>
            <button type="button" aria-label={t("app.menu")}
              className={cn("flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                mobileOpen || !shortcuts.some(item => isWorkspacePageActive(pathname, item.to, item.exact)) ? "bg-primary-soft text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
              <Menu aria-hidden="true" className="h-5 w-5" />
              <span>{tx("Mehr", "More")}</span>
            </button>
          </SheetTrigger>
        </nav>
        <SheetContent side="left" aria-describedby={undefined}
          className="flex w-[min(22rem,100vw)] max-w-full flex-col gap-0 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground motion-reduce:animate-none motion-reduce:transition-none">
          <SheetTitle className="sr-only">{t("app.menu")}</SheetTitle>
          <SidebarNav onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    new: "bg-info/10 text-info border-info/20",
    qualifying: "bg-warning/10 text-warning-foreground border-warning/30",
    quoted: "bg-primary/10 text-primary border-primary/20",
    scheduled: "bg-success/10 text-success border-success/20",
    in_progress: "bg-primary/10 text-primary border-primary/20",
    waiting_customer: "bg-muted text-muted-foreground border-border",
    waiting_partner: "bg-muted text-muted-foreground border-border",
    completed: "bg-success/10 text-success border-success/20",
    closed: "bg-muted text-muted-foreground border-border",
    live: "bg-success/10 text-success border-success/20",
    draft: "bg-muted text-muted-foreground border-border",
    review: "bg-warning/10 text-warning-foreground border-warning/30",
    sent: "bg-success/10 text-success border-success/20",
  };
  const label = status.replace(/_/g, " ");
  return (
    <Badge variant="outline" className={cn("capitalize", map[status] ?? "")}>{label}</Badge>
  );
}
