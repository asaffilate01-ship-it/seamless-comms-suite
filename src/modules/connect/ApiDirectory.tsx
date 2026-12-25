import catalogue from "@/modules/ecosystem/catalogue.json";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import type { FileRoutesByFullPath } from "@/routeTree.gen";

const sources = new Map<string, string>();
for (const product of catalogue) {
  const repo = product.repository
    ?.replace(/^https:\/\/github\.com\//, "")
    .replace(/\.git$/, "");
  if (repo && /^asaffilate01-ship-it\/[a-z0-9_.-]+$/i.test(repo))
    sources.set(repo, product.name);
}
for (const [name, repo] of [
  ["SkillFinch", "asaffilate01-ship-it/care-quest-learn"],
  ["UniPathway", "asaffilate01-ship-it/ascent-education-cloud"],
  ["TrainDirekt", "asaffilate01-ship-it/horizon-educate"],
  ["StemCoach", "asaffilate01-ship-it/stemcoach"],
  ["DispatchDeck and Aviation Academy", "asaffilate01-ship-it/occ-academy-hub"],
  ["Ilmvaro (schooldash)", "asaffilate01-ship-it/schooldash"],
  ["Aldermere", "asaffilate01-ship-it/build-it-better-14"],
  ["LessonAhead", "asaffilate01-ship-it/nectar-design-lab"],
  [
    "Quantminster Academy",
    "asaffilate01-ship-it/remix-of-market-mind-intelligence-34",
  ],
] as const)
  sources.set(repo, name);
const projects = Array.from(sources).sort((a, b) =>
  a[1].localeCompare(b[1], "en"),
);
const methods = {
  "/api/control-plane/nafsi/connect": "POST",
  "/api/control-plane/nafsi/connect-events": "POST",
  "/api/control-plane/nafsi/events": "POST",
  "/api/control-plane/nafsi/intelligence": "POST",
  "/api/control-plane/nafsi/intelligence-shadow": "POST",
  "/api/control-plane/nafsi/parity": "POST",
  "/api/control-plane/tenant-snapshot": "POST",
  "/api/control-plane/workers/provisioning": "GET / POST",
  "/api/education/v1": "GET / POST",
  "/api/finance/catalogue": "POST",
  "/api/haccora/bridge": "POST",
  "/api/integrations/connect/events": "POST",
  "/api/integrations/events": "POST",
  "/api/integrations/gateway": "POST",
  "/api/integrations/haccora/$connectionId": "POST",
  "/api/integrations/runs/$runId": "GET",
  "/api/integrations/runs/$runId/context": "POST",
  "/api/platform/agent": "POST",
  "/api/platform/business-intelligence": "POST",
  "/api/platform/crm": "POST",
  "/api/platform/delivery": "POST",
  "/api/platform/growth": "POST",
  "/api/platform/intelligence": "POST",
  "/api/platform/order-intake": "POST",
  "/api/platform/ruflo-probe": "POST",
  "/api/platform/runtime": "POST",
  "/api/platform/web-intelligence/worker": "POST",
  "/api/platform/webhooks/drain": "POST",
  "/api/public/feedback": "POST",
  "/api/public/network-expansion": "GET / POST",
  "/api/public/syndriva/search": "GET",
  "/api/public/track/$token": "GET",
  "/api/public/twilio/masked-voice": "POST",
  "/api/public/twilio/order-intake": "POST",
  "/api/public/whatsapp/webhook": "GET / POST",
  "/api/verticals/lessonahead/runtime": "POST",
} satisfies Record<
  Extract<keyof FileRoutesByFullPath, `/api/${string}`>,
  string
>;
const destinations = [
  ["Connector hub", "/app/connector-hub"],
  ["SaaS control plane", "/app/control-plane"],
  ["Tenant factory", "/app/tenant-factory"],
  ["Finance connectors", "/app/finance-connectors"],
] as const;

export function ApiDirectory() {
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const matches = Object.entries(methods).filter(([path, method]) =>
    search
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((word) => (method + " " + path).toLowerCase().includes(word)),
  );
  async function copy(path: string) {
    try {
      await navigator.clipboard.writeText(
        new URL(path, window.location.origin).href,
      );
      setMessage("Copied " + path);
    } catch {
      setMessage("Clipboard unavailable. Select the path to copy it manually.");
    }
  }
  return (
    <section
      className="mb-5 rounded-xl border bg-card p-4"
      aria-label="SaaS tools"
    >
      <nav
        className="flex flex-wrap gap-x-5 text-sm font-medium"
        aria-label="Connection tools"
      >
        {destinations.map(([label, to]) => (
          <Link
            key={to}
            to={to}
            className="inline-flex min-h-11 items-center underline underline-offset-4"
          >
            {label}
          </Link>
        ))}
      </nav>
      <details className="mt-2 border-t">
        <summary className="cursor-pointer py-3 font-semibold">
          SaaS repositories · {projects.length} GitHub links
        </summary>
        <p className="mb-3 text-sm text-muted-foreground">
          Source code requires GitHub access. To check a deployed domain, open
          Tenant factory and choose Branding &amp; domains.
        </p>
        <div className="grid max-h-72 grid-cols-1 overflow-auto sm:grid-cols-2 lg:grid-cols-3">
          {projects.map(([repo, name]) => (
            <a
              className="flex min-h-11 items-center break-words px-1 text-sm font-medium underline underline-offset-4"
              key={repo}
              href={"https://github.com/" + repo}
              target="_blank"
              rel="noopener noreferrer"
            >
              {name} ↗
            </a>
          ))}
        </div>
      </details>
      <details className="mt-2 border-t">
        <summary className="cursor-pointer py-3 font-semibold">
          API directory · {Object.keys(methods).length} routes
        </summary>
        <p className="mb-3 text-sm text-muted-foreground">
          These routes belong to this Omniqora installation. Copying an address
          does not grant access or test a connection. Replace $ parameters on
          your server. Keep credentials out of search.
        </p>
        <label className="text-sm font-medium">
          Find an API
          <input
            type="search"
            autoComplete="off"
            className="mt-1 block min-h-11 w-full rounded-lg border bg-background px-3 text-base"
            placeholder="Search by path or method"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setMessage("");
            }}
          />
        </label>
        <p role="status" className="py-2 text-sm [overflow-wrap:anywhere]">
          {message || matches.length + " matching routes"}
        </p>
        <ul className="max-h-96 divide-y overflow-auto" aria-label="API routes">
          {matches.map(([path, method]) => (
            <li key={path} className="flex flex-wrap items-center gap-2 py-2">
              <span className="w-24 text-xs font-semibold text-muted-foreground">
                {method}
              </span>
              <code className="min-w-0 flex-1 basis-44 select-all text-sm [overflow-wrap:anywhere]">
                {path}
              </code>
              <button
                type="button"
                className="min-h-11 rounded-md border px-3 text-sm font-medium hover:bg-muted"
                aria-label={"Copy URL for " + path}
                onClick={() => void copy(path)}
              >
                Copy URL
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted-foreground">
          For LMS releases, use the private delivery service address assigned to
          your institution with POST /api/education/v2. It runs separately from
          the Omniqora education v1 endpoint.
        </p>
      </details>
    </section>
  );
}
