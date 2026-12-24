import JSZip from "jszip";
import { createHash } from "node:crypto";
import { handout } from "../curriculum/player.mjs";
import { validate } from "../web/course.js";
import { track } from "./track.mjs";

const escapeXML = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "");
export async function packCourse(draft, format) {
  if (!["scorm12", "scorm2004"].includes(format))
    throw Error("Unsupported edition");
  const c = validate(draft, true),
    modern = format === "scorm2004";
  const title = escapeXML(
    c.school + " · " + c.title + " · " + c.version + " · Draft",
  );
  const page = handout(c, track, modern);
  const id =
    "OQ" +
    createHash("sha256")
      .update(page + format + title)
      .digest("hex")
      .slice(0, 24);
  const manifest = `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${id}" version="1.0" xmlns="${modern ? "http://www.imsglobal.org/xsd/imscp_v1p1" : "http://www.imsproject.org/xsd/imscp_rootv1p1p2"}" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_${modern ? "v1p3" : "rootv1p2"}">
<metadata><schema>ADL SCORM</schema><schemaversion>${modern ? "2004 4th Edition" : "1.2"}</schemaversion></metadata>
<organizations default="ORG"><organization identifier="ORG"><title>${title}</title>
<item identifier="LESSONS" identifierref="COURSE"><title>${title}</title></item>
</organization></organizations>
<resources><resource identifier="COURSE" type="webcontent" adlcp:${modern ? "scormType" : "scormtype"}="sco" href="index.html"><file href="index.html"/></resource></resources>
</manifest>`;
  const zip = new JSZip();
  zip.file("imsmanifest.xml", manifest);
  zip.file("index.html", page);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

// Staff-only item interchange draft. The scoring key is intentionally included.
export async function questionArchive(bank) {
  const zip = new JSZip();
  const resources = bank.map(({ prompt, options, key }) => {
    const id =
      "ITEM_" +
      createHash("sha256")
        .update(JSON.stringify([prompt, options, key]))
        .digest("hex")
        .slice(0, 20);
    const path = id + ".xml";
    zip.file(
      path,
      `<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="${id}" title="Independent practice" adaptive="false" time-dependent="false">
<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="identifier"><qti-correct-response><qti-value>C${key}</qti-value></qti-correct-response></qti-response-declaration>
<qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"><qti-default-value><qti-value>0</qti-value></qti-default-value></qti-outcome-declaration>
<qti-item-body><qti-choice-interaction response-identifier="RESPONSE" shuffle="true" max-choices="1"><qti-prompt>${escapeXML(prompt)}</qti-prompt>
${options.map((v, i) => `<qti-simple-choice identifier="C${i}">${escapeXML(v)}</qti-simple-choice>`).join("\n")}
</qti-choice-interaction></qti-item-body>
<qti-response-processing template="https://purl.imsglobal.org/spec/qti/v3p0/rptemplates/match_correct"/>
</qti-assessment-item>`,
    );
    return `<resource identifier="R_${id}" type="imsqti_item_xmlv3p0" href="${path}"><file href="${path}"/></resource>`;
  });
  if (!resources.length) throw Error("Empty bank");
  zip.file(
    "imsmanifest.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<manifest xmlns="http://www.imsglobal.org/xsd/imscp_v1p1" identifier="STAFF_PRACTICE"><organizations/><resources>${resources.join("\n")}</resources></manifest>`,
  );
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
