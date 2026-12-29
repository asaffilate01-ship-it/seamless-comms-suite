// A self-contained, offline runtime. No dynamic code, network, credentials or grading authority.
export function practiceLab(root, label, record) {
  root.replaceChildren();
  const kind = /^\[AI:(neighbours|threshold|retrieval)\]/.exec(label)?.[1];
  if (!kind) return;
  function add(tag, text, parent = root) {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  }
  const title = {
    neighbours: "Test a nearest-neighbour classifier",
    threshold: "Evaluate a decision threshold",
    retrieval: "Rank a small document collection",
  }[kind];
  add("h3", title);
  const fields = [];
  function input(name, value, min, max, step = 1) {
    const label = add("label", name + " ");
    const x = add("input", "", label);
    Object.assign(
      x,
      min == null
        ? { type: "text", value, maxLength: 100 }
        : { type: "number", value, min, max, step },
    );
    fields.push(x);
    return x;
  }
  let run, expected;
  const prompt = {
    neighbours: ["Predict the winning class", "urgent", "routine"],
    threshold: [
      "Predict whether all faults are caught with at most two false alarms",
      "yes",
      "no",
    ],
    retrieval: ["Predict the best match", "A", "B", "C", "tie", "abstain"],
  }[kind];
  if (kind === "neighbours") {
    add(
      "p",
      "Classify a support case by minutes waiting. Training examples are routine at 1, 3 and 6 minutes and urgent at 7 and 11. Compare one neighbour with three. Ties in distance use the shorter wait first.",
    );
    const x = input("Wait in minutes", 7, 0, 60),
      k = input("Neighbours", 1, 1, 5, 2);
    run = () => {
      const rows = [1, 3, 6, 7, 11]
        .map((t) => ({ t, urgent: t >= 7, d: Math.abs(t - Number(x.value)) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, +k.value);
      expected =
        rows.filter((r) => r.urgent).length > rows.length / 2
          ? "urgent"
          : "routine";
      return (
        "Wait " +
        x.value +
        " min, k = " +
        k.value +
        ". Nearest waits " +
        rows.map((r) => r.t).join(", ") +
        ". Majority vote is " +
        (rows.filter((r) => r.urgent).length > rows.length / 2
          ? "urgent"
          : "routine") +
        "."
      );
    };
  } else if (kind === "threshold") {
    add(
      "p",
      "Scores for real faults are 0.35, 0.70 and 0.95. Scores for normal cases are 0.10, 0.40 and 0.80. Predict fault at or above your threshold. Try to find every fault with at most two false alarms.",
    );
    const t = input("Threshold", 0.5, 0, 1, 0.01);
    run = () => {
      const count = (xs) => xs.filter((v) => v >= +t.value).length,
        tp = count([0.35, 0.7, 0.95]),
        fp = count([0.1, 0.4, 0.8]);
      expected = tp === 3 && fp <= 2 ? "yes" : "no";
      return (
        "Threshold " +
        t.value +
        ". Hits " +
        tp +
        ", misses " +
        (3 - tp) +
        ", false alarms " +
        fp +
        ". Precision " +
        (tp + fp ? (tp / (tp + fp)).toFixed(2) : "undefined") +
        ", recall " +
        (tp / 3).toFixed(2) +
        ". " +
        (tp === 3 && fp <= 2 ? "Target met." : "Try another threshold.")
      );
    };
  } else {
    add(
      "p",
      "A. Reset a forgotten password. B. Request a refund for an order. C. Track an order. Rank by distinct exact word overlap. Try “order”, “refund order” and an unsupported query.",
    );
    const query = input("Query", "order");
    run = () => {
      const words = (s) => new Set(s.toLowerCase().match(/[a-z]+/g) || []);
      const asked = words(query.value);
      const scores = [
        "reset a forgotten password",
        "request a refund for an order",
        "track an order",
      ]
        .map((s, i) => ({
          id: "ABC"[i],
          score: [...words(s)].filter((w) => asked.has(w)).length,
        }))
        .sort((a, b) => b.score - a.score);
      expected = !scores[0].score
        ? "abstain"
        : scores[0].score === scores[1].score
          ? "tie"
          : scores[0].id;
      return (
        "Query “" +
        query.value +
        "”. " +
        scores.map((v) => v.id + " has " + v.score).join(", ") +
        ". " +
        (!scores[0].score
          ? "No evidence. Abstain."
          : scores[0].score === scores[1].score
            ? "Tie. Ask for clarification."
            : "Check document " + scores[0].id + " before answering.")
      );
    };
  }
  const prediction = add("select", "", add("label", prompt[0] + " "));
  for (const v of ["Explore without scoring", ...prompt.slice(1)])
    add("option", v, prediction);
  const btn = add("button", "Run experiment"),
    out = add("p", ""),
    save = add("button", "Append result to notes");
  out.setAttribute("role", "status");
  save.disabled = true;
  [...fields, prediction].forEach(
    (x) =>
      (x.oninput = () => {
        out.textContent = "";
        save.disabled = true;
      }),
  );
  btn.type = save.type = "button";
  btn.onclick = () => {
    if (fields.some((x) => !x.value.trim() || !x.reportValidity())) {
      out.textContent = "Check the settings.";
      save.disabled = true;
      return;
    }
    const details = run();
    out.textContent =
      (prediction.selectedIndex > 0
        ? "Practice " +
          (prediction.value === expected ? "1/1" : "0/1") +
          " · Your prediction " +
          prediction.value +
          " · Result " +
          expected +
          ". "
        : "") + details;
    save.disabled = false;
  };
  save.onclick = () => {
    record(title + " · " + out.textContent);
    save.disabled = true;
  };
}
export const labs = {
  "[AI:neighbours]": [
    "Nearest neighbours",
    "Classify a support request using labelled examples",
    "A classifier assigns a label using patterns in examples. Nearest neighbours stores the labelled cases and takes a vote among those closest to the new value.",
    "At 7 minutes the nearest point is urgent. The three nearest waits are 7, 6 and 3. Two are routine, so the vote changes.",
    "Compare k = 1 and k = 3 at 7 minutes. Report the distances and explain the change.",
    "Which label wins with three neighbours at 7 minutes?",
    "Routine, with two votes.",
    "Change the wait to 5. Predict first, run both settings and explain one limitation of using waiting time alone.",
  ],
  "[AI:threshold]": [
    "Precision and recall",
    "Choose a threshold and defend a trade-off using labelled test data",
    "Precision is hits divided by all predicted positives. Recall is hits divided by all actual positives. Lowering the threshold can catch more faults and create more false alarms.",
    "At 0.50 two faults and one normal case trigger. Precision and recall are both two thirds.",
    "Find a threshold that catches all three faults with at most two false alarms. Compare it with 0.50.",
    "What happens at 0.35, including equal scores?",
    "Three hits and two false alarms. Precision 0.60 and recall 1.00.",
    "Compare two thresholds when a miss costs ten units and a false alarm costs one. Show costs and defend a choice.",
  ],
  "[AI:retrieval]": [
    "Evidence retrieval",
    "Evaluate ambiguous queries and decide when to abstain",
    "A lexical retriever compares words in a query and a collection. High overlap means a possible match. It does not establish truth.",
    "Order overlaps two documents. Adding refund gives one document a second matching word.",
    "Compare a tie, a single winner and no evidence. Record when you would ask a follow-up question.",
    "What should the assistant do if no words match?",
    "Abstain and seek evidence. A zero score is not evidence of an answer.",
    "Create five test queries. Label expected outcomes before testing. Report failures, suggest a change and describe how to retest it.",
  ],
};
export function workshopLesson(lab) {
  const [
    title,
    goal,
    explanation,
    workedExample,
    task,
    quiz,
    answer,
    homework,
  ] = labs[lab];
  const data = {
    "[AI:neighbours]":
      "Training waits in minutes are routine at 1, 3, 6 and urgent at 7, 11. Rank by absolute distance. Prefer the shorter wait in ties.",
    "[AI:threshold]":
      "Real fault scores are 0.35, 0.70 and 0.95. Normal scores are 0.10, 0.40 and 0.80. Flag scores at or above the threshold.",
    "[AI:retrieval]":
      "Count shared distinct words. A. Reset a forgotten password. B. Request a refund for an order. C. Track an order.",
  }[lab];
  const activity =
    "In pairs, predict the result before running the experiment. " + task;
  const revision =
    "Without using the simulator, explain the result and give one counterexample.";
  const rubric =
    "Award two points each for a correct prediction with reasoning, reproducible settings, accurate outcomes, error analysis and a justified improvement.";
  const slides = [
    ["Objective", goal],
    ["How it works", explanation],
    ["Worked example", workedExample],
    ["Pair exercise", activity],
    ["Checkpoint", quiz],
    ["Independent work", homework],
  ].map(([title, body], i) => ({
    title,
    body,
    notes:
      i === 4
        ? answer
        : "Invite one online and one in-room explanation. Ask what would change the conclusion.",
    support:
      i === 3
        ? "Use the interactive workshop or calculate by hand."
        : "Write one assumption and check it against the example.",
  }));
  return {
    title,
    explanation,
    workedExample,
    activity,
    lab: data + " " + task,
    misconception: "A small example cannot establish production accuracy.",
    quiz,
    answer,
    homework,
    markScheme: rubric,
    rubric,
    revision,
    narration: explanation + " " + workedExample,
    reading: "Review the supplied examples, inputs and decision rule.",
    slides,
  };
}
