import { pathToFileURL } from "node:url";
const size = 25;
const clean = (value) =>
  typeof value === "string"
    ? value
        .replace(/[\x00-\x1f]/g, " ")
        .trim()
        .slice(0, 200)
    : "";

export function qualify(job, payload) {
  const food = job.source === "FSA";
  const records = food ? payload?.establishments : payload?.items;
  if (!Array.isArray(records) || records.length > size)
    throw Error("Unexpected provider response");
  const rows = new Map();
  for (const item of records) {
    const company = clean(food ? item.BusinessName : item.company_name);
    const ref = String(food ? item.FHRSID : item.company_number);
    if (!company || !(food ? /^[1-9]\d{0,14}$/ : /^[A-Z0-9]{8}$/).test(ref))
      continue;
    let reason, score;
    if (food) {
      const kind = clean(item.BusinessType);
      if (
        !/restaurant|cafe|canteen|takeaway|hotel|cater|pub|hospitality|manufacturer|packer/i.test(
          kind,
        )
      )
        continue;
      score = 55;
      reason = "Food establishment · " + kind;
    } else {
      if (
        item.company_status !== "active" ||
        !["ltd", "plc", "llp"].includes(item.company_type) ||
        !Array.isArray(item.sic_codes) ||
        !item.sic_codes.includes(job.sic)
      )
        continue;
      score = 70;
      reason =
        "Active " + item.company_type.toUpperCase() + " · SIC " + job.sic;
    }
    const locality = food
      ? [item.AddressLine2, item.AddressLine3, item.AddressLine4, item.PostCode]
      : [
          item.registered_office_address?.locality,
          item.registered_office_address?.postal_code,
        ];
    const norm = (v) => clean(v).toLowerCase().replace(/\s+/g, "");
    if (locality.some((v) => norm(v) === norm(job.area))) {
      score += 20;
      reason += " · exact locality or postcode";
    }
    rows.set(ref, { ref, company, reason, score });
  }
  return { rows: [...rows.values()], more: records.length === size };
}

export async function research(job, key, request = fetch) {
  const food = job.source === "FSA";
  if (!food && job.source !== "CH") throw Error("Unsupported source");
  if (!food && !key) return { fault: "configuration" };
  const url = new URL(
    food
      ? "https://api.ratings.food.gov.uk/Establishments"
      : "https://api.company-information.service.gov.uk/advanced-search/companies",
  );
  url.search = new URLSearchParams(
    food
      ? {
          address: job.area,
          pageNumber: String(job.page + 1),
          pageSize: String(size),
        }
      : {
          location: job.area,
          company_status: "active",
          sic_codes: job.sic,
          size: String(size),
          start_index: String(job.page * size),
        },
  ).toString();
  const headers = {
    Accept: "application/json",
    ...(food
      ? { "x-api-version": "2" }
      : {
          Authorization: "Basic " + Buffer.from(key + ":").toString("base64"),
        }),
  };
  const response = await request(url, {
    headers,
    signal: AbortSignal.timeout(12000),
    redirect: "error",
  });
  if (!response.ok) throw Error("Provider unavailable");
  return qualify(job, await response.json());
}

export async function tick(rpc, key, request = fetch) {
  const job = await rpc(null, null);
  if (!job) return "idle";
  let batch;
  try {
    batch = await research(job, key, request);
  } catch {
    batch = { fault: "provider" };
  }
  return (await rpc(job.ticket, batch)) ?? "discarded";
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const {
    SUPABASE_URL: base,
    SUPABASE_SERVICE_ROLE_KEY: secret,
    GROWTH_TENANT_ID: tenant,
    COMPANIES_HOUSE_KEY: key,
  } = process.env;
  try {
    if (
      !secret ||
      !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(base ?? "") ||
      !tenant
    )
      throw Error();
    const rpc = async (ticket, batch) => {
      const response = await fetch(
        new URL("/rest/v1/rpc/growth_research_worker", base),
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(12000),
          headers: {
            apikey: secret,
            Authorization: "Bearer " + secret,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            _tenant: tenant,
            _ticket: ticket,
            _batch: batch,
          }),
        },
      );
      if (!response.ok) throw Error();
      return response.json();
    };
    console.log(await tick(rpc, key));
  } catch {
    console.error(
      "Research queue unavailable. Check server configuration and migration.",
    );
    process.exitCode = 1;
  }
}
