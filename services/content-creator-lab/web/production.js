import { validate } from "./course.js";
const guard = (ok, message) => {
  if (!ok) throw Error(message);
};
export function audit(c) {
  const warnings = [],
    seen = new Map();
  try {
    validate(c, true);
  } catch (e) {
    warnings.push({ issue: e.message });
  }
  c.classes.forEach(({ content: l, ids }, n) => {
    const lesson = n + 1;
    if (ids.length !== 1 || ids[0] !== n)
      warnings.push({
        lesson,
        issue: "Check outcome alignment before transfer",
      });
    for (const k of ["rubric", "quiz", "markScheme"]) {
      const key = k + " " + l[k].trim().toLowerCase();
      if (seen.has(key))
        warnings.push({
          lesson,
          issue: k + " repeats lesson " + seen.get(key),
        });
      else seen.set(key, lesson);
    }
    l.slides.forEach((s, i) => {
      const warn = (issue) => warnings.push({ lesson, slide: i + 1, issue });
      if (s.kind && s.kind !== "text")
        warn("Interactive slide requires offline export");
      if (s.body.length > 320) warn("Check readability on a phone");
      if (s.support === s.body) warn("Check repeated support text");
      if (
        /\b(?:correct answer|answer key|mark scheme)\s*[:=]/i.test(
          s.body + " " + s.support,
        )
      )
        warn("Check for public answer disclosure");
    });
  });
  return warnings;
}
export async function extract(
  file,
  zip = globalThis.JSZip,
  Parser = globalThis.DOMParser,
) {
  guard(
    file.size <= 8000000 && /\.(docx|pptx)$/i.test(file.name),
    "Choose a DOCX or PPTX up to 8 MB.",
  );
  const doc = /\.docx$/i.test(file.name);
  const archive = await zip.loadAsync(await file.arrayBuffer());
  const parts = Object.values(archive.files)
    .filter((x) =>
      doc
        ? x.name === "word/document.xml"
        : /^ppt\/slides\/slide[1-9]\d*\.xml$/.test(x.name),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  guard(
    parts.length > 0 && parts.length <= 120,
    "Choose up to 120 slides or a document with text.",
  );
  let bytes = 0;
  const result = [];
  for (const part of parts) {
    const xml = await new Promise((resolve, reject) => {
      const chunks = [];
      part
        .internalStream("uint8array")
        .on("data", function (chunk) {
          bytes += chunk.length;
          if (bytes > 4000000) {
            this.pause();
            reject(Error("Document text exceeds 4 MB."));
            return;
          }
          chunks.push(chunk);
        })
        .on("error", reject)
        .on("end", () => resolve(new Blob(chunks).text()))
        .resume();
    });
    guard(!/<!DOCTYPE|<!ENTITY/i.test(xml), "Unsupported markup");
    const d = new Parser().parseFromString(xml, "application/xml");
    guard(!d.querySelector("parsererror"), "Invalid document");
    for (const p of d.getElementsByTagNameNS("*", "p")) {
      const value = Array.from(
        p.getElementsByTagNameNS("*", "t"),
        (node) => node.textContent,
      )
        .join("")
        .trim();
      if (value) result.push({ value, part: part.name });
      guard(result.length <= 1500, "Choose a shorter document");
    }
  }
  guard(result.length, "No text found");
  return result;
}
export function production(root, c, i, j, safe, download, commit) {
  root.replaceChildren();
  function add(tag, text, parent = root) {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  }
  add("summary", "Reuse, import and quality checks");
  add(
    "p",
    "Use material you own or have permission to adapt. Only selected text is copied. Formatting and document permissions are lost. Inspect hidden or sensitive content before use. Imports stay on this device until saved.",
  );
  const source = add("select", "");
  source.setAttribute("aria-label", "Reuse a slide from this course");
  const slides = [];
  c.classes.forEach(({ content: l }, a) =>
    l.slides.forEach((s, b) => {
      slides.push(s);
      add("option", a + 1 + "." + (b + 1) + " · " + s.title, source);
    }),
  );
  const slide = c.classes[i].content.slides[j];
  add("button", "Copy into current slide").onclick = safe(() => {
    if (!confirm("Replace this slide, including its private notes?")) return;
    c.classes[i].content.slides[j] = structuredClone(
      slides[source.selectedIndex],
    );
    commit();
  });
  const file = add("input", "");
  file.type = "file";
  file.accept = ".docx,.pptx";
  file.setAttribute("aria-label", "Import local Office text");
  const panel = add("section", "");
  file.onchange = safe(async () => {
    panel.replaceChildren();
    const f = file.files[0];
    if (!f) return;
    const rows = await extract(f);
    if (!panel.isConnected) return;
    const pick = add("select", "", panel);
    pick.setAttribute("aria-label", "Select text");
    rows.forEach(({ value }, n) =>
      add("option", n + 1 + " · " + value.slice(0, 65), pick),
    );
    const preview = add("textarea", "", panel);
    preview.setAttribute("aria-label", "Review text before inserting");
    pick.onchange = () => (preview.value = rows[pick.selectedIndex].value);
    pick.onchange();
    const label = add("label", "Source and permission reference ", panel);
    const ref = add("input", "", label);
    ref.maxLength = 100;
    add("button", "Replace current slide body", panel).onclick = safe(() => {
      const text = preview.value.trim(),
        reference = ref.value.trim();
      guard(
        reference && text && text.length <= 400,
        "Provide permission details and 1–400 characters.",
      );
      const notes =
        slide.notes +
        "\nSource · " +
        reference +
        " · " +
        rows[pick.selectedIndex].part +
        " · paragraph " +
        (pick.selectedIndex + 1);
      guard(
        notes.length <= 1600,
        "Shorten notes to make room for attribution.",
      );
      if (
        !confirm(
          "Replace the current public slide text and record attribution in private notes?",
        )
      )
        return;
      slide.body = text;
      slide.notes = notes;
      delete slide.kind;
      commit();
    });
  });
  const report = add("section", "");
  report.setAttribute("aria-live", "polite");
  add("button", "Check current course").onclick = safe(() => {
    const warnings = audit(c);
    report.replaceChildren();
    add(
      "p",
      warnings.length +
        " automated flags. Check rights, accuracy, accessibility and assessment independently.",
      report,
    );
    for (const w of warnings.slice(0, 20))
      add(
        "p",
        [w.lesson, w.slide, w.issue].filter(Boolean).join(" · "),
        report,
      );
    add("button", "Download all findings", report).onclick = () =>
      download(
        new Blob([JSON.stringify({ version: c.version, warnings }, null, 2)]),
        "quality.json",
      );
  });
}
