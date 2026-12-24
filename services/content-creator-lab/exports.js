import { interactive } from "./activities.js";
import { createRequire } from "node:module";
import { schools, timing, materials, studentKeys } from "./web/course.js";
const require = createRequire(import.meta.url),
  Pptx = require("pptxgenjs"),
  { Document, Packer, Paragraph, HeadingLevel } = require("docx");
export async function deck(org, c, i, staff, state) {
  const ppt = new Pptx();
  ppt.layout = "LAYOUT_WIDE";
  ppt.author = schools[org];
  ppt.title = c.classes[i].content.title;
  const l = c.classes[i].content;
  const accent = [
    "08735E",
    "21629E",
    "844423",
    "125097",
    "085B60",
    "5040B5",
    "205F98",
    "33536D",
    "155B64",
    "0C7940",
  ][Object.keys(schools).indexOf(org)];
  l.slides.forEach((s, j) => {
    const slide = ppt.addSlide();
    slide.background = { color: "F5F7FA" };
    function box(t, x, y, w, h, fontSize, color, more = {}) {
      slide.addText(t, {
        x,
        y,
        w,
        h,
        fontFace: "Arial",
        fontSize,
        color,
        margin: 0,
        fit: "shrink",
        ...more,
      });
    }
    box(
      schools[org] +
        "   /   " +
        state.toUpperCase() +
        "   /   " +
        (staff ? "STAFF" : "CLASS"),
      0.7,
      0.42,
      10,
      0.42,
      14,
      accent,
      { bold: true },
    );
    box(j + 1 + " / " + c.count, 11, 0.42, 1.5, 0.42, 15, accent, {
      align: "right",
    });
    // Progress ribbon and opening panel are editable PowerPoint shapes.
    for (let m = 0; m < c.count; m++)
      slide.addShape(ppt.ShapeType.rect, {
        x: 0.7 + (m * 11.85) / c.count,
        y: 0.93,
        w: 11.85 / c.count - 0.04,
        h: 0.045,
        fill: { color: m <= j ? accent : "CEDBE1" },
        line: { transparency: 100 },
      });
    if (j === 0 || j === 4) {
      slide.addShape(ppt.ShapeType.roundRect, {
        x: 0.68,
        y: 2.48,
        w: 11.89,
        h: 2.55,
        radius: 0.16,
        fill: { color: accent },
        line: { transparency: 100 },
      });
      box(s.title, 0.7, 1.11, 12, 1.22, 33, "132D42", { bold: true });
      box(s.body, 1.1, 2.65, 11, 2.18, 25, "FFFFFF", { bold: true });
    } else {
      box(s.title, 0.7, 1.02, 12, 1.35, 33, "132D42", { bold: true });
      box(s.body, 0.7, 2.55, 11.9, 2.55, 23, "20394D", { valign: "top" });
    }
    box(s.support, 0.7, 5.22, 11.9, 1.32, 17, accent, {
      rtlMode: /[\u0600-\u06ff]/.test(s.support),
    });
    box(l.title, 0.7, 6.87, 10, 0.32, 12, "476077");
    box(timing(c, j) + " min", 11, 6.87, 1.5, 0.32, 13, accent, {
      align: "right",
    });
    if (staff) slide.addNotes(s.notes);
  });
  return ppt.write({ outputType: "nodebuffer", compression: true });
}
export async function handbook(org, c, staff, state) {
  const children = [];
  const add = (text, heading) =>
    children.push(new Paragraph({ text, heading, spacing: { after: 160 } }));
  add(
    schools[org] +
      " • " +
      state +
      " • " +
      (staff ? "Teacher guide" : "Student workbook"),
  );
  add(c.title, HeadingLevel.TITLE);
  add(
    [
      c.board,
      c.code,
      c.version,
      c.level,
      c.delivery,
      c.language,
      c.support,
    ].join(" • "),
  );
  add(
    c.weeks +
      " weeks × " +
      c.frequency +
      " classes × " +
      c.minutes +
      " minutes",
  );
  if (staff) add(c.source + " • " + c.rights);
  c.outcomes.forEach((o, i) => add(i + 1 + ". " + o));
  c.classes.forEach(({ ids, content: l }, i) => {
    add(
      "Week " +
        (1 + Math.floor(i / c.frequency)) +
        " / " +
        (i + 1) +
        "  " +
        (l?.title || "Planned"),
      HeadingLevel.HEADING_1,
    );
    ids.forEach((j) => add(c.outcomes[j]));
    if (!l) return;
    for (const k of staff ? materials : studentKeys) {
      add(
        k.replace(/[A-Z]/g, (x) => " " + x.toLowerCase()),
        HeadingLevel.HEADING_2,
      );
      add(l[k]);
    }
    if (staff)
      l.slides.forEach((s, j) =>
        add(timing(c, j) + " min • " + s.title + " — " + s.notes),
      );
  });
  return Packer.toBuffer(new Document({ sections: [{ children }] }));
}

