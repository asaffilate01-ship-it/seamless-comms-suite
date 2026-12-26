import {pathToFileURL} from "node:url";
import {writeFileSync} from "node:fs";
import JSZip from "jszip";
import {institutions} from "../education/connector.mjs";
import {pack,pathwaysFor} from "../curriculum/pilots.mjs";
import {learner,schools,validate} from "../web/course.js";
import {handbook,assessment,deck} from "../exports.js";
import {scheme,repeatedActivities} from "./editor.js";
const tasks=[
 ["Explain the worked example in three steps. Mark the step that needs the most evidence and explain why.",
 "Erklären Sie das Beispiel in drei Schritten. Begründen Sie, welcher Schritt die meisten Belege braucht.",
 "مثال کو تین مراحل میں بیان کریں۔ بتائیں کس مرحلے کے لیے سب سے زیادہ ثبوت چاہیے اور کیوں۔"],
 ["Create a plausible wrong response to the example. Identify the first mistake, correct it and show how to check your correction.",
 "Entwerfen Sie eine plausible falsche Antwort. Finden Sie den ersten Fehler, korrigieren Sie ihn und prüfen Sie die Korrektur.",
 "ایک بظاہر درست مگر غلط جواب لکھیں۔ پہلی غلطی کی نشان دہی کریں، اسے درست کریں اور جانچ کا طریقہ بتائیں۔"],
 ["Change one detail in the example. Predict how it changes the result, then test your prediction.",
 "Ändern Sie ein Detail im Beispiel. Sagen Sie die Auswirkung voraus und überprüfen Sie Ihre Vermutung.",
 "مثال میں ایک بات بدلیں۔ نتیجے کی پیش گوئی کریں اور اسے جانچیں۔"],
 ["Make a two-column table of facts and assumptions. Choose one assumption and state how you could verify it.",
 "Trennen Sie Fakten und Annahmen in zwei Spalten. Wie würden Sie eine der Annahmen überprüfen?",
 "حقائق اور مفروضوں کے الگ کالم بنائیں۔ ایک مفروضہ منتخب کریں اور اسے جانچنے کا طریقہ لکھیں۔"],
 ["Write two questions a beginner might ask. Give a short explanation for each using only the lesson.",
 "Formulieren Sie zwei Anfängerfragen. Beantworten Sie beide kurz mit Material aus der Lektion.",
 "دو سوالات لکھیں جو کوئی نیا طالب علم پوچھ سکتا ہے۔ صرف سبق کی مدد سے مختصر جواب دیں۔"],
 ["Draw a decision map for the example. Label one point where more information would change your choice.",
 "Zeichnen Sie einen Entscheidungsbaum. Wo würden zusätzliche Angaben Ihre Entscheidung ändern?",
 "مثال کے لیے فیصلوں کا نقشہ بنائیں۔ وہ مقام دکھائیں جہاں مزید معلومات آپ کا فیصلہ بدل سکتی ہیں۔"],
 ["Prepare a checklist for another learner. Use it on the worked example and revise one item after the trial.",
 "Erstellen Sie eine Prüfliste für andere Lernende. Testen Sie diese am Beispiel und überarbeiten Sie einen Punkt.",
 "ایک ساتھی کے لیے جانچ کی فہرست بنائیں۔ مثال پر آزمائیں اور ایک نکتہ بہتر کریں۔"],
 ["Compare a concise explanation with a detailed one. Identify a detail the shorter version must retain.",
 "Vergleichen Sie eine kurze und eine ausführliche Erklärung. Welches Detail darf in der Kurzfassung nicht fehlen?",
 "مختصر اور تفصیلی وضاحت کا موازنہ کریں۔ وہ بات بتائیں جو مختصر وضاحت میں لازماً شامل ہو۔"],
 ["Design a counterexample. Show where the original approach stops working and state a limit on its use.",
 "Entwerfen Sie ein Gegenbeispiel. Wo funktioniert das ursprüngliche Vorgehen nicht mehr?",
 "ایک مخالف مثال دیں۔ بتائیں کہ اصل طریقہ کہاں کام نہیں کرتا اور اس کی حد کیا ہے۔"],
 ["Write a one-minute explanation from memory. Check it against the lesson, then annotate two improvements.",
 "Erklären Sie das Thema eine Minute lang aus dem Gedächtnis. Vergleichen Sie Ihre Erklärung mit der Lektion und notieren Sie zwei Verbesserungen.",
 "یاد سے ایک منٹ کی وضاحت لکھیں۔ سبق سے موازنہ کر کے دو بہتریاں تجویز کریں۔"]
];
export function propose(org,id){
 if(!institutions.includes(org)||!pathwaysFor(org).some(p=>p.id===id))throw Error("Unassigned programme");
 const c=pack(id,org),changes=[];
 const language=["English","Deutsch","Urdu"].indexOf(c.language);
 if(language<0||c.school!==schools[org])throw Error("Unsupported edition");
 for(const group of repeatedActivities(c)){
  for(const [j,n] of group.slice(1).entries()){
   const l=c.classes[n-1],task=tasks[j%tasks.length][language];
   l.content.activity=[l.content.title,c.outcomes[l.ids[0]],task].join(" · ");
   changes.push(n);
  }
 }
 const result=validate(c,true);
 if(repeatedActivities(result).length||scheme(result).some(l=>l.duplicateQuestion))throw Error("Check repeated prompts before packaging");
 return {course:result,changes:changes.sort((a,b)=>a-b)};
}
const esc=x=>String(x).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const page=(title,body,lang="en")=>`<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline';base-uri 'none'"><title>${esc(title)}</title><style>
*{box-sizing:border-box}body{font:17px/1.5 system-ui;color:#143249;background:#f0f5f8;max-width:1080px;margin:auto;padding:3vw;overflow-wrap:anywhere}
b{color:#0c695c}h1{font-size:clamp(1.8rem,4vw,3rem);line-height:1.14;letter-spacing:-.04em}
details,article{background:white;border:1px solid #d6e3ec;border-radius:18px;padding:clamp(14px,3vw,36px);margin:1rem 0}
article p{font-size:clamp(1.25rem,2.6vw,2.2rem);white-space:pre-wrap}h2{font-size:clamp(1.45rem,3vw,2.8rem);line-height:1.15}
a{color:#07598a}summary{font-weight:700;cursor:pointer}select,button,input{font:inherit;max-width:100%;padding:10px 14px;border:1px solid #8098a8;border-radius:10px;background:white;color:#123c54}
button{background:#096859;color:white;margin:4px;cursor:pointer}button:disabled{background:#506579}
li{margin:.55rem 0}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(285px,100%),1fr));gap:12px}
details{align-self:start}article:fullscreen{overflow:auto;padding:6vw}a:focus-visible,button:focus-visible,summary:focus-visible{outline:3px solid #2563eb}
</style><b>Omniqora Education · Private pilot · Academic review pending</b><h1 dir="auto">${esc(title)}</h1>${body}</html>`;
function classroom(c){
 const safe=learner(c),lang=c.language==="Urdu"?"ur":c.language==="Deutsch"?"de":"en";
 const items=safe.classes.map(l=>({title:l.title,slides:l.slides.map(({title,body,support})=>({title,body,support})),activity:l.activity,quiz:l.quiz}));
 const values=JSON.stringify(items).replaceAll("<","\\u003c");
 return page(c.school+" · "+c.title,`<select aria-label="Lesson"></select> <a href="Workbook.docx">Workbook</a> · <a href="Practice.docx">Practice</a>
 <article><b id="pos"></b><h2 dir="auto"></h2><p dir="auto" aria-live="polite"></p><div id="hint" dir="auto"></div>
 <br><button id="prev">←</button><button id="next">→</button><button id="screen">Full screen</button><button id="read">Listen</button></article>
 <details><summary>Practice activity</summary><p dir="auto" id="task"></p><p dir="auto" id="quiz"></p></details><a id="deck">PowerPoint</a>
 <script>
 const data=${values},el=s=>document.querySelector(s),sel=el("select");
 let i=0;
 data.forEach((x,n)=>sel.add(new Option((n+1)+" · "+x.title,n)));
 function render(){
  window.speechSynthesis?.cancel();
  const lesson=data[sel.selectedIndex],s=lesson.slides[i];
  el("h2").textContent=s.title;el("article p").textContent=s.body;el("#hint").textContent=s.support;
  el("#pos").textContent="Private draft · "+(i+1)+" / "+lesson.slides.length;
  el("#task").textContent=lesson.activity;el("#quiz").textContent=lesson.quiz;
  el("#prev").disabled=i===0;el("#next").disabled=i===lesson.slides.length-1;
  el("#deck").href="Lesson-"+(sel.selectedIndex+1)+".pptx";
 }
 sel.onchange=()=>{i=0;render()};
 el("#prev").onclick=()=>{i--;render()};el("#next").onclick=()=>{i++;render()};
 document.onkeydown=e=>{if(e.target===sel)return;if(e.key==="ArrowLeft")el("#prev").click();if(e.key==="ArrowRight")el("#next").click()};
 el("#screen").hidden=!document.fullscreenEnabled;
 el("#screen").onclick=()=>document.fullscreenElement?document.exitFullscreen():el("article").requestFullscreen();
 el("#read").onclick=()=>{
  const engine=window.speechSynthesis,voice=engine?.getVoices().find(v=>v.localService&&v.lang.startsWith(document.documentElement.lang));
  if(!voice){el("#read").textContent="Local voice unavailable";return}
  engine.cancel();const u=new SpeechSynthesisUtterance(el("article p").textContent);u.voice=voice;engine.speak(u)
 };render()</script>`,lang);
}
export async function reviewPack(orgs){
 if(!Array.isArray(orgs)||!orgs.length||new Set(orgs).size!==orgs.length||orgs.some(x=>!institutions.includes(x)))throw Error("Invalid selection");
 const zip=new JSZip(),manifest=[],sections=[];
 for(const org of orgs){
  const rows=[];
  for(const {id} of pathwaysFor(org)){
   if(!/^[a-z0-9_-]+$/i.test(id))throw Error("Invalid identifier");
   const {course:c,changes}=propose(org,id),folder=zip.folder(org+"/"+id);
   const state="Private review";
   const label={...c,title:c.title+" · "+state};
   folder.file("Classroom.html",classroom(c));
   folder.file("Workbook.docx",await handbook(org,c,false,state));
   folder.file("Practice.docx",await assessment(label,false));
   for(let i=0;i<c.classes.length;i++)folder.file("Lesson-"+(i+1)+".pptx",await deck(org,c,i,false,state));
   manifest.push({institution:org,programme:id,version:c.version,source:c.source,rights:c.rights,lessons:c.classes.length,proposedActivities:changes,learnerRelease:false});
   rows.push(`<li><a href="${org}/${id}/Classroom.html" dir="auto">${esc(c.title)}</a><br>${c.classes.length} lessons · ${changes.length} proposed changes</li>`);
  }
  sections.push(`<details><summary>${esc(schools[org])} · ${rows.length}</summary><ol>${rows.join("")}</ol></details>`);
 }
 zip.file("Review.json",JSON.stringify(manifest,null,2));
 zip.file("Start.html",page("Teaching pack review",`<p>Extract the ZIP before opening lessons. Each lesson includes editable slides, a workbook and a practice paper. Use the arrow keys to present. Local narration depends on installed voices.</p><p>Private working copies only. Check all proposed activities, assessment alignment, translations and usage rights before release. <a href="Review.json">Review manifest</a></p><section>${sections.join("")}</section>`));
 return zip.generateAsync({type:"nodebuffer",compression:"DEFLATE"});
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const org=process.argv[2];
 const bytes=await reviewPack(org==="--portfolio"?institutions:[org]);
 writeFileSync(process.argv[3],bytes,{flag:"wx",mode:0o600});
}
