export function operationPanel(api, safe) {
  const root = document.getElementById("operations");
  let state,
    role = "author";
  const labels = {
    author: "Course author",
    reviewer: "Academic reviewer",
    registrar: "Admissions",
    finance: "Funding officer",
    tutor: "Tutor",
    learner: "Learner",
    assessor: "Assessor",
    moderator: "Internal quality assurer",
    appealReviewer: "Appeal reviewer",
    director: "Board chair",
  };
  const steps = [
    "draft",
    "reviewed",
    "enrolled",
    "planned",
    "studying",
    "assessing",
    "decision",
    "closed",
  ];
  const names = [
    "Course draft",
    "Quality review",
    "Admission",
    "Funding",
    "Delivery",
    "Assessment",
    "Result",
    "Record",
  ];
  const node = (tag, text = "") => {
    const e = document.createElement(tag);
    e.textContent = text;
    return e;
  };
  function select(entries, value) {
    const el = node("select");
    for (const [k, title] of entries) el.add(new Option(title, k));
    if (value) el.value = value;
    return el;
  }
  const field = (parent, key, caption, choice) => {
    const label = node("label", caption);
    const input = Array.isArray(choice)
      ? select(choice.map((v) => (typeof v === "string" ? [v, v] : v)))
      : node(choice === "text" ? "textarea" : "input");
    input.name = key;
    input.required = true;
    if (choice === "number") {
      input.type = "number";
      input.min = "0";
      input.step = "1";
    }
    if (choice === "time") {
      input.type = "datetime-local";
    }
    if (!choice) {
      input.pattern = "[A-Za-z0-9_-]{1,80}";
      input.title = "Use a synthetic reference without spaces.";
    }
    if (choice === "text") {
      input.minLength = 4;
      input.maxLength = 1200;
    }
    label.append(input);
    parent.append(label);
  };
  async function load(action = "view", payload = {}) {
    const result = await api("operations", {
      role,
      action,
      revision: state?.revision ?? 0,
      payload,
      request: crypto.randomUUID(),
    });
    state = result.run;
    draw(result.plans);
  }
  function reset() {
    state = null;
    role = "author";
    root.replaceChildren();
    const open = node("button", "Open private rehearsal");
    open.onclick = safe(() => load());
    root.append(open);
  }
  function draw(plans) {
    root.replaceChildren();
    const toolbar = node("div");
    toolbar.className = "bar";
    const control = select(Object.entries(labels), role);
    control.setAttribute("aria-label", "Synthetic role");
    control.onchange = safe(async () => {
      role = control.value;
      root.replaceChildren();
      try {
        await load();
      } catch (e) {
        reset();
        throw e;
      }
    });
    const refresh = node("button", "Refresh record");
    refresh.onclick = safe(() => load());
    toolbar.append(control, refresh);
    root.append(toolbar);
    const rail = node("ol");
    rail.className = "edu-steps";
    const index = steps.indexOf(state?.phase);
    names.forEach((name, i) => {
      const li = node("li", name);
      if (i <= index) li.className = "done";
      if (i === index) li.setAttribute("aria-current", "step");
      rail.append(li);
    });
    root.append(rail);
    const panel = node("div");
    panel.className = "edu-panel";
    const facts = node("div"),
      actions = node("div");
    panel.append(facts, actions);
    root.append(panel);
    const fact = (s) => facts.append(node("p", s));
    facts.append(node("h3", state?.title ?? "Choose a teaching pack"));
    if (state) {
      fact(
        "Revision " +
          state.revision +
          " · " +
          state.completed +
          " of " +
          state.lessons +
          " sessions evidenced",
      );
      if (state.stage) fact("Assessment · " + state.stage);
      if (state.currency)
        fact(
          "Planned " +
            (state.budget / 100).toFixed(2) +
            " " +
            state.currency +
            " · Balance " +
            (state.difference / 100).toFixed(2),
        );
      for (const row of state.mapping || [])
        fact(row.lesson + " — " + row.objectives.join(" / "));
      for (const row of state.sessions || [])
        fact(
          "Class " +
            row.lesson +
            " · " +
            new Date(row.start).toLocaleString("en-GB") +
            " · " +
            row.room +
            " · " +
            row.mode,
        );
      if (state.work) fact("Evidence · " + state.work);
      if (state.rubric) fact(state.rubric);
      if (state.marks) fact("Marks · " + state.marks.join(" / "));
      if (state.feedback) fact(state.feedback);
      for (const row of state.notifications)
        fact(labels[row.from] + " → " + labels[row.to] + " · " + row.text);
      if (state.transcript) {
        fact(
          "Practice transcript · " +
            state.transcript.total +
            "/8 · " +
            state.transcript.reference,
        );
        fact(state.transcript.notice);
        const b = node("button", "Save synthetic transcript");
        b.onclick = () => {
          const a = node("a");
          a.href = URL.createObjectURL(
            new Blob([JSON.stringify(state.transcript, null, 2)], {
              type: "application/json",
            }),
          );
          a.download = "practice-record.json";
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        };
        facts.append(b);
      }
      if (state.log) {
        const audit = node("details");
        audit.append(node("summary", "Decision history"));
        for (const entry of state.log)
          audit.append(
            node("p", entry.revision + " · " + entry.action + " · " + entry.at),
          );
        facts.append(audit);
      }
    }
    const form = (verb, title, fields = []) => {
      const el = node("form");
      el.append(node("h3", title));
      for (const args of fields) field(el, ...args);
      field(
        el,
        "reason",
        verb === "message" ? "Private message" : "Decision note",
        "text",
      );
      const submit = node("button", title);
      submit.className = "primary";
      el.append(submit);
      el.onsubmit = safe(async () => {
        const p = Object.fromEntries(new FormData(el));
        for (const k of ["lesson", "minor"]) if (k in p) p[k] = Number(p[k]);
        if (p.start) p.start = Date.parse(p.start);
        if (verb === "mark") {
          p.marks = ["accuracy", "evidence", "reasoning", "clarity"].map((k) =>
            Number(p[k]),
          );
          p.fullReview = p.checked === "yes";
        }
        await load(verb, p);
      });
      actions.append(el);
    };
    const phase = state?.phase;
    if (!state && role === "author")
      form("draft", "Prepare review", [
        ["plan", "Course", plans.map((p) => [p.id, p.title])],
      ]);
    if (phase === "draft" && role === "reviewer")
      form(
        "review",
        "Record review",
        ["rights", "accuracy", "assessment", "accessibility", "mapping"].map(
          (k) => [k, k + " reference"],
        ),
      );
    if (phase === "reviewed" && role === "registrar")
      form("enrol", "Record admission", [
        [
          "route",
          "Route",
          ["private", "adult", "public", "employer", "apprenticeship"],
        ],
        ["consent", "Consent check"],
        ["eligibility", "Eligibility check"],
        ["supportReview", "Adjustment review"],
        ["tutorCheck", "Tutor verification"],
      ]);
    if (phase === "enrolled" && role === "finance")
      form("budget", "Plan funding", [
        ["currency", "Currency", ["GBP", "PKR", "EUR"]],
        ["minor", "Budget in minor units", "number"],
        ["authority", "Authority"],
        ...(["adult", "apprenticeship", "public"].includes(state.route)
          ? [
              ["provider", "Provider reference"],
              ["offer", "Programme approval"],
              ["period", "Funding period"],
            ]
          : []),
      ]);
    if (state?.currency && phase !== "closed" && role === "finance")
      for (const v of ["payment", "refund"])
        form(v, "Log " + v, [
          ["currency", "Currency", [state.currency]],
          ["minor", "Amount in minor units", "number"],
          ["reference", "Ledger reference"],
        ]);
    if (["planned", "studying"].includes(phase) && role === "tutor") {
      const numbers = Array.from({ length: state.lessons }, (_, i) =>
        String(i + 1),
      );
      const missing = numbers.filter(
        (n) => !state.sessions.some((s) => s.lesson === Number(n)),
      );
      if (missing.length)
        form("session", "Schedule class", [
          ["lesson", "Lesson", missing],
          ["mode", "Mode", ["classroom", "live", "recorded", "self-study"]],
          ["room", "Room or channel"],
          ["start", "Local start time", "time"],
        ]);
      if (state.sessions.length)
        form("attend", "Confirm participation", [
          [
            "lesson",
            "Completed lesson",
            state.sessions.map((x) => String(x.lesson)),
          ],
          ["evidence", "Evidence reference"],
        ]);
    }
    if (
      phase === "studying" &&
      role === "learner" &&
      state.completed === state.lessons
    )
      form("submit", "Submit work", [
        ["work", "Fictional response", "text"],
        ["evidence", "Portfolio reference"],
      ]);
    if (["submitted", "returned"].includes(state?.stage) && role === "assessor")
      form("mark", "Mark work", [
        ...["accuracy", "evidence", "reasoning", "clarity"].map((k) => [
          k,
          k,
          ["0", "1", "2"],
        ]),
        ["checked", "Full evidence review", ["no", "yes"]],
      ]);
    if (state?.stage === "marked" && role === "moderator") {
      form("confirm", "Confirm mark");
      form("return", "Return for marking");
    }
    if (phase === "decision" && role === "learner") {
      form("acknowledge", "Acknowledge result");
      form("appeal", "Appeal mark");
    }
    if (state?.stage === "appealed" && role === "appealReviewer") {
      form("uphold", "Uphold decision");
      form("reassess", "Request fresh marking");
    }
    if (phase === "decision" && role === "director")
      form("close", "Close after learner acknowledgement", [
        ["board", "Board reference"],
      ]);
    if (!actions.children.length)
      actions.append(
        node(
          "p",
          state?.phase === "closed"
            ? "Rehearsal closed."
            : "Choose the responsible role to continue.",
        ),
      );
    if (state && phase !== "closed")
      form("message", "Add message", [
        ["to", "Recipient", Object.entries(labels).filter(([k]) => k !== role)],
      ]);
  }
  reset();
  return reset;
}
