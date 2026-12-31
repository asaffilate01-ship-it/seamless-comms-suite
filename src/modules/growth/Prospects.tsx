import { useServerFn } from "@tanstack/react-start";
import { researchAudience } from "./audience.functions";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { StudioBrand, StudioCampaign } from "./studio.types";

const options = [
  ["hospitality", "56101", "Haccora · Licensed restaurants"],
  ["hospitality", "56103", "Haccora · Takeaways"],
  ["garages", "45200", "MotoResQ · Garages and mobile mechanics"],
  ["garages", "52219", "MotoResQ · Transport support, check recovery services"],
  ["fleet", "49410", "MotoResQ · Road freight operators"],
  ["venues", "55100", "EventPlanr · Hotels, check venue facilities"],
  ["suppliers", "56210", "EventPlanr · Event caterers"],
  ["suppliers", "74202", "EventPlanr · Specialist photographers"],
  ["custom", "", "Other business · Choose a UK industry code"],
];
function suggest(text: string) {
  if (/motoresq|garage|mechanic/i.test(text))
    return /fleet/i.test(text) ? 4 : 2;
  if (/eventplanr|venue|wedding/i.test(text))
    return /cater/i.test(text) ? 6 : 5;
  if (/haccora|restaurant|hospitality/i.test(text)) return 0;
  return 8;
}
type Plan = {
  id: string;
  site: string;
  segment: string;
  sic: string;
  area: string;
  source: string;
  state: string;
  fault: string | null;
  page: number;
  stale: boolean;
  last_run: string | null;
  results: {
    ref: string;
    company: string;
    score: number;
    reason: string;
    stage: string;
  }[];
};
type Rpc = (
  name: string,
  args: Record<string, unknown>,
) => PromiseLike<{ error: unknown; data: unknown }>;
const field =
  "mt-1 block min-h-11 w-full min-w-0 rounded-md border bg-background px-3 text-sm";
const button =
  "min-h-11 rounded-md border px-4 text-sm font-medium hover:bg-accent disabled:opacity-50";
