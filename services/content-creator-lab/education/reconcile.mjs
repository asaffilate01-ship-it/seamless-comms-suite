import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { institutions } from "./connector.mjs";

// Run against exports from one verified tenant and one institution at a time.
// Even a matched receipt is not evidence of local approval or learner access.
export function reconcile(central, inbox, tenant, org) {
  const uuid = (x) =>
    typeof x === "string" &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
  if (
    !uuid(tenant) ||
    !institutions.includes(org) ||
    !central.every((r) => r.tenant_id === tenant) ||
    !inbox.every((r) => r.institution === org)
  )
    throw Error("Unexpected scope");
  const rows = central.filter((r) => r.institution === org);
  for (const r of [...rows, ...inbox]) {
    if (
      !uuid(r.course) ||
      !Number.isSafeInteger(r.revision) ||
      r.revision < 1 ||
      !/^[a-f0-9]{64}$/.test(r.fingerprint)
    )
      throw Error("Invalid snapshot");
  }
  const same = (x, y) => x.course === y.course && x.revision === y.revision;
  const issues = inbox.map((d) => {
    const matches = rows.filter((r) => same(r, d));
    const r = matches[0];
    if (!r)
      return rows.some((r) => r.fingerprint === d.fingerprint)
        ? "Same content with different identity"
        : "No central revision";
    if (
      matches.length !== 1 ||
      inbox.filter((x) => same(x, d) || x.event_id === d.event_id).length !== 1
    )
      return "Ambiguous identity";
    if (d.fingerprint !== r.fingerprint) return "Different content";
    if (
      !uuid(d.event_id) ||
      r.event_id !== d.event_id ||
      r.independent !== true
    )
      return "No matching independent release";
    if (r.acknowledged !== true) return "Receipt missing";
    if (d.state !== "pending_local_review") return "Check local state";
    return "Receipt matched, local review pending";
  });
  return {
    institution: org,
    issues,
    centralRevisions: rows.length,
    unmatchedReleases: rows.filter(
      (r) =>
        r.event_id &&
        !inbox.some((d) => same(r, d) && r.event_id === d.event_id),
    ).length,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [a, b, tenant, org] = process.argv.slice(2);
  const read = (f) => JSON.parse(readFileSync(f, "utf8"));
  console.log(JSON.stringify(reconcile(read(a), read(b), tenant, org)));
}
