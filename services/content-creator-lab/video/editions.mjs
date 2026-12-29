import Zip from "jszip";
import { createHash } from "node:crypto";
import { learner, validate, schools, timing } from "../web/course.js";
import { handout } from "../curriculum/player.mjs";
import { deck, handbook, assessment } from "../exports.js";
import { audit } from "../web/production.js";
const digest = (v) => createHash("sha256").update(v).digest("hex");
const xml = (v) =>
  String(v)
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/gu, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const fields = [
  ["explanation", "Concept"],
  ["workedExample", "Worked example"],
  ["activity", "Class activity"],
  ["lab", "Practical task"],
  ["quiz", "Knowledge check"],
  ["homework", "Assignment"],
  ["revision", "Revision"],
  ["reading", "Further study"],
];
export async function textbook(course) {
  const c = learner(validate(course, true));
  const lang =
    { English: "en", Deutsch: "de", Urdu: "ur" }[course.language] || "und";
  const zip = new Zip();
  const title =
    xml(c.title) +
    " · " +
    xml(course.school) +
    " · " +
    xml(c.version) +
    " · Draft";
  const page = (name, body) =>
    `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" dir="${lang === "ur" ? "rtl" : "ltr"}"><head><title>${name}</title><style>body{line-height:1.55;margin:5%}h2{color:#107263}p{white-space:pre-wrap}aside{border-inline-start:4px solid #107263;padding:1em}</style></head><body><p>${title}</p><h1>${name}</h1>${body}</body></html>`;
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file(
    "META-INF/container.xml",
    '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
  );
  const contents = [],
    items = [],
    spine = [];
  c.classes.forEach((l, i) => {
    const id = "chapter" + (i + 1),
      name = i + 1 + ". " + xml(l.title);
    contents.push(`<li><a href="${id}.xhtml">${name}</a></li>`);
    items.push(
      `<item id="${id}" href="${id}.xhtml" media-type="application/xhtml+xml"/>`,
    );
    spine.push(`<itemref idref="${id}"/>`);
    zip.file(
      id + ".xhtml",
      page(
        name,
        "<aside>" +
          l.ids.map((k) => xml(c.outcomes[k])).join("<br/>") +
          "</aside>" +
          fields
            .map(([k, h]) => "<h2>" + h + "</h2><p>" + xml(l[k]) + "</p>")
            .join("") +
          '<p><a href="nav.xhtml">Contents</a></p>',
      ),
    );
  });
  zip.file(
    "nav.xhtml",
    page(
      "Contents",
      '<nav epub:type="toc"><ol>' + contents.join("") + "</ol></nav>",
    ),
  );
  zip.file(
    "book.opf",
    `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:sha256:${digest(JSON.stringify([course.school, lang, c]))}</dc:identifier><dc:title>${title}</dc:title><dc:language>${lang}</dc:language><meta property="dcterms:modified">${new Date().toISOString().split(".")[0]}Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${items.join("")}</manifest><spine><itemref idref="nav"/>${spine.join("")}</spine></package>`,
  );
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
export async function edition(org, input, staff) {
  const c = validate(input, true);
  if (
    !Object.hasOwn(schools, org) ||
    c.school !== schools[org] ||
    c.code !== org + "-01"
  )
    throw Error("Institution mismatch");
  const data = learner(c),
    zip = new Zip(),
    files = {};
  const manifest = {
    institution: org,
    title: c.title,
    version: c.version,
    status: "private draft",
    audience: staff ? "staff only" : "learner review",
    edition: digest(JSON.stringify([org, c.language, c.minutes, data])),
    files,
  };
  let size = 0;
  function add(name, bytes) {
    size += Buffer.byteLength(bytes);
    if (size > 96000000) throw Error("Split into modules");
    files[name] = digest(bytes);
    zip.file(name, bytes);
  }
  if (staff) {
    add(
      "private-review.json",
      JSON.stringify(
        {
          course: c,
          checks: audit(c),
          schedule: c.classes.map(({ content: l }, i) => ({
            session: i + 1,
            title: l.title,
            minutes: l.slides.map((_, j) => timing(c, j)),
          })),
        },
        null,
        2,
      ),
    );
  } else {
    add("textbook.epub", await textbook(c));
    add("interactive.html", handout(c));
    add("curriculum.json", JSON.stringify(data, null, 2));
  }
  add(
    staff ? "tutor-guide.docx" : "workbook.docx",
    await handbook(org, c, staff, "draft"),
  );
  add(
    staff ? "marking-guide.docx" : "assessment.docx",
    await assessment(c, staff),
  );
  for (let i = 0; i < c.classes.length; i++) {
    const slides = await deck(org, c, i, staff, "draft");
    add(
      "slides/class-" + String(i + 1).padStart(3, "0") + ".pptx",
      Buffer.from(slides),
    );
  }
  zip.file("manifest.json", JSON.stringify(manifest, null, 2));
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
