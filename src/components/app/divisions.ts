// Shared by web, installed PWA and the native directory. Destinations keep their own access checks.
export const divisions = [
  ["My day", "Priorities and activity", "/app/daily-brief"],
  ["M&A and audit", "Business360 · diligence, evidence and transition", "/app/transformation"],
  ["Accounts", "Finance connections and reconciliations", "/app/finance-connectors"],
  ["Education", "Institutions, programmes and cohorts", "/app/education"],
  ["SaaS Factory", "Products, tenants and Dishbee", "/app/tenant-factory"],
  ["Communications", "WhatsApp and reception", "/app/whatsapp"],
  ["AI workforce", "Agents, tasks and approvals", "/app/ai-employees"],
  ["Connector Hub", "Evidence and provider bindings", "/app/connector-hub"],
  ["Customer operations", "CRM and follow-ups", "/app/crm"],
  ["Practice", "Client work and document requests", "/app/practice"],
  ["Service desk", "Requests and handover", "/app/service-desk"],
  ["Treasury", "Cash and source analysis", "/app/treasury-analyst"],
  ["Commerce", "Orders and fulfilment", "/app/order-intake"],
  ["Creative studio", "Voxentri campaigns", "/app/creative-studio"],
  ["Governance", "Permissions and identity", "/app/access-control"],
  ["MCP review", "Tool requests and approvals", "/app/mcp-review"],
] as const;
