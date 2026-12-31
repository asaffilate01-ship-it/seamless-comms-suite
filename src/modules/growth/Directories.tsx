import { useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { StudioBrand } from "./studio.types";
import { candidates, ukAreas } from "./directoryIndex";

const portals: Record<string, string> = {
  "trustpilot.com": "https://business.trustpilot.com/",
  "dentons.net": "https://www.dentons.net/advertise/create/basic",
  "nationwidepages.co.uk": "https://nationwidepages.co.uk/claim-benefits",
  "ukdoorstep.co.uk": "https://ukdoorstep.co.uk/list-your-business/",
  "stader.co.uk": "https://www.stader.co.uk/portal/start.php",
  "districtly.co.uk": "https://www.districtly.co.uk/add-listing/",
  "businessmagnet.co.uk":
    "https://www.businessmagnet.co.uk/manage-account/register",
  "freeindex.co.uk": "https://www.freeindex.co.uk/signup.htm",
};
const fields = {
  name: "Trading name",
  domain: "Website domain",
  phone: "Public phone",
  whatsapp: "WhatsApp (optional)",
  town: "Town only",
  category: "Category",
  description: "Public description",
};
type Profile = Record<keyof typeof fields, string>;
const stages = {
  draft: "Awaiting approval",
  approved: "Approved for 24 hours",
  sending: "Sending · check before retrying",
  submitted: "Submitted",
  verification: "Owner verification needed",
  review: "Awaiting directory review",
  published: "Live page recorded by reviewer",
  stopped: "Stopped",
  uncertain: "Check receipt before retrying",
};
type Job = {
  id: string;
  version: number;
  host: string;
  state: keyof typeof stages;
  profile: Profile;
  mailbox: string;
  receipt: string | null;
  watchEnd?: string;
  notified?: string;
  stale: boolean;
  connected: boolean;
  automatic: boolean;
  expires: string | null;
  history: { action: string; at: string }[];
};
type Rpc = (
  name: string,
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: unknown }>;
const input =
  "mt-1 block w-full min-w-0 min-h-11 rounded-md border bg-background px-3 py-2 text-base font-normal";
const action =
  "inline-flex min-h-11 items-center rounded-md border px-4 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50";
const primary =
  "min-h-11 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50";
const card = "min-w-0 rounded-xl border bg-card p-4 sm:p-5 space-y-4";
const domains = [
  ...new Set([...Object.keys(portals), ...Object.keys(candidates)]),
];
const clean = (v: string) =>
  v
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/$/, "");
export function Directories({
  brand,
  review,
}: {
  brand: StudioBrand;
  review: boolean;
}) {
  if (!review)
    return (
      <p role="status">
        Directory listings and private account details are restricted to owners
        and administrators.
      </p>
    );
  return <Desk brand={brand} />;
}
function Desk({ brand }: { brand: StudioBrand }) {
  const [profile, setProfile] = useState<Profile>({
    name: brand.name,
    domain: "",
    phone: "",
    whatsapp: "",
    town: "",
    category: "",
    description: "",
  });
  const [mailbox, setMailbox] = useState(""),
    [host, setHost] = useState(""),
    [area, setArea] = useState("");
  const [jobs, setJobs] = useState<Job[] | null>(null),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const lock = useRef(false),
    init = useRef(false);
  const choices = domains.filter((h) => !area || candidates[h]?.includes(area));
  const [batch, setBatch] = useState<string[]>([]);
  const names = [...batch, ...(clean(host) ? [clean(host)] : [])];
  const duplicate =
    jobs?.some((j) => names.includes(j.host)) ||
    new Set(names).size !== names.length;
  const [plan, setPlan] = useState<{
    status: string;
    mail?: string[];
    amount?: string;
  }>();
  const [profiles, setProfiles] =
    useState<{ name: string; url: string; matched: boolean }[]>();
  async function connect(op: string) {
    const token = (await supabase.auth.getSession()).data.session?.access_token;
    if (!token) throw Error();
    const r = await fetch("/api/platform/growth?directory=" + op, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        tenant: brand.tenantId,
        brand: brand.id,
        revision: brand.revision,
      }),
    });
    if (!r.ok) throw Error();
    const result = await r.json();
    if (op === "profiles") {
      setProfiles(result.profiles);
      setNotice(
        result.profiles.length
          ? "Check each public page for accurate details and privacy."
          : "No public profiles configured.",
      );
    } else if (op === "status") setPlan(result);
    else if (/^https:\/\/(checkout|billing)\.stripe\.com\//.test(result.url))
      window.location.assign(result.url);
    else throw Error();
  }
  async function run(op: string, data: Record<string, unknown> = {}) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice("Checking permissions and current status…");
    try {
      const rpc = supabase.rpc.bind(supabase) as unknown as Rpc;
      const send = async (
        operation: string,
        payload: Record<string, unknown>,
      ) => {
        const r = await rpc("growth_directory", {
          _tenant: brand.tenantId,
          _brand: brand.id,
          _revision: brand.revision,
          _op: operation,
          _data: payload,
        });
        if (r.error) throw Error();
        return r.data;
      };
      if (op === "checkout" || op === "portal" || op === "profiles") {
        await connect(op);
        return;
      }
      if (op !== "list") await send(op, data);
      const next = await send("list", {});
      if (!Array.isArray(next)) throw Error();
      setJobs(next as Job[]);
      await connect("status").catch(() => setPlan(undefined));
      if (op === "draft" || op === "batch") {
        setHost("");
        setBatch([]);
      }
      setNotice(
        op === "list"
          ? "Listings refreshed."
          : op === "draft" || op === "batch"
            ? "Saved for review. Nothing has been sent."
            : "Status saved. Check the listing history for details.",
      );
    } catch {
      setProfiles(undefined);
      setPlan(undefined);
      setJobs(null);
      setNotice(
        "Could not confirm this action. Refresh before retrying. Check permissions, duplicate domains and the business email.",
      );
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  useEffect(() => {
    if (!init.current) {
      init.current = true;
      void run("list");
    }
  }, []);
  return (
    <section
      className="space-y-5 [overflow-wrap:anywhere]"
      aria-label="Business directories"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Business directories</h2>
          <p className="text-sm text-muted-foreground">
            {brand.name} · Free listings · Town only
          </p>
        </div>
        <button
          type="button"
          className={action}
          disabled={busy}
          onClick={() => void run("list")}
        >
          Refresh
        </button>
      </header>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span>
          Directory automation · {plan?.status ?? "Connection unavailable"}{" "}
          {plan?.amount}
        </span>
        {plan && (
          <button
            type="button"
            className={action}
            disabled={busy}
            onClick={() => void run("profiles")}
          >
            Check existing profiles
          </button>
        )}
        {profiles?.map((p) => (
          <a
            key={p.name}
            href={p.url}
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            {p.name} · {p.matched ? "Business match" : "Review required"}
          </a>
        ))}
        {plan?.status === "Available" && (
          <button
            type="button"
            disabled={busy}
            className={action}
            onClick={() => void run("checkout")}
          >
            Review subscription
          </button>
        )}
        {(plan?.status === "Subscribed" ||
          plan?.status === "Payment review") && (
          <button
            type="button"
            disabled={busy}
            className={action}
            onClick={() => void run("portal")}
          >
            Manage subscription
          </button>
        )}
      </div>
      <p role="status" aria-live="polite" className="text-sm">
        {notice}
      </p>
      {jobs && (
        <div className="grid min-w-0 items-start gap-5 xl:grid-cols-2">
          <form
            className={card}
            onSubmit={(e) => {
              e.preventDefault();
              if (!names.length) return;
              void run(names.length > 1 ? "batch" : "draft", {
                ...(names.length > 1 ? { hosts: names } : { host: names[0] }),
                mailbox: mailbox.trim().toLowerCase(),
                profile: {
                  ...profile,
                  domain: clean(profile.domain),
                  phone: profile.phone.replace(/[ ()-]/g, ""),
                  whatsapp: profile.whatsapp.replace(/[ ()-]/g, ""),
                },
              });
            }}
          >
            <h3 className="font-semibold">Public business details</h3>
            <p className="text-sm text-muted-foreground">
              Omit street addresses, postcodes, personal details and
              credentials. Reuse the same details across listings.
            </p>
            <fieldset
              disabled={busy}
              className="grid min-w-0 gap-3 sm:grid-cols-2"
            >
              {(Object.keys(fields) as (keyof Profile)[]).map((k) => (
                <label
                  key={k}
                  className={
                    "min-w-0 text-sm font-medium " +
                    (k === "description" ? "sm:col-span-2" : "")
                  }
                >
                  {fields[k]}
                  {k === "description" ? (
                    <textarea
                      required
                      rows={4}
                      minLength={30}
                      maxLength={650}
                      className={input}
                      value={profile[k]}
                      onChange={(e) =>
                        setProfile({ ...profile, [k]: e.target.value })
                      }
                    />
                  ) : (
                    <input
                      required={k !== "whatsapp"}
                      maxLength={120}
                      type={k === "phone" || k === "whatsapp" ? "tel" : "text"}
                      value={profile[k]}
                      className={input}
                      onChange={(e) =>
                        setProfile({ ...profile, [k]: e.target.value })
                      }
                    />
                  )}
                </label>
              ))}
              <label className="sm:col-span-2 text-sm font-medium">
                Private registration email
                <input
                  type="email"
                  required
                  className={input}
                  value={mailbox}
                  onChange={(e) => setMailbox(e.target.value)}
                />
              </label>
            </fieldset>
            <p className="text-sm text-muted-foreground">
              Use a dedicated address on the website domain. It goes only to the
              approved registration service for owner access. Never enter a
              password here.
            </p>
            <label className="block text-sm font-medium">
              Find UK candidates by postcode area
              <select
                className={input}
                value={area}
                onChange={(e) => {
                  setArea(e.target.value);
                  setHost("");
                }}
              >
                <option value="">All areas</option>
                {Object.entries(ukAreas).map(([code, town]) => (
                  <option key={code} value={code}>
                    {code} · {town}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium">
              Directory domain
              <input
                className={input}
                required={!batch.length}
                value={host}
                list="directory-domains"
                placeholder="Type or choose a domain"
                onChange={(e) => setHost(e.target.value)}
              />
            </label>
            <datalist id="directory-domains">
              {choices.map((h) => (
                <option key={h} value={h} />
              ))}
            </datalist>
            <p className="text-sm">
              {duplicate
                ? "Directory already selected or in the queue. Check its history."
                : choices.length +
                  " candidate domains. Check local eligibility, privacy and free access before approval."}
            </p>
            <button
              className={action}
              type="button"
              disabled={busy || !clean(host) || duplicate || batch.length >= 20}
              onClick={() => {
                setBatch(names);
                setHost("");
              }}
            >
              Add another directory
            </button>
            {batch.length > 0 && (
              <div className="space-y-1">
                <p>Selected for review · {batch.length} of 20</p>
                {batch.map((h) => (
                  <button
                    type="button"
                    className={
                      action + " mr-1 max-w-full [overflow-wrap:anywhere]"
                    }
                    key={h}
                    onClick={() => setBatch(batch.filter((v) => v !== h))}
                  >
                    Remove {h}
                  </button>
                ))}
              </div>
            )}
            <button
              className={primary}
              disabled={busy || duplicate || !names.length || names.length > 20}
            >
              {names.length > 1
                ? "Save " + names.length + " drafts"
                : "Save draft"}
            </button>
          </form>
          <div className="min-w-0 space-y-3">
            <h3 className="font-semibold">
              Registration queue · {jobs.length}
            </h3>
            <p className="text-sm text-muted-foreground">
              Only connected, approved partners can submit automatically. Other
              sites need manual registration. A verification email alone does
              not prove publication.
            </p>
            {!jobs.length && (
              <p className={card}>
                Save the first draft to review exactly what will be shared.
              </p>
            )}
            {jobs.map((j) => (
              <article className={card} key={j.id + ":" + j.version}>
                <h4 className="font-semibold">{j.host}</h4>
                <p className="text-sm font-medium">
                  {stages[j.state]}
                  {j.stale ? " · Brand changed" : ""}
                </p>
                {j.state === "draft" && !j.connected && (
                  <p className="text-sm">
                    Manual signup only · No approved connection
                  </p>
                )}
                {j.state === "approved" && (
                  <p className="text-sm">
                    {!j.expires || Date.parse(j.expires) <= Date.now()
                      ? "Permission expired"
                      : j.automatic
                        ? j.connected
                          ? "Queued for partner processing"
                          : "Connection paused"
                        : "Manual signup only"}
                  </p>
                )}
                {j.expires && (
                  <p className="text-sm">
                    Permission ends{" "}
                    {new Date(j.expires).toLocaleString("en-GB")}. Check the
                    directory before resubmitting.
                  </p>
                )}
                <p>
                  {j.profile.name} · {j.profile.category} · {j.profile.town}
                </p>
                <p className="text-sm">
                  {j.profile.domain} · {j.profile.phone}{" "}
                  {j.profile.whatsapp && " · WhatsApp " + j.profile.whatsapp}
                </p>
                <p className="text-sm">{j.profile.description}</p>
                <p className="text-sm">Private owner email · {j.mailbox}</p>
                {j.notified && (
                  <p role="status">
                    Notification received. Check your mailbox with the
                    directory. Verification is still yours to complete.
                  </p>
                )}
                {!j.automatic &&
                  !j.stale &&
                  ["approved", "submitted", "verification", "review"].includes(
                    j.state,
                  ) &&
                  (j.watchEnd && Date.parse(j.watchEnd) > Date.now() ? (
                    <button
                      type="button"
                      disabled={busy}
                      className={action}
                      onClick={() =>
                        void run("revoke", {
                          id: j.id,
                          version: j.version,
                          confirmed: true,
                        })
                      }
                    >
                      Stop notifications · Ends{" "}
                      {new Date(j.watchEnd).toLocaleString()}
                    </button>
                  ) : plan?.mail?.includes(j.host + "|" + j.mailbox) ? (
                    <button
                      type="button"
                      disabled={busy}
                      className={action}
                      onClick={() =>
                        void run("watch", {
                          id: j.id,
                          version: j.version,
                          confirmed: true,
                        })
                      }
                    >
                      Allow a forwarded notification for 24 hours
                    </button>
                  ) : (
                    <p className="text-sm">
                      Owner handles email verification. Forwarding is off.
                    </p>
                  ))}
                {j.receipt && <p>Recorded page · {j.receipt}</p>}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={action}
                    disabled={busy}
                    onClick={() => {
                      setBatch([]);
                      setProfile(j.profile);
                      setMailbox(j.mailbox);
                      setHost("");
                      setNotice(
                        "Business details copied to the form. Choose another directory.",
                      );
                    }}
                  >
                    Reuse details
                  </button>
                  {j.state === "approved" &&
                    !j.automatic &&
                    j.expires &&
                    Date.parse(j.expires) > Date.now() &&
                    !j.stale &&
                    Object.prototype.hasOwnProperty.call(portals, j.host) && (
                      <a
                        className={action}
                        href={portals[j.host]}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open directory
                      </a>
                    )}
                  {j.state !== "published" && j.state !== "stopped" && (
                    <button
                      type="button"
                      className={action}
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm(
                            "Stop further processing? Existing submissions and external accounts will remain.",
                          )
                        )
                          void run("stop", { id: j.id, version: j.version });
                      }}
                    >
                      Stop processing
                    </button>
                  )}
                </div>
                {!j.stale &&
                  [
                    "draft",
                    "approved",
                    "verification",
                    "submitted",
                    "uncertain",
                    "review",
                  ].includes(j.state) && (
                    <form
                      className="space-y-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const form = new FormData(e.currentTarget);
                        const url = form.get("url");
                        void run(
                          j.state === "draft"
                            ? "approve"
                            : j.state === "review"
                              ? "live"
                              : "reported",
                          {
                            id: j.id,
                            version: j.version,
                            confirmed: true,
                            automatic: form.has("automatic"),
                            url,
                          },
                        );
                      }}
                    >
                      {j.state === "draft" && j.connected && (
                        <label className="flex gap-2 text-sm">
                          <input
                            name="automatic"
                            type="checkbox"
                            className="self-start"
                          />
                          Allow this connected partner to submit once and return
                          verification status for up to 24 hours.
                        </label>
                      )}
                      {j.state === "review" && (
                        <label className="block">
                          Public listing URL
                          <input
                            className={input}
                            name="url"
                            required
                            type="url"
                            placeholder={"https://" + j.host + "/…"}
                          />
                        </label>
                      )}
                      <label className="flex gap-2 text-sm">
                        <input
                          className="mt-1 self-start"
                          type="checkbox"
                          required
                        />
                        {j.state === "draft"
                          ? "I represent this business and checked the domain, price (£0), eligibility, duplicate listings and town-only privacy. I approve this exact submission for 24 hours."
                          : j.state === "review"
                            ? "I checked the public page and confirmed that the details and privacy settings are correct."
                            : "I verified the directory’s submission receipt. No additional submission is needed."}
                      </label>
                      <button disabled={busy} className={primary}>
                        {j.state === "draft"
                          ? "Approve listing"
                          : j.state === "review"
                            ? "Record live page"
                            : "Record submission receipt"}
                      </button>
                    </form>
                  )}
                <details className="text-sm">
                  <summary className="cursor-pointer">Activity history</summary>
                  {j.history.map((e, i) => (
                    <p key={i}>
                      {new Date(e.at).toLocaleString("en-GB")} · {e.action}
                    </p>
                  ))}
                </details>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
