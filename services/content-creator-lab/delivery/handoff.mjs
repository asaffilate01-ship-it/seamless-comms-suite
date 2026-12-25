// Rebuild on every request. Never enqueue an external instruction from a stale review.
import { createHash } from "node:crypto";
import { requireValue as check } from "../portability/records.mjs";

export function reviewBatch(config, actor, accounts) {
  check(actor.mfa === true && actor.org === config.org &&
    actor.tenant === config.tenant && ["director", "finance"].includes(actor.role));
  const tasks = [];
  for (const [run, cfg] of Object.entries(config.runs)) {
    if (cfg.staff[actor.role] !== actor.id) continue;
    const { fees, timesheets, currency, revision } = accounts.view(run, actor);
    const add = (kind, reference, minor, details = {}) => {
      const item = { run, revision, kind, reference, currency, minor, ...details };
      const id = createHash("sha256")
        .update(JSON.stringify([actor.org, actor.tenant, cfg.registration, item]))
        .digest("hex");
      tasks.push({ id, ...item });
    };
    for (const f of fees) {
      if (!f.balance || f.dispute || f.arrangement) continue;
      if (f.payer === "learner") {
        if (f.reminder) add("Review reminder", f.reference, f.balance, { date: f.due });
        if (f.eligible && !f.blocked)
          add("Director review", f.reference, f.balance, { date: f.due });
        if (f.next === "Verify personal liability")
          add("Verify liability", f.reference, f.balance);
        continue;
      }
      if (!f.contact) add("Verify contract", f.reference, f.balance);
      else if (!f.claim) add("Check claim evidence", f.reference, f.balance,
        { date: f.claimBy, contact: f.contact });
      else if (f.next === "Follow up with funder")
        add("Review funder follow-up", f.reference, f.balance,
          { date: f.due, contact: f.contact });
    }
    for (const line of timesheets) {
      if (!line.approved) continue;
      const terms = config.staffTerms?.[cfg.staff.tutor];
      const valid = verifiedPay(terms, currency, line);
      add(valid ? "Review teaching pay" : "Verify teaching terms",
        "Lesson " + line.lesson, valid ? line.minor : null, { minutes: line.minutes });
    }
  }
  return { reviewOnly: true, tasks: tasks.sort((a, b) =>
    (a.date || "9999").localeCompare(b.date || "9999") || a.id.localeCompare(b.id)) };
}

export function verifiedPay(terms, currency, line) {
  return terms?.verified === true && terms.currency === currency &&
    terms.contract === line.contract && Number.isSafeInteger(terms.hourlyMinor) &&
    terms.hourlyMinor > 0 && terms.hourlyMinor <= 1000000000 &&
    line.minor === Math.round(terms.hourlyMinor * line.minutes / 60);
}
