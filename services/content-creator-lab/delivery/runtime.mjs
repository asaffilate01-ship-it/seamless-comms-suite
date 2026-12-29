import { readFileSync, realpathSync, lstatSync } from "node:fs";
import { dirname, basename, join } from "node:path";
import { institutions } from "../education/connector.mjs";

// Refuse temporary storage on Render. Never put a credential or roster in an error.
export function runtime(e, mounts = () => readFileSync("/proc/self/mountinfo", "utf8")) {
  const get = (name, fallback) => {
    try {
      return e[name] === undefined ? fallback : JSON.parse(e[name]);
    } catch {
      throw Error("Invalid JSON in " + name);
    }
  };
  const hosted = e.RENDER === "true";
  const path = e.EDU_DB;
  const key = e.SUPABASE_PUBLISHABLE_KEY || e.SUPABASE_ANON_KEY;
  if (!institutions.includes(e.EDU_ORG) || !/^https:\/\/[a-z0-9.-]+$/.test(e.SUPABASE_URL) ||
      !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key) || !path?.startsWith("/"))
    throw Error("Check institution, auth origin, publishable key and database path");
  const runs = get("EDU_RUNS");
  if (!runs || Array.isArray(runs) || typeof runs !== "object" || !Object.keys(runs).length)
    throw Error("An assigned roster is required");
  if (hosted || e.EDU_DATA_DIR) {
    const root = e.EDU_DATA_DIR;
    if (!root || root === "/" || dirname(path) !== root || realpathSync(root) !== root ||
        path !== join(root,basename(path)) || !/^[A-Za-z0-9_-]+\.(sqlite|db)$/.test(basename(path)))
      throw Error("Database must be a direct file on the dedicated data volume");
    if (hosted && !mounts().split("\n").some(line=>line.split(" ")[4]===root))
      throw Error("Persistent disk is not mounted");
    if (lstatSync(path,{throwIfNoEntry:false})?.isFile() === false)
      throw Error("Invalid database file");
    if (!lstatSync(path,{throwIfNoEntry:false}) && e.EDU_INITIALISE !== "true")
      throw Error("Database missing. Confirm first use before initialising.");
  }
  const labOrigins=get("EDU_LAB_ORIGINS",[]);
  if(!Array.isArray(labOrigins)||labOrigins.some(x=>typeof x!=="string"||!/^https:\/\/[a-z0-9.-]+$/.test(x)||new URL(x).origin!==x))
    throw Error("Invalid lab origin");
  const planning = get("EDU_PLANNING", hosted ? {} : undefined);
  if (planning !== undefined && (!planning || Array.isArray(planning) || typeof planning !== "object"))
    throw Error("Invalid planning configuration");
  const sync=get("EDU_APPROVAL_SYNC",undefined);
  if(e.EDU_APPROVAL_SYNC!==undefined && (hosted || e.EDU_BIND_ALL==="true" || !sync ||
    !Array.isArray(sync.bindings)||!sync.receiver||!sync.studio||sync.receiver===sync.studio))
    throw Error("Use distinct local approval sources and verified gateway bindings");
  if(e.EDU_STAFF_CONFIG!==undefined&&(!e.EDU_STAFF_CONFIG.startsWith("/")||
    !/^[a-zA-Z0-9._-]{1,64}$/.test(e.EDU_STAFF_BUILD??"")||hosted||e.EDU_BIND_ALL==="true"))
    throw Error("Staff verification requires a private local configuration and a build reference");
  return {
    videoDir:e.EDU_VIDEO_DIR,
    staffConfig:e.EDU_STAFF_CONFIG,staffBuild:e.EDU_STAFF_BUILD,
    timetableKey:e.EDU_UNIPATHWAY_TIMETABLE_KEY,
    sync,
    requireRelease: Boolean(e.EDU_UNIPATHWAY_TIMETABLE_KEY)||Boolean(e.EDU_STAFF_CONFIG)||Boolean(sync) || hosted || e.EDU_BIND_ALL==="true" || Boolean(e.EDU_RELEASE_DIR)||Boolean(e.EDU_VIDEO_DIR),
    releaseDir: hosted ? join(e.EDU_DATA_DIR,"releases") : e.EDU_RELEASE_DIR,
    studioTenant:e.EDU_STUDIO_TENANT, origin:e.EDU_PORTAL_ORIGIN, service:e.EDU_SERVICE_ORIGIN || (hosted ? e.RENDER_EXTERNAL_URL : undefined),
    org:e.EDU_ORG, tenant:e.EDU_TENANT, auth:e.SUPABASE_URL, publicKey:key, path, runs, planning, labOrigins,
    faDraft:e.EDU_FA_FILE ? {...JSON.parse(readFileSync(e.EDU_FA_FILE,"utf8")),
      checks:e.EDU_FA_CHECKS?JSON.parse(readFileSync(e.EDU_FA_CHECKS,"utf8")):undefined} : undefined,
    ...Object.fromEntries(["contracts","receipts","staffTerms","assets","connection","mailIndex","recordingOrigins"]
      .map(k=>[k,get("EDU_"+k.toUpperCase(),null)])),
  };
}
