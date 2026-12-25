import { readParts } from "./inspect.js";
import { validate, materials, fields, schools } from "./course.js";
import { audit } from "./production.js";
const guard = (ok, message) => {
  if (!ok) throw Error(message);
};
const json = (x) => JSON.stringify(x);
export function previewEdition(original, updated, current, allowed) {
  const [a, b, c] = [original, updated, current].map((x) => validate(x, true));
  const key = (x) =>
    allowed.find((k) => schools[k] === x.school && x.code === k + "-01");
  guard(
    key(a) && key(b) === key(a) && key(c) && a.version !== b.version,
    "Select two different master versions from an assigned institution.",
  );
  const same = (x) =>
    x.title === a.title &&
    x.language === a.language &&
    x.count === a.count &&
    x.classes.length === a.classes.length &&
    x.classes.every((r, i) => r.focus && r.ids.length === 1 && r.ids[0] === i);
  guard(
    [a, b, c].every(same) && json(a.outcomes) === json(b.outcomes),
    "Check title, language, outcomes and lesson structure. Use syllabus review for structural changes.",
  );
  const index = (x) => new Map(x.classes.map((r, i) => [r.focus, i]));
  const maps = [a, b, c].map(index);
  guard(
    maps.every((m) => m.size === a.classes.length),
    "Every lesson needs a unique focus.",
  );
  const changes = [],
    preserved = [];
  const next = structuredClone(c);
  c.classes.forEach(({ focus }, i) => {
    const [u, v] = maps.map((m) => m.get(focus));
    guard(
      u !== undefined &&
        v !== undefined &&
        a.outcomes[u] === b.outcomes[v] &&
        a.outcomes[u] === c.outcomes[i],
      "Check lesson identity and outcomes before updating.",
    );
    const old = a.classes[u].content,
      master = b.classes[v].content,
      local = c.classes[i].content,
      draft = next.classes[i].content;
    const compare = (before, after, here, out, k, field, locked) => {
      const item = {
        lesson: i + 1,
        field,
        previous: before[k],
        incoming: after[k],
        local: here[k],
      };
      if (here[k] === after[k]) return;
      if (before[k] === after[k]) {
        preserved.push(item);
        return;
      }
      const state =
        before[k] !== here[k] ? "Conflict" : locked ? "Local only" : "Proposed";
      changes.push({ ...item, state });
      if (state === "Proposed") out[k] = after[k];
    };
    for (const k of ["title", ...materials])
      compare(old, master, local, draft, k, k, ["lab", "reading"].includes(k));
    local.slides.forEach((slide, n) => {
      const s = old.slides[n],
        t = master.slides[n];
      guard(
        s.title === t.title &&
          s.title === slide.title &&
          s.kind === t.kind &&
          t.kind === slide.kind,
        "Slide identity changed. Review layout changes manually.",
      );
      for (const k of fields)
        compare(
          s,
          t,
          slide,
          draft.slides[n],
          k,
          "Slide " + (n + 1) + " · " + k,
          k === "support",
        );
    });
  });
  const metadata = ["source", "rights", "board", "delivery", "level"].filter(
    (k) => a[k] !== b[k],
  );
  return {
    changes,
    preserved,
    metadata,
    apply(version) {
      guard(
        !metadata.length &&
          !changes.some((x) => x.state === "Conflict") &&
          changes.some((x) => x.state === "Proposed"),
        "Resolve conflicts and rights changes before applying a shared update.",
      );
      guard(
        typeof version === "string" &&
          version.trim() &&
          version.trim() !== c.version,
        "Use a fresh local edition name.",
      );
      return validate(
        {
          ...next,
          version: version.trim(),
          rights: "Pending review · " + c.rights,
        },
        true,
      );
    },
  };
}

