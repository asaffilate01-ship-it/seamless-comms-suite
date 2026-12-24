// An outcome ID stays fixed when its wording changes. Never align by row number.
export function manifest(c) {
  const seen = new Set();
  return {
    school: c.school,
    course: c.title,
    version: c.version,
    source: c.source,
    assessment: c.board,
    outcomes: c.classes.map(({ focus, content }, i) => {
      const key = focus || content.title;
      if (!key || seen.has(key))
        throw Error("Give each class a distinct topic before comparison.");
      seen.add(key);
      return { key, objective: c.outcomes[i] };
    }),
  };
}
export function compare(c, next) {
  const before = manifest(c);
  const valid = (x, max = 600) =>
    typeof x === "string" && x.trim() && x.length <= max;
  if (
    next.school !== before.school ||
    next.course !== before.course ||
    !valid(next.version) ||
    next.version === before.version ||
    !valid(next.source) ||
    !valid(next.assessment) ||
    !Array.isArray(next.outcomes) ||
    !next.outcomes.length ||
    next.outcomes.length > 120 ||
    next.outcomes.some(
      (x) => !valid(x?.key, 300) || !valid(x.objective, 500),
    ) ||
    new Set(next.outcomes.map((x) => x.key)).size !== next.outcomes.length ||
    new Set(next.outcomes.map((x) => x.objective)).size !== next.outcomes.length
  )
    throw Error(
      "Check institution, course, new version, source, assessment and unique outcomes (1–120 per block).",
    );
  const old = new Map(before.outcomes.map((x, i) => [x.key, i]));
  const actions = next.outcomes.map(({ key, objective }) => {
    const index = old.get(key);
    old.delete(key);
    const action =
      index === undefined
        ? "Create"
        : before.outcomes[index].objective === objective
          ? "Retain"
          : "Update";
    return { key, index, action, objective };
  });
  return {
    actions,
    removed: [...old.keys()],
    assessment: before.assessment !== next.assessment,
    source: before.source !== next.source,
  };
}
export function fork(c, next, blank) {
  const report = compare(c, next);
  const out = structuredClone(c);
  out.version = next.version;
  out.source = next.source;
  out.board = next.assessment;
  out.rights = "Pending rights and academic review";
  out.outcomes = next.outcomes.map((x) => x.objective);
  out.classes = report.actions.map(({ action, key, index }, i) => ({
    ids: [i],
    focus: key,
    content: action === "Retain" ? out.classes[index].content : blank(key),
  }));
  if (out.classes.length % out.frequency) out.frequency = 1;
  out.weeks = out.classes.length / out.frequency;
  return out;
}
