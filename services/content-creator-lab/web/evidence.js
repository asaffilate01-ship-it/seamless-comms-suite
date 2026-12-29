import { schools, validate } from "./course.js";
const requireValue = (ok, msg) => {
  if (!ok) throw Error(msg);
};
export function canonical(raw) {
  const u = new URL(raw);
  requireValue(
    u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      [
        "www.youtube.com",
        "youtube.com",
        "m.youtube.com",
        "youtu.be",
        "music.youtube.com",
      ].includes(u.host),
    "Use a YouTube HTTPS address.",
  );
  const id =
    u.host === "youtu.be"
      ? u.pathname.slice(1)
      : u.pathname === "/watch"
        ? u.searchParams.get("v")
        : u.pathname.replace(/^\/(shorts|embed|live)\//, "");
  requireValue(/^[\w-]{11}$/.test(id), "Choose a single video.");
  return "https://www.youtube.com/watch?v=" + id;
}
export const time = (at) =>
  new Date(Math.floor(at) * 1000).toISOString().slice(11, 19);
export function parseTrack(raw) {
  requireValue(
    typeof raw === "string" && raw.length <= 4000000,
    "Split tracks over 4 MB.",
  );
  if (raw.trimStart().startsWith("[")) return checkCues(JSON.parse(raw));
  const cues = [];
  for (const block of raw.replaceAll("\r", "").split(/\n[ \t]*\n/)) {
    const lines = block.split("\n"),
      i = lines.findIndex((line) => line.includes("-->"));
    if (i < 0) continue;
    const m = lines[i].match(
      /^(?:(\d{1,2}):)?([0-5]\d):([0-5]\d)[.,](\d{3})\s+-->\s+\d/,
    );
    requireValue(m, "Check the timestamp in your VTT or SRT file.");
    const text = lines
      .slice(i + 1)
      .join(" ")
      .replace(/<[^>]*>/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (text && text !== cues.at(-1)?.text)
      cues.push({
        at:
          Number(m[1] || 0) * 3600 +
          Number(m[2]) * 60 +
          Number(m[3]) +
          Number(m[4]) / 1000,
        text,
        kind: "caption",
      });
  }
  return checkCues(cues);
}
export function checkCues(cues) {
  requireValue(
    Array.isArray(cues) &&
      cues.length > 0 &&
      cues.length <= 50000 &&
      cues.every(
        (c) =>
          Number.isFinite(c?.at) &&
          c.at >= 0 &&
          c.at < 86400 &&
          ["speech", "caption", "ocr"].includes(c.kind) &&
          typeof c.text === "string" &&
          c.text.trim() &&
          c.text.length <= 6000,
      ),
    "Use timestamped VTT, SRT or intake JSON with 1–50,000 valid cues.",
  );
  return cues
    .map(({ at, text, kind }) => ({ at, text, kind }))
    .sort((a, b) => a.at - b.at);
}
const stop = new Set(
  "the with and from into for how use explain describe identify demonstrate analyse compare evaluate apply understand this that each using what are can".split(
    " ",
  ),
);
function terms(text) {
  return new Set(
    (
      text
        .normalize("NFKC")
        .toLowerCase()
        .match(/[\p{L}\p{N}]+/gu) || []
    ).filter((w) => !stop.has(w) && w.length >= 2),
  );
}
export function align(outcomes, sources) {
  requireValue(
    outcomes.length &&
      outcomes.length <= 120 &&
      new Set(outcomes).size === outcomes.length &&
      outcomes.every((x) => x.trim() && x.length <= 500),
    "Use 1–120 distinct outcomes, one per line.",
  );
  requireValue(
    sources.length &&
      sources.length <= 12 &&
      new Set(sources.map((x) => x.label)).size === sources.length,
    "Use 1–12 distinct sources.",
  );
  const windows = sources.map((source) => {
    const groups = new Map();
    for (const c of source.cues) {
      const key = Math.floor(c.at / 30);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(c);
    }
    return Array.from(groups.values(), (cs) => ({
      cs,
      words: terms(cs.map((c) => c.text).join(" ")),
    }));
  });
  return outcomes.map((goal) => {
    const words = [...terms(goal)];
    const matches = windows.map((chunks, n) => {
      let top = 0,
        best;
      for (const chunk of chunks) {
        const score = words.filter((w) => chunk.words.has(w)).length;
        if (score > top) {
          top = score;
          best = chunk;
        }
      }
      if (
        !best ||
        top < Math.min(words.length, Math.max(1, Math.ceil(words.length / 2)))
      )
        return null;
      const cue = best.cs.find((c) => words.some((w) => terms(c.text).has(w)));
      return {
        source: n,
        at: cue.at,
        kind: cue.kind,
        text: cue.text.slice(0, 420),
        hits: top,
        terms: words.length,
      };
    });
    const found = matches.filter(Boolean);
    const numbers = found
      .map((c) => c.text.match(/\d+(?:[.,]\d+)?%?/g)?.join(" "))
      .filter(Boolean);
    const flags = [];
    if (!found.length) flags.push("No match");
    if (found.length === 1) flags.push("Single source");
    if (new Set(numbers).size > 1) flags.push("Compare figures");
    if (
      new Set(found.map((c) => /\b(not|never|nicht|kein|no)\b/i.test(c.text)))
        .size > 1
    )
      flags.push("Check wording");
    return { goal, matches, flags };
  });
}
export function draft(org, meta, rows) {
  requireValue(
    Object.hasOwn(schools, org) && meta.authorised === true,
    "Confirm rights and school.",
  );
  const classes = rows.map(({ goal, lesson, decision, refs, lab }, i) => {
    requireValue(
      lesson &&
        decision?.trim() &&
        decision.length <= 650 &&
        refs?.length <= 12,
      "Resolve every outcome and add original teaching material.",
    );
    const source = refs.length
      ? refs.map((r) => "V" + (r.source + 1) + " " + time(r.at)).join(", ")
      : "Gap filled by author";
    const notes = (
      source +
      " · " +
      decision +
      "\n" +
      lesson.slides[0].notes
    ).slice(0, 1600);
    const content = {
      ...lesson,
      slides: lesson.slides.map((s, j) => (j ? s : { ...s, notes })),
    };
    if (lab) content.lab = lab + " " + content.lab;
    return { ids: [i], focus: goal.slice(0, 270) + " · " + (i + 1), content };
  });
  return validate(
    {
      title: meta.title,
      school: schools[org],
      code: org + "-01",
      board: meta.board,
      version: meta.version,
      source: meta.reference,
      rights: meta.rights,
      language: meta.language || "English",
      support: "Accessible text and guided practice",
      level: meta.level,
      delivery: "Hybrid",
      minutes: meta.minutes,
      frequency: 1,
      weeks: rows.length,
      count: 6,
      outcomes: rows.map((x) => x.goal),
      classes,
    },
    true,
  );
}
