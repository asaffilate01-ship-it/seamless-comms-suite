import { requireValue as check } from "../portability/records.mjs";
// Teams record references to evidence held in their authorised system.
// These roles may request and independently verify a task, respectively.
// These checks record references, never specialist records or approval rights.
export const specialist = {
  apprenticeReview: ["Apprenticeship progress review","tutor","registrar","skillfinch"],
  destinationReview: ["University pathway evidence","registrar","director","unipathway"],
  fundingPlan: ["Förderung und Teilnahme prüfen","finance","director","traindirekt"],
  simulatorDebrief: ["Simulator attempt and instructor debrief","tutor","assessor","dispatchdeck"],
  practicalLog: ["Supervised aviation training log","assessor","moderator","aviation"],
  paperPortfolio: ["Paper portfolio and risk reflection","tutor","assessor","quantminster"],
  topicReview: ["Topic misconceptions and intervention","tutor","registrar","stemcoach"],
  guardianLink: ["Guardian linkage evidence","registrar","director","ilmvero"],
  creditTransfer: ["Credit transfer evidence","assessor","moderator","aldermere"],
  coverReview: ["Substitute tutor handover","tutor","registrar","lessonahead"],
};
const allowed=(kind,org)=>!Object.hasOwn(specialist,kind)||specialist[kind][3]===org;
const rules = {
  ...specialist,
  labAccess: ["Lab access and isolation rehearsal", "tutor", "director"],
  recordingReview: ["Recording consent and captions", "tutor", "registrar"],
  employerAgreement: ["Employer agreement and support plan", "registrar", "director"],
  equipment: ["Touch display, audio and classroom check", "tutor", "registrar"],
  teachingCover: ["Cover tutor and handover evidence", "registrar", "director"],
  coaching: ["Learning support", "tutor", "registrar"],
  placement: ["Placement supervision", "registrar", "director"],
  funding: ["Funding evidence", "finance", "director"],
  employer: ["Employer review", "tutor", "registrar"],
  prior: ["Prior learning", "assessor", "moderator"],
  quality: ["Quality sampling", "moderator", "director"],
  adjustment: ["Exam arrangements", "registrar", "assessor"],
  staffing: ["Tutor eligibility", "registrar", "director"],
  competence: ["Practical observation", "assessor", "moderator"],
  renewal: ["Workforce renewal", "registrar", "director"],
  transfer: ["Transfer review", "registrar", "director"],
  refund: ["Refund reconciliation", "finance", "director"],
};
const reference = (x) =>
  typeof x === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(x);
const date = (x) =>
  typeof x === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(x) &&
  Number.isFinite(Date.parse(x)) &&
  new Date(x).toISOString().slice(0, 10) === x;
const active = (x) => !x.closed;
export function desk(s, role, today, org) {
  const available = Object.entries(rules)
    .filter(([kind, r]) => allowed(kind,org) && r[1] === role)
    .map(([kind, [title]]) => ({ kind, title }));
  const actions = (s.casework ?? [])
    .filter((x) => allowed(x.kind,org) && (role === "director" || rules[x.kind].slice(1,3).includes(role)))
    .map((x) => ({
      ...x,
      title: rules[x.kind][0],
      owner: rules[x.kind][2],
      overdue: active(x) && x.due < today,
    }));
  const threads = ["reviewer", "author"].includes(role)
    ? (s.threads ?? [])
    : undefined;
  return { available, actions, threads };
}
export function change(s, actor, action, p, today, view, request) {
  const role = actor.role;
  check(reference(p.evidence));
  if (action === "openAction") {
    check(
      typeof p.kind === "string" && Object.hasOwn(rules, p.kind) && allowed(p.kind,actor.org) &&
        role === rules[p.kind][1] &&
        date(p.date) &&
        p.date >= today,
    );
    if(p.kind==="competence")check(Number.isInteger(p.lesson)&&p.lesson>=1&&p.lesson<=view?.lessons&&["studying","assessing","decision","closed"].includes(view.phase));
    const list = (s.casework ??= []);
    check(!list.some((x) => x.evidence === p.evidence) && list.length < 1000);
    list.push({
      id: request,
      kind: p.kind,
      ...(p.kind==="competence"?{lesson:p.lesson}:{}),
      due: p.date,
      evidence: p.evidence,
      reason: p.reason,
      opened: today,
      by: actor.id,
    });
  } else if (action === "checkAction") {
    const x = s.casework?.find((item) => item.id === p.item);
    check(
      x &&
        active(x) && allowed(x.kind,actor.org) &&
        rules[x.kind][2] === role &&
        x.by !== actor.id &&
        x.evidence !== p.evidence,
    );
    x.closed = {
      date: today,
      by: actor.id,
      evidence: p.evidence,
      reason: p.reason,
    };
  } else {
    check(view?.phase === "draft" && p.edition === view.revision);
    const threads = (s.threads ??= []);
    if (action === "commentSlide") {
      check(
        role === "reviewer" &&
          threads.length < 500 &&
          Number.isInteger(p.lesson) &&
          p.lesson >= 1 &&
          p.lesson <= view.lessons &&
          Number.isInteger(p.slide) &&
          p.slide >= 1 &&
          p.slide <= view.slideCount,
      );
      threads.push({
        id: request,
        lesson: p.lesson,
        slide: p.slide,
        edition: p.edition,
        reason: p.reason,
        evidence: p.evidence,
        replies: [],
      });
    } else {
      const x = threads.find((t) => t.id === p.item);
      check(x && !x.closed);
      const record = {
        reason: p.reason,
        evidence: p.evidence,
        edition: p.edition,
      };
      if (action === "replySlide") {
        check(role === "author" && x.replies.length < 50);
        x.replies.push(record);
      } else {
        check(
          action === "resolveSlide" &&
            role === "reviewer" &&
            x.replies.at(-1)?.edition === p.edition,
        );
        x.closed = record;
      }
    }
  }
}
export function centreReport(entries) {
  const totals = {
    runs: entries.length,
    open: 0,
    overdue: 0,
    attended: 0,
    planned: 0,
    completed: 0,
  };
  const matrix = [],
    income = new Map();
  for (const { id, academic, office } of entries) {
    totals.attended += academic?.completed ?? 0;
    totals.planned += academic?.sessions?.length ?? 0;
    if (office.graduation) totals.completed++;
    for (const a of office.actions) {
      if (!a.closed) totals.open++;
      if (a.overdue) totals.overdue++;
      if (["competence", "renewal", "employer"].includes(a.kind))
        matrix.push({
          run: id,
          title: a.title,
          due: a.due,
          state: a.closed
            ? "Evidence checked"
            : a.overdue
              ? "Overdue"
              : "Pending",
        });
    }
    const amount = income.get(office.currency) ?? {
      currency: office.currency,
      billed: 0,
      received: 0,
      outstanding: 0,
    };
    for (const fee of office.fees) {
      amount.billed += fee.minor;
      amount.received += fee.paid;
      amount.outstanding += fee.balance;
    }
    income.set(office.currency, amount);
  }
  return { totals, matrix, finance: [...income.values()] };
}
