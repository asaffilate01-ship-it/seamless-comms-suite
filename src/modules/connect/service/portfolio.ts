import { CONNECT_PRODUCT_MANIFESTS, connectManifest } from "../product-manifests";

export const priority = [
  "motoresq",
  "epos",
  "mealdeck",
  "unipathways",
  "skillfinch",
  "fastremit",
  "kindelo",
  "dulcis",
];
type Plan = {
  owner: string;
  route?: string;
  next: string;
  example: string;
  handoff: string;
  preserve?: boolean;
};
const plans = new Map<string, Plan>([
  [
    "motoresq",
    {
      owner: "MotoResQ recovery",
      route: "https://dcrdsarvdlqfcicgwymq.supabase.co/functions/v1/whatsapp-webhook",
      next: "Match the registered sender to the business account. Keep fault details and location pins in MotoResQ. Require coverage, an approved quote and customer sign-in before payment.",
      example: "recovery.accepted",
      handoff:
        "Show the quote in the signed-in booking. Only the recovery team can dispatch a driver.",
    },
  ],
  [
    "epos",
    {
      owner: "Café 1 St Albans",
      preserve: true,
      next: "Choose one receiver and verify the St Albans branch. Keep court information, vouchers and restricted orders in the EPOS system.",
      example: "order.ready",
      handoff:
        "Verify the correct branch and kitchen ticket. Share only a public collection update.",
    },
  ],
  [
    "mealdeck",
    {
      owner: "MealDeck Luton",
      route: "https://mealdeck.co.uk/api/whatsapp/webhook",
      preserve: true,
      next: "Check the Luton merchant grant, ordering hours and worker. MealDeck issues the expiring payment link and verifies settlement before kitchen release.",
      example: "order.confirmed",
      handoff: "Keep checkout inside MealDeck. Omniqora records the event only.",
    },
  ],
  [
    "unipathways",
    {
      owner: "UniPathway admissions",
      route: "/functions/v1/unipathway-whatsapp-private-ingress",
      preserve: true,
      next: "Confirm the institution, centre access and private inbox before choosing the admissions receiver. Keep applications and documents in the portal.",
      example: "trial.confirmed",
      handoff:
        "Ask admissions to confirm the slot in the centre timetable. Keep learner details private.",
    },
  ],
  [
    "skillfinch",
    {
      owner: "SkillFinch admissions",
      next: "Match the institution and approved course revision. Require learner consent and an authorised portal account.",
      example: "course.reminder",
      handoff:
        "Offer course information. Keep applications, evidence, fees and enrolment inside SkillFinch.",
    },
  ],
  [
    "fastremit",
    {
      owner: "MoneyBridge support",
      next: "Sender on hold. Use https://fastremit.co.uk only for the credential-free browser test. Keep support replies link-free. Never take payment instructions or request financial or identity details.",
      example: "connection.check",
      handoff:
        "Give link-free support only. Transfers are blocked in chat. Start and complete them on the MoneyBridge website or app.",
    },
  ],
  [
    "kindelo",
    {
      owner: "Kindelo UK",
      next: "Verify the organisation and intended recipient in the private portal. Never include names, child details, attendance, care records or safeguarding information in chat.",
      example: "portal.notice_ready",
      handoff: "Use a generic notice. Direct the authorised adult to the signed-in portal.",
    },
  ],
  [
    "dulcis",
    {
      owner: "Dulcis",
      next: "Verify the Dulcis merchant and collection venue under Merqano. Route custom cakes, allergens, lead times and pricing to staff review.",
      example: "cake.enquiry",
      handoff:
        "Request a staff quote. The merchant confirms availability and manages private checkout.",
    },
  ],
]);
export const orderedProducts = [...CONNECT_PRODUCT_MANIFESTS].sort((a, b) => {
  const rank = (key: string) => (priority.includes(key) ? priority.indexOf(key) : priority.length);
  return rank(a.product) - rank(b.product) || a.name.localeCompare(b.name);
});
function checks(key: string) {
  if (["dishbee", "dishbee-plus"].includes(key))
    return "Confirm the venue and marketplace owner. Check inventory and payment before kitchen handoff.";
  if (["traindirekt", "quantminster", "stemcoach", "lessonahead", "ilmvero"].includes(key))
    return "Check the authorised school, course revision and learner consent. Keep documents and fees in the portal.";
  if (["gabley", "premisora", "immoviq", "domureva", "gabley-retrofit"].includes(key))
    return "Verify branch and property access. Keep keys, codes and documents private.";
  return "Confirm the business owner, permitted events, sender and human handoff before choosing a receiver.";
}
export function planFor(key: string, webhook?: string) {
  const manifest = connectManifest(key);
  if (!manifest) return null;
  const plan = plans.get(key);
  const onHold = key === "fastremit";
  const route = onHold ? undefined : plan?.route;
  return {
    owner: plan?.owner ?? manifest.name,
    events: manifest.events,
    onHold,
    route,
    receiver: onHold || manifest.receiptOnly ? route : (route ?? webhook),
    preserve: plan?.preserve === true,
    next: plan?.next ?? checks(key),
    example: plan?.example ?? manifest.events[0],
    handoff:
      plan?.handoff ??
      "Review this event with the product owner. No messaging permission is implied.",
    receiptOnly: !!manifest.receiptOnly,
  };
}
// Fixed event examples only. No provider adapter, customer content, network or writes.
export function checkExample(
  key: string,
  event: string,
  signal: "normal" | "stop" | "duplicate" | "mismatch",
) {
  const plan = planFor(key);
  const result = (decision: string) => ({ decision, live: false as const });
  if (
    !plan ||
    event !== plan.example ||
    !connectManifest(key)?.events.includes(event) ||
    signal === "mismatch"
  )
    return result("Blocked. Check the product, sender and event.");
  if (signal === "stop") return result("Opt-out recorded in this example. Suppress replies.");
  if (signal === "duplicate") return result("Duplicate ignored. No second action.");
  if (signal !== "normal") return result("Blocked. Unknown input.");
  return result(plan.handoff);
}