export async function readChoice(file) {
  guard(
    file && file.size <= 8000000 && /\.h5p$/i.test(file.name),
    "Select a permitted H5P file up to 8 MB.",
  );
  const { parts } = await readParts(
    file,
    (name) => ["h5p.json", "content/content.json"].includes(name),
    600000,
  );
  const read = (name) => JSON.parse(parts.get(name));
  const meta = await read("h5p.json");
  guard(
    meta.mainLibrary === "H5P.MultiChoice",
    "Only H5P.MultiChoice text items are supported.",
  );
  const body = await read("content/content.json");
  guard(
    !body.media &&
      Array.isArray(body.answers) &&
      body.answers.length >= 2 &&
      body.answers.length <= 8 &&
      body.answers.filter((x) => x.correct === true).length === 1,
    "Choose a text-only item with one correct answer.",
  );
  const clean = (t) => {
    guard(typeof t === "string", "Missing question text.");
    const value = t
      .replace(/<\/?(?:p|b|strong|em|i|br)\s*\/?>/gi, " ")
      .replace(/&amp;/g, "&")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    guard(
      value && !/[<>]/.test(value) && value.length <= 600,
      "Use short plain text without embedded resources.",
    );
    return value;
  };
  const choices = body.answers.map((x) => clean(x.text));
  guard(new Set(choices).size === choices.length, "Duplicate options.");
  const quiz = [
    clean(body.question),
    ...choices.map((x, i) => i + 1 + ". " + x),
  ].join("\n");
  guard(quiz.length <= 2600, "Shorten this question.");
  return {
    quiz,
    answer: choices[body.answers.findIndex((x) => x.correct === true)],
    choices,
  };
}
export function editionPanel(
  root,
  c,
  i,
  safe,
  download,
  allowed,
  fresh,
  changed,
) {
  root.replaceChildren();
  const add = (p, tag, text = "") => {
    const el = document.createElement(tag);
    el.textContent = text;
    p.append(el);
    return el;
  };
  const field = (p, label, type) => {
    const input = add(add(p, "label", label), "input");
    input.type = type;
    return input;
  };
  const details = (title) => {
    const d = add(root, "details");
    add(d, "summary", title);
    return d;
  };
  const metrics = add(root, "div");
  metrics.className = "studioMetrics";
  const summary = () => {
    metrics.replaceChildren();
    const flags = audit(c);
    for (const [label, value] of [
      ["Classes", c.classes.length],
      ["Slides", c.classes.length * c.count],
      ["Teaching hours", +((c.classes.length * c.minutes) / 60).toFixed(1)],
      ["Review flags", flags.length],
    ]) {
      const card = add(metrics, "div");
      add(card, "small", label);
      add(card, "strong", value);
    }
  };
  summary();
  const d = details("Compare master and local editions");
  add(
    d,
    "p",
    "The open course is the local copy. Choose the original and revised master staff files. Local lab instructions, reading and slide support stay protected. Review new wording and permissions before saving.",
  );
  const files = ["Original master", "Revised master"].map((text) => {
    const el = field(d, text, "file");
    el.accept = ".json";
    return el;
  });
  const preview = add(d, "button", "Preview changes"),
    output = add(d, "div");
  d.oninput = (e) => {
    if (files.includes(e.target)) output.replaceChildren();
  };
  preview.onclick = safe(async () => {
    output.replaceChildren();
    const source = await Promise.all(
      files.map(async (input) => {
        const f = input.files[0];
        guard(
          f && f.size <= 12000000,
          "Choose both staff files, up to 12 MB each.",
        );
        return JSON.parse(await f.text());
      }),
    );
    const snapshot = json(c),
      report = previewEdition(...source, c, allowed);
    add(
      output,
      "h3",
      report.changes.length +
        " changes · " +
        report.preserved.length +
        " local differences retained",
    );
    if (report.metadata.length)
      add(
        output,
        "p",
        "Review source or rights changes first · " + report.metadata.join(", "),
      );
    for (const x of report.changes.slice(0, 200)) {
      const row = add(output, "details");
      add(row, "summary", x.state + " · Lesson " + x.lesson + " · " + x.field);
      for (const [name, val] of [
        ["Current", x.local],
        ["Master", x.incoming],
      ]) {
        add(row, "strong", name);
        add(row, "p", val);
      }
    }
    if (report.changes.length > 200)
      add(output, "p", "Download all changes to review the full list.");
    add(output, "button", "Save private comparison").onclick = () =>
      download(
        new Blob([
          json({
            institution: c.school,
            master: source[1].version,
            local: c.version,
            ...report,
          }),
        ]),
        "comparison.json",
      );
    const version = field(output, "New local edition", "text");
    const apply = add(output, "button", "Create private draft");
    apply.disabled =
      !!report.metadata.length ||
      report.changes.some((x) => x.state === "Conflict") ||
      !report.changes.some((x) => x.state === "Proposed");
    apply.onclick = safe(() => {
      guard(snapshot === json(c), "Preview again after editing.");
      const draft = report.apply(version.value);
      if (
        confirm(
          "Save the current course locally and start a separate draft? Keep both files private.",
        )
      ) {
        download(new Blob([snapshot]), "before-update.json");
        fresh(draft);
      }
    });
  });
  const h = details("Import and try an H5P question");
  add(
    h,
    "p",
    "Single-answer H5P.MultiChoice text only. The preview omits media, scripts, feedback and scoring rules. Check rights, answer and marking guide before use.",
  );
  const input = field(h, "Permitted H5P package", "file");
  input.accept = ".h5p";
  const panel = add(h, "div");
  input.onchange = safe(async () => {
    panel.replaceChildren();
    const q = await readChoice(input.files[0]);
    add(panel, "p", q.quiz);
    const feedback = add(panel, "output");
    for (const choice of q.choices)
      add(panel, "button", choice).onclick = () =>
        (feedback.textContent = choice === q.answer ? "Correct" : "Try again");
    const ref = field(panel, "Permission reference", "text");
    ref.maxLength = 80;
    add(panel, "button", "Replace lesson quiz and private key").onclick = safe(
      () => {
        guard(ref.value.trim(), "Enter the permission reference.");
        if (
          !confirm(
            "Replace the quiz and key? Check the slides and marking guide manually.",
          )
        )
          return;
        const row = c.classes[i].content;
        const notes =
          row.slides[0].notes + "\nH5P question · " + ref.value.trim();
        guard(
          notes.length <= 1600,
          "Make room in the first slide notes for attribution.",
        );
        row.quiz = q.quiz;
        row.answer = q.answer;
        row.slides[0].notes = notes;
        changed();
      },
    );
  });
  return summary;
}
