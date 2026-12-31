// Schedule one ready brief per day. Loading live data is explicit and read-only.
import {
  makeVideoBrief,
  type BriefRow,
} from "../../src/modules/creative/voxentri.ts";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { captions } from "../../src/modules/creative/social-copy.ts";
type Source = BriefRow & { channels: string[]; brand_kit_id: string };
export async function plan(
  folder: string,
  day: string,
  tenant: string,
  kit: string,
  rows: Source[],
) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    throw Error("Check day");
  const used = new Set<string>(),
    seen = new Set<string>(),
    reserved = new Set<string>();
  for (const name of (await readdir(folder)).filter((s) =>
    /^\d{4}-\d\d-\d\d\.json$/.test(s),
  )) {
    const saved = JSON.parse(await readFile(join(folder, name), "utf8"));
    if (
      saved.format !== "voxentri.connect-brief.v1" ||
      saved.source !== "omniqora.ads"
    )
      throw Error("Unrecognised existing brief");
    reserved.add(name);
    used.add(saved.requestId);
    seen.add(saved.objective.trim().toLowerCase());
  }
  const pool = rows.filter(
    (r) =>
      r.tenant_id === tenant &&
      r.brand_kit_id === kit &&
      r.status === "ready" &&
      r.channels.includes("social"),
  );
  let scheduled = 0,
    missing = 0,
    skipped = 0;
  for (let i = 0; i < 7; i++) {
    const date = new Date(Date.parse(day) + i * 86400000)
      .toISOString()
      .slice(0, 10);
    if (reserved.has(date + ".json")) continue;
    let filled = false;
    while (pool.length) {
      const row = pool.shift()!;
      if (used.has(row.id)) continue;
      let b;
      try {
        b = makeVideoBrief(row, tenant, "advert", "English (UK)", "");
      } catch {
        skipped++;
        continue;
      }
      if (
        !b.cta ||
        b.cta.length > 90 ||
        b.title.length > 80 ||
        row.message.length > 170 ||
        captions(row, date).some(
          (c) => c.channel === "X" && c.caption.length > 280,
        ) ||
        seen.has(b.objective.trim().toLowerCase())
      ) {
        skipped++;
        continue;
      }
      await writeFile(
        join(folder, date + ".json"),
        JSON.stringify(b, null, 2),
        { flag: "wx", mode: 0o600 },
      );
      used.add(row.id);
      seen.add(b.objective.trim().toLowerCase());
      scheduled++;
      filled = true;
      break;
    }
    if (!filled) missing++;
  }
  return { scheduled, missing, skipped };
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const {
    SOCIAL_TENANT: tenant,
    SOCIAL_USER_JWT: token,
    SUPABASE_URL: base,
    SUPABASE_ANON_KEY: key,
    SOCIAL_KIT: kit,
  } = process.env;
  if (
    !tenant ||
    !kit ||
    ![tenant, kit].every((v) => /^[0-9a-f-]{36}$/i.test(v)) ||
    !token ||
    !base ||
    !key ||
    !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(base)
  )
    throw Error("Check tenant and author settings");
  async function request(path: string, input?: object) {
    const r = await fetch(new URL("/rest/v1/" + path, base), {
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        apikey: key!,
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      method: input ? "POST" : "GET",
      body: input ? JSON.stringify(input) : undefined,
    });
    if (!r.ok) throw Error("Creative access unavailable");
    return r.json();
  }
  await request("rpc/social_ops", {
    _tenant: tenant,
    _action: "list",
    _input: {},
  });
  const filter = "tenant_id=eq." + tenant;
  const kits = await request(
    "creative_brand_kits?select=id,product_key&" +
      filter +
      "&id=eq." +
      kit +
      "&status=eq.approved",
  );
  if (kits.length !== 1) throw Error("Approved kit required");
  const rows = await request(
    "creative_briefs?select=id,tenant_id,status,objective,audience,message,offer,call_to_action,brand_kit_id,channels,product_key&" +
      filter +
      "&brand_kit_id=eq." +
      kit +
      "&status=eq.ready&order=updated_at.desc,id.asc&limit=200",
  );
  console.log(
    await plan(
      process.argv[2],
      process.argv[3],
      tenant,
      kit,
      rows.filter(
        (r: { product_key: string }) => r.product_key === kits[0].product_key,
      ),
    ),
  );
}
