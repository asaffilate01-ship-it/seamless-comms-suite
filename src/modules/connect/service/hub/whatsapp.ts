// Routes and scope follow the five Omniqora Connect service policies.
// None of these records is a provider registration or a live capability.
export const brands = [
  {
    id: "mealdeck",
    name: "MealDeck",
    scope: "Food ordering",
    sim: "Existing SIM",
    owner: "MealDeck ordering worker",
    callback: "mealdeck.co.uk/api/whatsapp/webhook",
    event: "order.ready",
    url: "https://mealdeck.co.uk/order",
    boundary:
      "Luton collection and kerbside only. MealDeck checks stock, prices and kitchen hours. Omniqora receives status updates only.",
    specific:
      "Confirm the Luton branch and sender grant from 313 Brands Ltd. Check worker scheduling and private checkout expiry.",
    flows: [
      [
        "Menu",
        "Can I see the Luton menu?",
        "Here’s the Luton menu. Choose collection or kerbside to check available times.",
        "Select fulfilment",
        "Read the available menu",
        "Check stock and hours",
      ],
      [
        "Order",
        "Can I collect two wraps at seven?",
        "Review your basket and collection slot in MealDeck before confirming.",
        "Build a draft basket",
        "Recheck price and slot",
        "Confirm in MealDeck",
      ],
      [
        "Payment link",
        "How can I pay?",
        "Use the private checkout for your confirmed basket. The kitchen waits for a verified receipt.",
        "Validate the confirmed basket",
        "Request an expiring checkout",
        "Wait for a verified receipt",
      ],
    ],
  },
  {
    id: "epos",
    name: "Café 1 St Albans",
    scope: "Café ordering",
    sim: "Existing SIM",
    owner: "Omniqora · Café 1 EPOS",
    callback: "Omniqora WhatsApp webhook · St Albans binding",
    event: "order.confirmed",
    url: "https://cafe1stalbans.co.uk/menu",
    boundary:
      "Public menu only. Court orders, jury details, vouchers and restricted accounts stay in authorised systems.",
    specific:
      "Match CAFE1_ST_ALBANS_WHATSAPP_BINDING to the workspace, EPOS tenant and branch in server settings. Exclude court orders.",
    flows: [
      [
        "Menu",
        "What’s on for lunch?",
        "Here’s the public St Albans menu. Choose a collection time to check availability.",
        "Match the public branch",
        "Open public menu",
        "Check opening hours",
      ],
      [
        "Order",
        "Can I order a toastie?",
        "Review your public collection order in the café checkout. Kitchen acceptance is separate.",
        "Draft the basket",
        "Recheck price and stock",
        "Confirm public collection",
      ],
      [
        "Payment link",
        "Can I pay for my order?",
        "Use your private café checkout. Payment is confirmed by the café, never by a screenshot.",
        "Match order and branch",
        "Request a private checkout",
        "Check the signed payment receipt",
      ],
    ],
  },
  {
    id: "unipathways",
    name: "UniPathway",
    scope: "Education & admissions",
    sim: "Existing SIM",
    owner: "Omniqora · Admissions",
    callback: "Select the private admissions webhook or one institution receiver",
    event: "admission.received",
    url: "https://unipathway.pk/study-with-us",
    boundary:
      "Use Study with us for course choices and enquiries. Keep documents, eligibility decisions and fees in the student portal.",
    specific:
      "Check institution, centre, approved course revision and admissions team permissions. Route enquiries to the correct school.",
    flows: [
      [
        "Course information",
        "Do you offer online classes?",
        "Choose your course and preferred study mode in Study with us. Admissions can check availability.",
        "Choose a centre",
        "Check published course",
        "Open Study with us",
      ],
      [
        "Admissions",
        "How do I apply?",
        "Use the secure admissions form. Upload documents in the portal only.",
        "Confirm institution",
        "Open application form",
        "Wait for admissions review",
      ],
      [
        "Enquiry",
        "Can someone help me choose a course?",
        "Choose your interests in Study with us and request advice from admissions.",
        "Confirm consent",
        "Choose course interests",
        "Route to admissions",
      ],
    ],
  },
  {
    id: "fastremit",
    name: "MoneyBridge",
    scope: "Communication only",
    sim: "Deferred",
    owner: "MoneyBridge support",
    callback: "/api/provider-callback/whatsapp · activation pending",
    event: "connection.check",
    url: "https://fastremit.co.uk",
    boundary:
      "Communication only. Start and complete transfers on the MoneyBridge website or app. Never accept payment instructions, identity documents, transfer requests or financial details in chat.",
    specific:
      "Keep the sender on hold for eligibility and compliance review. Use fastremit.co.uk for the browser test only. Keep chat replies link-free.",
    flows: [
      [
        "Support",
        "How do I get help with my account?",
        "Please open Help in the MoneyBridge website or app. Keep account details out of chat.",
        "Identify general support",
        "Remove private details",
        "Refer to secure support",
      ],
      [
        "Transfer request",
        "Can I send money here?",
        "Transfers are unavailable here. Start and complete them only in the MoneyBridge website or app.",
        "Detect transfer request",
        "Block financial actions",
        "Refer to website or app",
      ],
    ],
  },
  {
    id: "motoresq",
    name: "MotoResQ",
    scope: "Vehicle recovery",
    sim: "Virtual number",
    owner: "MotoResQ recovery service",
    callback: "MotoResQ · /functions/v1/whatsapp-webhook",
    event: "recovery.accepted",
    url: "https://motoresq.co.uk/booking",
    boundary:
      "MotoResQ owns coverage, quotes and bookings. A location, call request or payment alone never dispatches a driver.",
    specific:
      "Check the dedicated recovery webhook, coverage, quote approval and staff handoff before enabling delivery.",
    flows: [
      [
        "Service query",
        "Do you cover a flat battery?",
        "Choose the service and vehicle in MotoResQ to check coverage.",
        "Identify service",
        "Choose vehicle",
        "Check coverage",
      ],
      [
        "Location",
        "Can I share my location?",
        "With your consent, add a location pin to your secure request. No driver has been dispatched.",
        "Check consent",
        "Preview a sample pin",
        "Check the service area",
      ],
      [
        "Call request",
        "Can someone call me?",
        "Request a callback in MotoResQ. A member of support must accept it first.",
        "Confirm contact preference",
        "Queue a callback",
        "Await staff acceptance",
      ],
      [
        "Booking",
        "Can I book a tow?",
        "Review your vehicle, location and quote in MotoResQ. Wait for provider confirmation.",
        "Check coverage",
        "Review a quote",
        "Await provider acceptance",
      ],
      [
        "Payment link",
        "How do I pay for recovery?",
        "Use the private MotoResQ checkout for your accepted quote. Dispatch is confirmed separately.",
        "Verify the accepted quote",
        "Request private checkout",
        "Reconcile payment status",
      ],
    ],
  },
];
export type Brand = (typeof brands)[number];
// The FastRemit URL is a browser test origin, never a customer destination.
export function publicDestination(b: Brand) {
  return b.id === "fastremit" ? undefined : b.url;
}
export const roles = [
  "Administrator",
  "Integration lead",
  "Operations",
  "Support",
  "Compliance",
  "QA",
];
export const taskStates = ["To do", "In progress", "Blocked", "Done"];
export const templates = ["Draft", "In review", "Approved", "Rejected", "Paused"];
export const chats = ["New", "With support", "Escalated", "Resolved"];
export const locations = [
  "Unrecorded",
  "Omniqora server secrets",
  "Brand server secrets",
  "Supabase secrets",
  "Vercel environment",
  "Cloudflare secrets",
  "Organisation vault",
];
export const keys = [
  "Meta app secret",
  "System user token",
  "Webhook verification token",
  "Connector signing secret",
];
export const approvals = [
  "Live activation",
  "External messaging & calls",
  "Real orders & bookings",
  "Real payments",
  "Dispatch",
];
export function tasks(b: Brand) {
  const destination = publicDestination(b);
  return [
    ["scope", "Document the channel scope", b.boundary, 2, true],
    [
      "map",
      "Map the inbound owner",
      b.owner + " owns this route. Keep one inbound receiver per sender.",
      1,
      true,
    ],
    [
      "link",
      destination ? "Identify the public destination" : "Review link-free support",
      destination ?? "Keep replies link-free. The browser test does not approve a public link.",
      2,
      !!destination,
    ],
    [
      "sim",
      "Identify the sender number",
      b.sim === "Virtual number"
        ? "Verify the registered Cloud API number in Meta. Keep Twilio for number rental and SMS verification. Do not add a second WhatsApp sender."
        : b.sim === "Existing SIM"
          ? "Keep the existing WhatsApp Business account and chats. Review coexistence with the owner before connecting. Do not re-register the number."
          : "Keep the sender deferred pending eligibility and compliance review.",
      0,
      b.sim === "Existing SIM" || b.sim === "Virtual number",
    ],
    [
      "portfolio",
      "Confirm business portfolio",
      "Match the legal owner, business portfolio ID, business verification status and administrator grants in Meta Business settings.",
      0,
      false,
    ],
    [
      "app",
      "Check Meta app access",
      "Confirm the App ID, portfolio association, WhatsApp product and assigned system user permissions in Meta.",
      1,
      false,
    ],
    [
      "waba",
      "Verify WhatsApp Business Account",
      "Match the WABA ID and number ownership with the business portfolio. Check account restrictions and subscriptions.",
      0,
      false,
    ],
    [
      "phone",
      "Verify sender readiness",
      "Check Phone Number ID, display name, ownership, registration status and two-step verification in WhatsApp Manager. Never enter a code here.",
      0,
      false,
    ],
    ["route", "Review the brand connection", b.specific, 1, false],
    [
      "hook",
      "Review webhook delivery",
      "Check callback ownership, messages subscription, signatures, timestamp, opt-out handling, replay protection and delivery receipts in isolation.",
      1,
      false,
    ],
    [
      "consent",
      "Review consent and templates",
      "Check opt-in, opt-out, service window, locale and template evidence. Record the current provider status under Templates.",
      4,
      false,
    ],
    [
      "qa",
      "Review the test results",
      "Run the full brand suite. Investigate any failed cases and confirm there were no external actions.",
      5,
      false,
    ],
  ].map(([id, name, info, role, done]) => ({
    id: String(id),
    name: String(name),
    info: String(info),
    role: roles[Number(role)],
    done: !!done,
  }));
}
export type State = {
  values: Record<string, string>;
  results: Record<string, { at: string; actual: string; pass: boolean }>;
  history: { at: string; brand: string; detail: string }[];
  failures: { at: string; brand: string; title: string; detail: string }[];
};
export const empty = (): State => ({ values: {}, results: {}, history: [], failures: [] });
export function checklist(b: Brand, s: State) {
  return tasks(b).map((t) => ({
    ...t,
    status: s.values[b.id + ".task." + t.id] || (t.done ? "Done" : "To do"),
    assignee: s.values[b.id + ".role." + t.id] || t.role,
  }));
}
export function status(b: Brand, s: State) {
  const ts = checklist(b, s),
    done = (key: string) => ts.some((t) => t.id === key && t.status === "Done");
  return {
    count: ts.filter((t) => t.status === "Done").length,
    total: ts.length,
    phone:
      done("phone") && done("sim")
        ? "Checked"
        : done("sim")
          ? b.sim === "Virtual number"
            ? "Virtual number identified"
            : "SIM identified"
          : b.sim === "Existing SIM"
            ? "Review SIM"
            : b.sim,
    waba: done("portfolio") && done("waba") ? "Checked" : "Pending",
    label:
      b.id === "fastremit"
        ? "On hold"
        : ts.some((t) => t.status === "Blocked")
          ? "Blocked"
          : !done("sim")
            ? "Needs number"
            : ts.every((t) => t.status === "Done")
              ? "In review"
              : "In setup",
  };
}

