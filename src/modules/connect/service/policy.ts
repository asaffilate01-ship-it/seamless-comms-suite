// Local inference only. Never send transcripts to a model, or turn model output into authority.
export const products = ["mealdeck", "epos", "motoresq", "unipathways", "fastremit"] as const;
export type Product = (typeof products)[number];
export const brands: Record<
  Product,
  { name: string; owner: string; actions: string; url: string }
> = {
  mealdeck: {
    name: "MealDeck Luton",
    owner: "MealDeck",
    actions: "Menu, pickup, kerbside and private checkout",
    url: "https://mealdeck.co.uk/order",
  },
  epos: {
    name: "Café 1 St Albans",
    owner: "Café 1 public ordering",
    actions: "Public menu, collection and secure payment",
    url: "https://cafe1stalbans.co.uk/menu",
  },
  motoresq: {
    name: "MotoResQ",
    owner: "MotoResQ recovery",
    actions: "Location pin, vehicle, callback, quote and secure booking",
    url: "https://motoresq.co.uk/booking",
  },
  unipathways: {
    name: "UniPathway",
    owner: "Admissions",
    actions: "Courses, trial requests and secure application",
    url: "https://unipathway.pk/study-with-us",
  },
  fastremit: {
    name: "MoneyBridge",
    owner: "Private support",
    actions: "Guidance and approved support link only",
    url: "",
  },
};
export const intents = [
  "menu",
  "order",
  "booking",
  "course",
  "query",
  "callback",
  "location",
  "vehicle",
  "support",
  "staff",
  "stop",
  "sensitive",
  "payment",
] as const;
export type Intent = (typeof intents)[number];
const examples: Partial<Record<Intent, string[]>> = {
  menu: [
    "menu food prices items list dishes specials available meals",
    "eat see menu today کھانا مینو",
  ],
  order: [
    "order pickup collect collection kerbside sandwiches wrap basket takeaway order",
    "burgers chips order pickup کھانا آرڈر",
  ],
  booking: [
    "book booking appointment trial class school reserve session",
    "book recovery truck breakdown towing tow battery tyre mechanic help recovery گاڑی",
  ],
  course: [
    "courses course admissions study programmes apply enrol tuition student کلاس داخلہ",
    "classes college university qualifications apply timetable lessons",
  ],
  support: ["account support help security alerts contact assistance مدد"],
  vehicle: ["car registration van vehicle model reg make breakdown detail vehicle"],
  location: ["location where postcode pin road motorway address map stranded"],
};
const words = (s: string) => s.toLowerCase().match(/[\p{L}]+/gu) ?? [];
const training = Object.entries(examples).map(([label, samples]) => {
  const tokens = words(samples.join(" "));
  return { label: label as Intent, tokens };
});
const vocabulary = new Set(training.flatMap((t) => t.tokens));
// Multinomial naive Bayes with Laplace smoothing and abstention on weak signals.
export function predict(text: string): Intent {
  const s = text.slice(0, 1500).normalize("NFKC").trim().toLowerCase();
  if (/\b(stop|unsubscribe|opt[ -]?out|cancel updates)\b/i.test(s) || s === "بند") return "stop";
  if (text.length > 1500) return "staff";
  if (
    /https?:|www\.|@|\d(?:[\s-]*\d){6}|\b(otp|password|passcode|passport|juror|jury|judge|court|iban|cvv|sort code|account number|fraud|scam|emergency|injured|danger)\b/i.test(
      s,
    )
  )
    return "sensitive";
  if (/\b(call|phone|ring|callback|telephone)\b|کال/.test(s)) return "callback";
  if (/\b(human|staff|person|operator|agent|complaint|refund|cancel|allerg\w*)\b/.test(s))
    return "staff";
  if (/\b(pay|paid|payment|checkout|transfer|send money|fee|fees|exchange)\b/.test(s))
    return "payment";
  const tokens = words(s)
    .filter((t) => vocabulary.has(t))
    .slice(0, 40);
  const scores = training
    .map(({ label, tokens: row }) => ({
      label,
      score: tokens.reduce(
        (p, t) =>
          p + Math.log((1 + row.filter((v) => v === t).length) / (vocabulary.size + row.length)),
        0,
      ),
    }))
    .sort((a, b) => b.score - a.score);
  return scores[0].score - scores[1].score > 0.37 ? scores[0].label : "query";
}

export function advice(p: Product, i: Intent, help = "") {
  const link = brands[p].url;
  if (i === "stop") return { action: "suppress", text: "" };
  if (i === "sensitive" || i === "staff")
    return {
      action: "staff",
      text: "Please use the official support channel for private assistance. Do not share codes, documents or payment details in chat.",
    };
  if (p === "fastremit")
    return {
      action: "support",
      text:
        "For private support open Help in MoneyBridge. Use the app or website for account activity. Never send codes, ID or bank details here." +
        (help ? " " + help : ""),
    };
  if (i === "callback")
    return {
      action: "callback",
      text: "Would you like a member of the team to call you back? Please confirm a suitable time. No call has been placed.",
    };
  if (p === "unipathways")
    return i === "booking"
      ? {
          action: "trial",
          text:
            "Which course, centre and time would you prefer? The school must confirm your trial. " +
            link,
        }
      : {
          action: "portal",
          text:
            "Explore courses at " +
            link +
            " or apply at https://unipathway.pk/apply . Use your secure portal for documents and fees.",
        };
  if (p === "motoresq") {
    if (i === "location")
      return {
        action: "vehicle",
        text: "When safe, what vehicle and fault do you need help with? No driver has been sent.",
      };
    if (i === "payment")
      return {
        action: "portal",
        text:
          "Sign in to review your recovery quote and pay securely at " +
          link +
          " . No driver has been sent.",
      };
    return {
      action: "intake",
      text:
        "If safe, share a WhatsApp location pin, vehicle make, model and the issue, or request a call. Check coverage at " +
        link +
        " . No driver has been sent.",
    };
  }
  if (i === "booking" || i === "course")
    return {
      action: "staff",
      text: "Our team will need to check availability. Nothing has been reserved.",
    };
  return {
    action: i === "payment" ? "review" : "menu",
    text:
      "View the current menu and ordering options at " +
      link +
      " . Review availability and your total before secure checkout. Never send card details in chat.",
  };
}