export function Prospects({
  brand,
  campaign,
  review,
}: {
  brand: StudioBrand;
  campaign: StudioCampaign;
  review: boolean;
}) {
  const checkSite = useServerFn(researchAudience);
  const [hint, setHint] = useState("");
  async function inspect() {
    setBusy(true);
    setHint("Reading website…");
    try {
      const { summary, code } = await checkSite({
        data: { domain: site, tenantId: brand.tenantId },
      });
      const match = options.findIndex((o) => o[1] === code);
      setIndex(code ? (match < 0 ? 8 : match) : suggest(summary + " " + site));
      setCustom(code);
      setFood(false);
      setHint(
        (code ? "AI suggestion · verify SIC " + code : "Keyword suggestion") +
          " — " +
          summary,
      );
    } catch {
      setHint("Check the approved domain or select an audience manually.");
    } finally {
      setBusy(false);
    }
  }
  const [site, setSite] = useState(""),
    [area, setArea] = useState(""),
    [index, setIndex] = useState(() =>
      suggest(brand.name + " " + brand.audience),
    ),
    [custom, setCustom] = useState(""),
    [food, setFood] = useState(false);
  const [plans, setPlans] = useState<Plan[]>([]),
    [status, setStatus] = useState("Loading research…"),
    [busy, setBusy] = useState(true),
    [loaded, setLoaded] = useState(false);
  const [segment, sic] = options[index];
  const source = food && segment === "hospitality" ? "FSA" : "CH";
  async function run(action: string, params: Record<string, string> = {}) {
    setBusy(true);
    setStatus("Updating research…");
    try {
      const { data, error } = await (supabase.rpc as unknown as Rpc)(
        "growth_research",
        {
          _tenant: brand.tenantId,
          _brand: brand.id,
          _campaign: campaign.id,
          _action: action,
          _data: {
            ...params,
            brandRev: brand.revision,
            campaignRev: campaign.revision,
          },
        },
      );
      if (error || !Array.isArray(data)) throw Error();
      setPlans(data);
      setLoaded(true);
      setStatus(
        data.length
          ? data.length +
              " searches · " +
              data.reduce((n, p) => n + p.results.length, 0) +
              " results"
          : "No searches for this campaign yet.",
      );
    } catch {
      setLoaded(false);
      setPlans([]);
      setStatus(
        "Research unavailable. Refresh saved work and check access or database setup.",
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void run("list");
  }, [brand.id, campaign.id, brand.revision, campaign.revision]);
  return (
    <section className="min-w-0 space-y-5 [overflow-wrap:anywhere]">
      <header className="space-y-2">
        <p className="text-sm font-medium text-primary">
          Prospect research · UK
        </p>
        <h2 className="text-xl font-semibold">
          {brand.name} / {campaign.title}
        </h2>
        <p>{brand.audience}</p>
        <p className="text-sm text-muted-foreground">{campaign.objective}</p>
        <p className="text-sm">
          Research only. Approval queues up to 250 source records. No messages
          are sent.
        </p>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span role="status">{status}</span>
        <button className={button} disabled={busy} onClick={() => run("list")}>
          Refresh results
        </button>
      </div>
      {review && loaded ? (
        <form
          className="grid min-w-0 gap-4 rounded-xl border bg-card p-4 md:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            let host;
            try {
              const url = new URL(
                site.includes("://") ? site : "https://" + site,
              );
              if (
                url.protocol !== "https:" ||
                url.username ||
                url.password ||
                url.port ||
                !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(url.hostname)
              )
                throw Error();
              host = url.origin;
            } catch {
              setStatus("Enter a valid HTTPS business domain.");
              return;
            }
            void run("draft", {
              site: host,
              area: area.trim(),
              segment,
              sic: sic || custom,
              source,
            });
          }}
        >
          <label className="min-w-0">
            Your SaaS website
            <input
              required
              className={field}
              disabled={busy}
              value={site}
              placeholder="example.co.uk"
              onChange={(e) => {
                setSite(e.target.value);
                setHint("");
                setCustom("");
                setIndex(suggest(e.target.value));
                setFood(false);
              }}
            />
            <small>Review the suggested audience before saving.</small>
          </label>
          <label className="min-w-0">
            Town or postcode
            <input
              className={field}
              required
              minLength={2}
              maxLength={80}
              value={area}
              onChange={(e) => setArea(e.target.value)}
            />
          </label>
          <div className="md:col-span-2">
            <button
              type="button"
              disabled={!site || busy}
              className={button}
              onClick={inspect}
            >
              Analyse approved website
            </button>
            <p role="status" className="mt-2 text-sm">
              {hint}
            </p>
          </div>
          <label className="min-w-0">
            Target audience
            <select
              className={field}
              value={index}
              onChange={(e) => {
                setIndex(Number(e.target.value));
                setFood(false);
              }}
            >
              {options.map((o, i) => (
                <option key={i} value={i}>
                  {o[2]}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0">
            Directory
            <select
              className={field}
              value={source}
              onChange={(e) => setFood(e.target.value === "FSA")}
            >
              <option value="CH">
                Companies House · {sic || "Custom SIC"}
              </option>
              {segment === "hospitality" && (
                <option value="FSA">FSA · All food service categories</option>
              )}
            </select>
          </label>
          {!sic && (
            <label>
              UK SIC code
              <input
                className={field}
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                required
                pattern="[0-9]{5}"
              />
            </label>
          )}
          <button
            disabled={busy}
            className="min-h-11 rounded-md bg-primary px-4 text-primary-foreground disabled:opacity-50"
          >
            Save draft search
          </button>
        </form>
      ) : (
        !review && <p>Only reviewers can create searches or change results.</p>
      )}
      {plans.map((p) => (
        <article key={p.id} className="space-y-3 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">
              {p.area} ·{" "}
              {p.source === "CH"
                ? "Companies House / SIC " + p.sic
                : "Food Standards Agency / hospitality"}
            </h3>
            <strong className="text-sm text-primary">
              {p.stale
                ? "Brief changed · create a new search"
                : p.state === "active" && !p.page
                  ? "Queued"
                  : p.state}
            </strong>
          </div>
          <p className="text-sm">
            {p.site} · {p.segment} · {p.page} pages processed ·{" "}
            {p.results.filter((r) => r.stage === "shortlist").length}{" "}
            shortlisted
          </p>
          {p.last_run && (
            <p className="text-sm">
              Last results received{" "}
              {new Date(p.last_run).toLocaleString("en-GB")}
            </p>
          )}
          {p.state === "active" && (
            <p className="text-sm">
              {p.fault === "configuration"
                ? "Companies House key required."
                : p.fault
                  ? "Directory request failed. The worker can retry after one hour."
                  : "Requires a running research worker. Refresh to check progress."}
            </p>
          )}
          {review && p.state === "active" && (
            <button
              disabled={busy}
              className={button}
              onClick={() => run("pause", { id: p.id })}
            >
              Pause research
            </button>
          )}
          {review && !p.stale && ["draft", "paused"].includes(p.state) && (
            <button
              disabled={busy}
              className={button}
              onClick={() => run("approve", { id: p.id })}
            >
              Approve audience and queue research
            </button>
          )}
          {p.results.map((r) => (
            <div key={r.ref} className="space-y-2 border-t pt-3">
              <div className="flex flex-wrap justify-between gap-2">
                <a
                  className="font-medium underline"
                  target="_blank"
                  rel="noreferrer"
                  href={
                    (p.source === "CH"
                      ? "https://find-and-update.company-information.service.gov.uk/company/"
                      : "https://ratings.food.gov.uk/business/") + r.ref
                  }
                >
                  {r.company} ↗
                </a>
                <span>
                  {r.score}/100 fit · {r.stage}
                </span>
              </div>
              <p className="text-sm text-muted-foreground">{r.reason}</p>
              {review && (
                <div className="flex flex-wrap gap-2">
                  {["shortlist", "dismiss", "new"]
                    .filter((x) => x !== r.stage)
                    .map((x) => (
                      <button
                        key={x}
                        className={button}
                        disabled={busy}
                        onClick={() => run(x, { id: p.id, ref: r.ref })}
                      >
                        {x === "new"
                          ? "Reset"
                          : x === "dismiss"
                            ? "Dismiss"
                            : "Shortlist"}
                      </button>
                    ))}
                </div>
              )}
            </div>
          ))}
        </article>
      ))}
      <p className="text-sm text-muted-foreground">
        Check trading location and services before relying on a match. Scores
        reflect directory evidence only. Contains public sector information
        licensed under the Open Government Licence v3.0. Food data supplied by
        the Food Standards Agency.
      </p>
    </section>
  );
}
