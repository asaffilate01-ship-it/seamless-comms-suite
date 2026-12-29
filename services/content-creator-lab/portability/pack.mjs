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
  zip.forEach((_,f)=>{f.date=new Date('2000-01-01T00:00:00Z')});
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

// Staff-only item interchange draft. The scoring key is intentionally included.
export async function questionArchive(bank) {
  const zip = new JSZip();
  const resources = bank.map(({ prompt, options, key, numeric, rubric }) => {
    const id =
      "ITEM_" +
      createHash("sha256")
        .update(JSON.stringify([prompt, options, key, numeric, rubric]))
        .digest("hex")
        .slice(0, 20);
    const path = id + ".xml";
    if(typeof rubric==='string'&&rubric.trim()){
      zip.file(path,`<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="${id}" title="Written response" adaptive="false" time-dependent="false">
<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="string"/>
<qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float" external-scored="human"/>
<qti-item-body><qti-rubric-block view="scorer"><p>${escapeXML(rubric)}</p></qti-rubric-block><qti-extended-text-interaction response-identifier="RESPONSE"><qti-prompt>${escapeXML(prompt)}</qti-prompt></qti-extended-text-interaction></qti-item-body>
</qti-assessment-item>`)
    }else if(Number.isFinite(numeric)){
      zip.file(path,`<?xml version="1.0" encoding="UTF-8"?>
<qti-assessment-item xmlns="http://www.imsglobal.org/xsd/imsqtiasi_v3p0" identifier="${id}" title="Numeric practice" adaptive="false" time-dependent="false">
<qti-response-declaration identifier="RESPONSE" cardinality="single" base-type="float"><qti-correct-response><qti-value>${numeric}</qti-value></qti-correct-response></qti-response-declaration>
<qti-outcome-declaration identifier="SCORE" cardinality="single" base-type="float"><qti-default-value><qti-value>0</qti-value></qti-default-value></qti-outcome-declaration>
<qti-item-body><p>${escapeXML(prompt)} <qti-text-entry-interaction response-identifier="RESPONSE" expected-length="16"/></p></qti-item-body>
<qti-response-processing><qti-response-condition><qti-response-if><qti-equal tolerance-mode="exact"><qti-variable identifier="RESPONSE"/><qti-correct identifier="RESPONSE"/></qti-equal><qti-set-outcome-value identifier="SCORE"><qti-base-value base-type="float">1</qti-base-value></qti-set-outcome-value></qti-response-if></qti-response-condition></qti-response-processing>
</qti-assessment-item>`)
    }else zip.file(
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
  zip.forEach((_,f)=>{f.date=new Date('2000-01-01T00:00:00Z')});
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

// Split a validated edition into independent SCOs. Each SCO carries only its own outcomes.
export async function sequencePackage(draft) {
  const c = validate(draft, true);
  const zip = new JSZip(),
    items = [],
    resources = [],
    hash = createHash("sha256");
  for (const [n, row] of c.classes.entries()) {
    const ids = [...new Set(row.ids)];
    const part = {
      ...c,
      classes: [{ ...row, ids: ids.map((_, k) => k) }],
      outcomes: ids.map((i) => c.outcomes[i]),
      weeks: 1,
      frequency: 1,
    };
    const page = handout(part, track, true);
    const key = "S" + (n + 1),
      file = key + ".html";
    hash.update(page);
    zip.file(file, page);
    items.push(
      `<item identifier="I${key}" identifierref="R${key}"><title>${n + 1}. ${escapeXML(row.content.title)}</title><imsss:sequencing><imsss:deliveryControls tracked="true" completionSetByContent="true"/></imsss:sequencing></item>`,
    );
    resources.push(
      `<resource identifier="R${key}" type="webcontent" adlcp:scormType="sco" href="${file}"><file href="${file}"/></resource>`,
    );
  }
  const title = escapeXML(
    c.school + " · " + c.title + " · " + c.version + " · Draft",
  );
  zip.file(
    "imsmanifest.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
 <manifest identifier="OQSEQ${hash.update(title).digest("hex").slice(0, 24)}" version="1.0" xmlns="http://www.imsglobal.org/xsd/imscp_v1p1" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3" xmlns:imsss="http://www.imsglobal.org/xsd/imsss">
 <metadata><schema>ADL SCORM</schema><schemaversion>2004 4th Edition</schemaversion></metadata>
 <organizations default="ORG"><organization identifier="ORG" structure="hierarchical"><title>${title}</title>
 ${items.join("\n")}
 <imsss:sequencing><imsss:controlMode choice="false" flow="true" forwardOnly="false"/></imsss:sequencing>
 </organization></organizations>
 <resources>${resources.join("\n")}</resources></manifest>`,
  );
  zip.forEach((_,f)=>{f.date=new Date('2000-01-01T00:00:00Z')});
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
