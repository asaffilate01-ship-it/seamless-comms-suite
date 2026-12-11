/** Presentation only. These groups never grant access to a protected route. */
export const workspaceGroups = [
  { key: "home", en: "Workspace", de: "Arbeitsbereich", paths: ["/app", "/app/daily-brief"] },
  { key: "engage", en: "Communications & CRM", de: "Kommunikation & CRM", paths: ["/app/inbox", "/app/whatsapp", "/app/contact-centre", "/app/cases", "/app/contacts", "/app/crm", "/app/sales", "/app/feedback"] },
  { key: "operations", en: "Operations & commerce", de: "Betrieb & Handel", paths: ["/app/order-intake", "/app/dispatch", "/app/routing", "/app/agent", "/app/commerce", "/app/connected-operations", "/app/automotive", "/app/childcare"] },
  { key: "ai", en: "AI & automation", de: "KI & Automatisierung", paths: ["/app/intelligence", "/app/ai-employees", "/app/workflows", "/app/decision-intelligence", "/app/compliance-intelligence", "/app/finance-ai", "/app/regulatory-monitoring"] },
  { key: "growth", en: "Growth & analytics", de: "Wachstum & Analysen", paths: ["/app/growth", "/app/growth-lab", "/app/campaigns", "/app/creative-studio", "/app/analytics", "/app/franchise-sales", "/app/partners", "/app/transformation", "/app/procurement-readiness"] },
  { key: "platform", en: "Platform & integrations", de: "Plattform & Integrationen", paths: ["/app/integrations", "/app/connector-hub", "/app/control-plane", "/app/tenant-factory", "/landlord", "/app/migration-factory", "/app/shared-engines", "/app/platform-kernel", "/app/utilities", "/app/vertical-packages", "/app/platform-depth", "/app/embedded-finance"] },
  { key: "settings", en: "Administration", de: "Verwaltung", paths: ["/app/access-control", "/app/identity", "/app/settings"] },
] as const;

export const mobilePaths = ["/app", "/app/inbox", "/app/crm", "/app/intelligence"] as const;

/** A sibling with a shared prefix is not a child route. */
export function isWorkspacePageActive(pathname: string, to: string, exact = false): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  return path === to || (!exact && path.startsWith(to + "/"));
}

export function groupWorkspaceItems<T extends { to: string }>(items: readonly T[]) {
  const assigned = new Set<string>();
  const groups = workspaceGroups.map(group => ({
    key: group.key, en: group.en, de: group.de,
    items: group.paths.flatMap(path => {
      if (assigned.has(path)) return [];
      const item = items.find(candidate => candidate.to === path);
      if (!item) return [];
      assigned.add(path);
      return [item];
    }),
  }));
  const unassigned = items.filter(item => !assigned.has(item.to));
  return [...groups, { key: "other", en: "Other pages", de: "Weitere Seiten", items: unassigned }]
    .filter(group => group.items.length > 0);
}