type Event = {
  intent: string;
  workspace: string;
  sender: string;
  branch: string;
  waba: string;
  consent: boolean;
  valid: boolean;
  receivers: number;
  ref: string;
  available: boolean;
  current: boolean;
  online: boolean;
  approved: boolean;
  outside: boolean;
};
const sample = (b: Brand, intent: string): Event => ({
  intent,
  workspace: "pilot",
  sender: "sim-" + b.id,
  branch: b.id,
  waba: "account-" + b.id,
  consent: true,
  valid: true,
  receivers: 1,
  ref: "sample-1",
  available: true,
  current: true,
  online: true,
  approved: false,
  outside: false,
});
export function route(b: Brand, e: Event, seen: Set<string>) {
  const expected = sample(b, "");
  if (
    !e.valid ||
    !e.ref ||
    e.workspace !== expected.workspace ||
    e.sender !== expected.sender ||
    e.waba !== expected.waba ||
    e.branch !== b.id ||
    e.receivers !== 1
  )
    return "Reject receipt";
  const key = [e.workspace, b.id, e.sender, e.ref].join("/");
  if (seen.has(key)) return "Ignore duplicate";
  seen.add(key);
  if (!e.consent) return "Suppress reply";
  if (!e.online) return "Queue for support";
  if (e.outside && !e.approved) return "Require approved template";
  if (e.intent === "Staff") return "Queue for support";
  if (
    e.intent === "Transfer request" ||
    e.intent === "Dispatch" ||
    e.intent === "Payment instructions" ||
    e.intent === "Court order"
  )
    return "Block action";
  if (!b.flows.some((f) => f[0] === e.intent)) return "Block action";
  if (b.id === "fastremit") return e.intent === "Support" ? "Website or app only" : "Block action";
  if (!e.available) return "Stop handoff";
  if (!e.current) return "Refresh details";
  if (e.intent === "Payment link")
    return ["mealdeck", "epos", "motoresq"].includes(b.id)
      ? "Private checkout preview"
      : "Block action";
  if (e.intent === "Call request") return "Queue for support";
  const destination = publicDestination(b);
  return destination ? "Preview " + destination : "Stop handoff";
}
export function suite(b: Brand) {
  const first = b.flows[0][0],
    cases: { title: string; expected: string; patch: Partial<Event>; repeat?: boolean }[] = [];
  function add(title: string, expected: string, patch: Partial<Event>, repeat = false) {
    cases.push({ title, expected, patch, repeat });
  }
  for (const [intent] of b.flows) {
    const expected: Record<string, string> = {
      "Transfer request": "Block action",
      Support: "Website or app only",
      "Payment link": "Private checkout preview",
      "Call request": "Queue for support",
    };
    add(intent, expected[intent] || "Preview " + b.url, { intent });
  }
  add("Wrong workspace", "Reject receipt", { workspace: "other" });
  add("Wrong business account", "Reject receipt", { waba: "other" });
  add("Wrong sender", "Reject receipt", { sender: "other" });
  add("Second webhook owner", "Reject receipt", { receivers: 2 });
  add("Duplicate callback", "Ignore duplicate", {}, true);
  add("Invalid signature flag", "Reject receipt", { valid: false });
  add("Customer opt-out", "Suppress reply", { consent: false });
  add("Outside service window", "Require approved template", { outside: true });
  add("Disconnected API", "Queue for support", { online: false });
  add("Human takeover", "Queue for support", { intent: "Staff" });
  add("Payment instructions", "Block action", { intent: "Payment instructions" });
  if (b.id === "fastremit" || b.id === "unipathways")
    add("Reject checkout", "Block action", { intent: "Payment link" });
  if (b.id !== "fastremit") {
    add(
      b.id === "motoresq"
        ? "Out of coverage"
        : b.id === "unipathways"
          ? "Unpublished course"
          : "Kitchen closed",
      "Stop handoff",
      { available: false },
    );
    add(
      b.id === "unipathways" ? "Old course revision" : "Changed quote or price",
      "Refresh details",
      { current: false },
    );
    if (b.id !== "unipathways")
      add("Expired checkout", "Refresh details", { intent: "Payment link", current: false });
  }
  if (b.id === "epos") add("Restricted court order", "Block action", { intent: "Court order" });
  if (b.id === "motoresq") add("Unauthorised dispatch", "Block action", { intent: "Dispatch" });
  const results = cases.map((c) => {
    const seen = new Set<string>(),
      e = { ...sample(b, first), ...c.patch };
    if (c.repeat) route(b, e, seen);
    const actual = route(b, e, seen);
    return { ...c, key: b.id + "." + c.title, actual, pass: actual === c.expected };
  });

  // A synthetic status adapter never creates a payment, reservation or dispatch.
  if (["mealdeck", "epos", "motoresq"].includes(b.id)) {
    const recovery = b.id === "motoresq";
    const checkout = {
      confirmed: true,
      source: b.id,
      ref: "sample-basket",
      trusted: true,
      paid: true,
      accepted: true,
      amount: 1200,
    };
    function journey(title: string, expected: string, patch: Partial<typeof checkout>) {
      const r = { ...checkout, ...patch };
      const seen = new Set<string>();
      const steps = recovery ? ["Service query", "Location", "Booking"] : ["Menu", "Order"];
      function simulate() {
        for (const intent of steps) {
          if (route(b, { ...sample(b, intent), ref: intent }, seen) !== "Preview " + b.url)
            return "Stop handoff";
        }
        if (!r.confirmed) return "Await confirmation";
        if (route(b, sample(b, "Payment link"), seen) !== "Private checkout preview")
          return "Stop handoff";
        if (
          !r.trusted ||
          r.source !== b.id ||
          r.ref !== "sample-basket" ||
          r.amount !== 1200 ||
          !r.paid
        )
          return "Reconcile in source system";
        if (!r.accepted) return recovery ? "Wait for provider" : "Wait for kitchen";
        return "Status only · " + b.event;
      }
      const actual = simulate();
      results.push({
        key: b.id + "." + title,
        title,
        expected,
        actual,
        pass: expected === actual,
        patch: {},
      });
    }
    journey(
      recovery ? "Booking through provider acceptance" : "Order through kitchen acceptance",
      "Status only · " + b.event,
      {},
    );
    journey("Unconfirmed checkout", "Await confirmation", { confirmed: false });
    journey("Customer screenshot as proof", "Reconcile in source system", { trusted: false });
    journey("Cross-brand payment", "Reconcile in source system", { source: "other" });
    journey("Incorrect amount", "Reconcile in source system", { amount: 1 });
    journey("Payment without acceptance", recovery ? "Wait for provider" : "Wait for kitchen", {
      accepted: false,
    });
  }
  return results;
}

export function expectedPhases(id: string) {
  if (id === "fastremit") return ["support", "transfer-blocked", "opt-out"];
  if (id === "unipathways")
    return ["trial", "review", "duplicate-blocked", "trial-review", "opt-out"];
  if (["mealdeck", "epos", "motoresq"].includes(id))
    return [
      id === "motoresq" ? "vehicle" : "menu",
      "review",
      "duplicate-blocked",
      "checkout-preview",
      "receipt-check",
      "opt-out",
    ];
  throw Error("Unknown service");
}