// Standalone, no network or cross-window communication. Only pass learner(c).
export function player(course, brand) {
  const data = JSON.stringify(course).replaceAll("<", "\\u003c");
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>Classroom</title>
 <style>body{font:18px/1.5 system-ui;background:#112e42;color:white;margin:5%;overflow-wrap:anywhere}main{max-width:980px;margin:auto}article{min-height:42vh;padding:5%;background:white;border-radius:16px;color:#16344d;margin:1em 0}h2{font-size:clamp(26px,4vw,52px);line-height:1.1}p{white-space:pre-wrap;font-size:clamp(18px,2.6vw,32px)}small{color:#086653;font-size:1.1em}button,select,textarea{font:inherit;border:1px solid #91b6c6;background:white;color:#16344d;border-radius:8px;padding:.6em;max-width:100%;margin:.3em 0}button{cursor:pointer}summary{padding:1em 0;cursor:pointer}textarea{display:block;width:90%;min-height:100px}</style>
 <main><b>${brand}</b><h1></h1><select aria-label="Class"></select>
 <article aria-live="polite"><span></span><h2 dir="auto"></h2><p dir="auto"></p><small dir="auto"></small></article>
 <button id="back">Previous</button> <button id="next">Next</button> <button id="speak">Listen</button>
 <details><summary>Revision card and practice</summary><div id="practice"></div><label>My practice answer (cleared on class change)<textarea></textarea></label></details></main>
 <script>const c=${data},q=s=>document.querySelector(s),sel=q('select');let j=0;
 q('h1').textContent=c.title
 c.classes.forEach((x,i)=>sel.add(new Option((i+1)+' · '+x.title,i)))
 function show(step){const l=c.classes[sel.selectedIndex];j=Math.max(0,Math.min(l.slides.length-1,j+step));const s=l.slides[j];q('span').textContent=(j+1)+' / '+l.slides.length;q('h2').textContent=s.title;q('p').textContent=s.body;q('small').textContent=s.support;q('#back').disabled=j===0;q('#next').disabled=j===l.slides.length-1;q('#practice').replaceChildren();for(const k of ['revision','quiz','activity','lab','homework','reading']){const d=document.createElement('details'),t=document.createElement('summary');t.textContent=k;d.append(t,document.createTextNode(l[k]));q('#practice').append(d)}window.speechSynthesis?.cancel()}
 sel.onchange=()=>{j=0;q('textarea').value='';show(0)}
 q('#back').onclick=()=>show(-1);q('#next').onclick=()=>show(1)
 q('#speak').hidden=!window.speechSynthesis;q('#speak').onclick=()=>{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(q('p').textContent);const voice=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.startsWith(document.documentElement.lang));if(voice){u.voice=voice;speechSynthesis.speak(u)}else q('#speak').textContent='No local voice installed'}
 document.onkeydown=e=>{if(['TEXTAREA','SELECT'].includes(e.target.tagName))return;if(e.key==='ArrowRight')show(1);if(e.key==='ArrowLeft')show(-1)}
 show(0)</script></html>`;
  const org = Object.keys(schools).find((k) => brand.startsWith(schools[k]));
  if (org === "traindirekt")
    return interactive(
      html
        .replace('lang="en"', 'lang="de"')
        .replace(">Previous<", ">Zurück<")
        .replace(">Next<", ">Weiter<")
        .replace(">Listen<", ">Vorlesen<")
        .replace("Revision card and practice", "Wiederholung und Übungen")
        .replace(
          "My practice answer (cleared on class change)",
          "Meine Antwort (beim Kurswechsel gelöscht)",
        )
        .replace(
          "t.textContent=k;",
          "t.textContent=({revision:'Wiederholung',quiz:'Frage',activity:'Aufgabe',lab:'Übung',homework:'Hausaufgabe',reading:'Lektüre'})[k];",
        ),
      org,
    );
  return org ? interactive(html, org) : html;
}
export async function assessment(c, staff) {
  const children = [
    new Paragraph({
      text: c.title + (staff ? " • Teacher key" : " • Practice paper"),
      heading: HeadingLevel.TITLE,
    }),
  ];
  c.classes.forEach(({ content: l }, i) => {
    children.push(
      new Paragraph({
        text: i + 1 + ". " + l.quiz,
        heading: HeadingLevel.HEADING_2,
      }),
      new Paragraph({ text: l.homework }),
    );
    if (staff)
      for (const t of [l.answer, l.markScheme, l.rubric])
        children.push(new Paragraph({ text: t }));
    else
      for (let n = 0; n < 4; n++)
        children.push(
          new Paragraph({
            text: "_____________________________________________________",
          }),
        );
  });
  return Packer.toBuffer(new Document({ sections: [{ children }] }));
}
