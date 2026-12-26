import { requireValue as check } from "../portability/records.mjs";
const ref = (v) => typeof v === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(v);
function scoped(item, config, id) {
  return (
    item?.verified === true &&
    item.org === config.org &&
    item.tenant === config.tenant &&
    item.run === id &&
    ref(item.evidence) &&
    Date.parse(item.expires) > Date.now()
  );
}
export function resources(config, id, actor, view, access) {
  if (!["learner", "tutor"].includes(actor.role)) return [];
  const r = config.runs[id];
  const links = [];
  for (const slot of view?.sessions ?? []) {
    const entry = r.classroom?.[slot.lesson];
    if (
      !scoped(entry, config, id) ||
      entry.registration !== r.registration ||
      entry.start !== slot.start ||
      entry.lesson !== slot.lesson ||
      (entry.room !== undefined && entry.room !== slot.room) ||
      (slot.moveRevision!==undefined && (entry.room!==slot.room || entry.moveRevision!==slot.moveRevision))
    )
      continue;
    if (actor.role === "learner" && !access(id, actor, slot.lesson - 1))
      continue;
    // A lab gateway must authenticate the user again. Never issue cloud
    // keys or signed links through the desk. Only an operator can bind a lab.
    const lab=entry.labs?.[actor.role]??entry.lab;
    if (lab && scoped(lab,config,id) && lab.registration===r.registration &&
        lab.moveRevision===slot.moveRevision && lab.start===slot.start && lab.lesson===slot.lesson && lab.room===slot.room &&
        lab.user===actor.id && lab.role===actor.role && lab.active===true &&
        ["classroom","live"].includes(slot.mode) &&
        Date.now()>=slot.start && Date.now()<slot.finish &&
        Array.isArray(config.labOrigins) && ref(lab.workspace)) {
      try {
        const url=new URL(lab.origin);
        if(url.protocol==="https:" && lab.origin===url.origin && !url.port &&
          config.labOrigins.includes(url.origin))
          links.push({lesson:slot.lesson,kind:"lab",url:url.origin+"/labs/"+lab.workspace});
      } catch { /* An invalid lab does not hide valid classroom resources. */ }
    }
    for (const kind of ["live", "recording"]) {
      try {
        const url = new URL(entry[kind]);
        if (
          url.protocol !== "https:" ||
          url.username ||
          url.password ||
          url.hash ||
          url.port
        )
          continue;
        if (kind === "live") {
          if (
            slot.mode !== "live" ||
            Date.now() < slot.start - 900000 ||
            Date.now() >= slot.finish ||
            !["teams.microsoft.com", "teams.cloud.microsoft"].includes(
              url.hostname,
            ) ||
            !/^\/(?:l\/meetup-join|meet)\//.test(url.pathname)
          )
            continue;
        } else {
          if (
            Date.now() < slot.finish ||
            entry.release !== true ||
            !ref(entry.consent) ||
            !ref(entry.captions) ||
            !Array.isArray(config.recordingOrigins) ||
            !config.recordingOrigins.includes(url.origin) ||
            url.search
          )
            continue;
        }
        links.push({ lesson: slot.lesson, kind, url: url.href });
      } catch {
        continue;
      }
    }
  }
  return links;
}
export function reviewed(config, id, view) {
  const run = config.runs[id];
  if (run.requireEQA !== true) return true;
  const evidence = run.externalReview;
  return (
    scoped(evidence, config, id) &&
    evidence.status === "confirmed" &&
    evidence.registration === run.registration &&
    view?.phase === "decision" &&
    view.revision === evidence.revision &&
    ref(evidence.reviewer) &&
    !Object.values(run.staff).includes(evidence.reviewer)
  );
}
export function examWindow(cfg, now) {
  const window = cfg.examWindow;
  if (window === undefined) return;
  const duration = ((cfg.examMinutes ?? 30) + (cfg.extraMinutes ?? 0)) * 60000;
  check(
    window?.approved === true &&
      ref(window.evidence) &&
      Number.isSafeInteger(duration) &&
      duration > 0 &&
      Date.parse(window.opens) <= now &&
      Date.parse(window.closes) >= now + duration,
  );
}
export function commissioning(config, view) {
  const issues = [];
  if (
    config.connection?.enabled !== true ||
    typeof config.connection.key !== "string" ||
    !/^[a-f0-9]{64}$/.test(config.connection.key) ||
    new Set(config.connection.key).size < 2 ||
    !(Date.parse(config.connection.expires) > Date.now())
  )
    issues.push("LMS exchange inactive or expired");
  for (const [id, r] of Object.entries(config.runs)) {
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(r.exchange?.course) ||
        !Number.isSafeInteger(r.exchange?.revision) || r.exchange.revision < 1)
      issues.push("Course release binding missing or invalid");
    if (!ref(r.mailbox)) issues.push("Mailbox reference missing");
    const terms = config.staffTerms?.[r.staff.tutor];
    if (terms?.verified !== true || !ref(terms.contract) ||
        !Number.isSafeInteger(terms.hourlyMinor) || terms.hourlyMinor < 1 ||
        terms.hourlyMinor > 1000000000 ||
        terms.currency !== ({ UK: "GBP", DE: "EUR", PK: "PKR" })[r.market])
      issues.push("Teaching terms unverified");
    if (r.requireEQA === true && !reviewed(config, id, view))
      issues.push("External review evidence pending");
  }
  return {
    programmes: Object.keys(config.runs).length,
    issues: [...new Set(issues)],
  };
}
