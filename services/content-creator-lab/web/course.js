export const schools = {
  unipathway: "UniPathway",
  skillfinch: "SkillFinch",
  aldermere: "Aldermere College",
  traindirekt: "TrainDirekt",
  quantminster: "Quantminster Academy",
  stemcoach: "StemCoach",
  aviation: "Aviation Academy",
  dispatchdeck: "DispatchDeck",
  lessonahead: "LessonAhead",
  ilmvero: "Ilmvero",
};
export const materials = [
  "explanation",
  "workedExample",
  "activity",
  "lab",
  "misconception",
  "quiz",
  "answer",
  "homework",
  "markScheme",
  "rubric",
  "revision",
  "narration",
  "reading",
];
export const fields = ["title", "body", "notes", "support"];
export const meta = [
  "title",
  "school",
  "board",
  "code",
  "version",
  "source",
  "rights",
  "language",
  "support",
  "level",
  "delivery",
];
export function check(ok, msg = "Check all required fields") {
  if (!ok) throw Error(msg);
}
const str = (v, max = 300) =>
  typeof v === "string" && v.trim() && v.length <= max;
export const kinds = {
  text: "Explanation",
  flashcard: "Flashcard · title as prompt",
  checklist: "Checklist · one item per line",
  sequence: "Ordering · enter correct order by line",
  timeline: "Timeline · one event per line",
  decision: "Decision · choice | consequence per line",
  glossary: "Glossary · term | meaning per line",
  recall: "Exact recall · public answer in support",
};
export function slideKind(s) {
  const kind = s.kind ?? "text";
  check(
    typeof kind === "string" && Object.hasOwn(kinds, kind),
    "Unknown slide type",
  );
  const lines = s.body.split("\n").filter((x) => x.trim());
  if (["decision", "glossary"].includes(kind))
    check(
      lines.every(
        (x) => x.split("|").length === 2 && x.split("|").every((v) => v.trim()),
      ),
      "Use label | explanation on each line",
    );
  if (["sequence", "decision"].includes(kind))
    check(
      lines.length >= 2 &&
        new Set(lines.map((x) => x.split("|")[0].trim())).size === lines.length,
      "Use at least two distinct options",
    );
  return kind === "text" ? {} : { kind };
}
export function lesson(l, n) {
  check(
    l &&
      str(l.title) &&
      materials.every((k) => str(l[k], 3000)) &&
      Array.isArray(l.slides) &&
      l.slides.length === n,
    "Check class details and slide count",
  );
  for (const s of l.slides)
    check(
      s &&
        fields.every((k) =>
          str(s[k], k === "title" ? 80 : k === "notes" ? 1600 : 400),
        ),
      "Check slide titles (80), text (400), notes (1600) and translations (400)",
    );
  return {
    title: l.title,
    ...pick(l, materials),
    slides: l.slides.map((s) => ({ ...pick(s, fields), ...slideKind(s) })),
  };
}
function pick(o, keys) {
  return Object.fromEntries(keys.map((k) => [k, o[k]]));
}
export function outline(c) {
  check(
    c && meta.every((k) => str(c[k], 600)),
    "Complete course, source and reuse details",
  );
  check(
    ["weeks", "frequency", "minutes", "count"].every(
      (k) => Number.isInteger(c[k]) && c[k] > 0,
    ) &&
      c.minutes <= 240 &&
      c.count >= 3 &&
      c.count <= 30 &&
      c.minutes >= c.count &&
      c.weeks * c.frequency <= 120,
    "Use up to 120 classes and 3–30 slides, at least one minute each",
  );
  check(
    Array.isArray(c.outcomes) &&
      c.outcomes.length > 0 &&
      c.outcomes.length <= 250 &&
      c.outcomes.every((v) => str(v, 500)) &&
      new Set(c.outcomes).size === c.outcomes.length,
    "Enter up to 250 distinct outcomes, one per line",
  );
  return {
    ...pick(c, [...meta, "weeks", "frequency", "minutes", "count", "outcomes"]),
    classes: Array.from({ length: c.weeks * c.frequency }, (_, i) => ({
      ids: Array.from(
        {
          length: Math.max(
            1,
            Math.floor(
              ((i + 1) * c.outcomes.length) / (c.weeks * c.frequency),
            ) - Math.floor((i * c.outcomes.length) / (c.weeks * c.frequency)),
          ),
        },
        (_, j) =>
          Math.floor((i * c.outcomes.length) / (c.weeks * c.frequency)) + j,
      ),
    })),
  };
}
export function validate(c, complete = false) {
  const clean = outline(c);
  check(c.classes?.length === clean.classes.length);
  const covered = new Set();
  clean.classes = clean.classes.map((_, i) => {
    const { ids, content, focus = "" } = c.classes[i];
    check(
      Array.isArray(ids) &&
        ids.length &&
        ids.every((j) => Number.isInteger(j) && c.outcomes[j]),
      "Assign valid outcomes to every class",
    );
    if (content) ids.forEach((j) => covered.add(j));
    check(!complete || content, "Finish every class before submission");
    check(
      typeof focus === "string" && focus.length <= 300,
      "Use at most 300 characters for class focus",
    );
    return {
      ids,
      focus,
      ...(content ? { content: lesson(content, c.count) } : {}),
    };
  });
  check(
    !complete || covered.size === c.outcomes.length,
    "Unmapped outcomes remain",
  );
  return clean;
}
export function timing(c, i) {
  return Math.floor(c.minutes / c.count) + (i < c.minutes % c.count ? 1 : 0);
}
export const studentKeys = [
  "explanation",
  "workedExample",
  "activity",
  "lab",
  "quiz",
  "homework",
  "revision",
  "reading",
];
export function learner(c) {
  return {
    title: c.title,
    version: c.version,
    outcomes: c.outcomes,
    classes: c.classes.map(({ ids, content: l }) => ({
      ids,
      title: l.title,
      ...pick(l, studentKeys),
      slides: l.slides.map((s) => ({
        ...pick(s, ["title", "body", "support"]),
        ...slideKind(s),
      })),
    })),
  };
}
