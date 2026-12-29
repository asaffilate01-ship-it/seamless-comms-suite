import { practiceLab } from "../web/ai-workshop.js";
import { filmControls } from "../web/film.js";
import { interact } from "../web/interactions.js";
import { learner, validate } from "../web/course.js";
import { cases } from "./pilots.mjs";
// Formative feedback is deliberately visible offline. No summative keys or staff fields.
export function handout(draft, runtime=null, modern=false) {
  const c = validate(draft, true),
    data = learner(c);
  for (const [i, row] of data.classes.entries()) {
    const item = cases.find((x) => x[0] === c.classes[i].focus);
    if (
      item &&
      row.quiz ===
        item[7] +
          " " +
          item[8].map((v, k) => "ABC"[k] + ". " + v).join(" • ") &&
      c.classes[i].content.answer === item[8][item[9]]
    ) {
      row.practice = {
        prompt: item[7],
        choices: item[8],
        correct: item[9],
        why: item[10],
      };
    }
  }
  const de = c.language === "Deutsch";
  const html = `<!doctype html><html lang="${de ? "de" : "en"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; media-src blob:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Omniqora · Workshop</title>
<style>
*{box-sizing:border-box}body{background:#f2f4fc;color:#181e3c;font:17px/1.55 system-ui;margin:auto;padding:clamp(12px,4vw,58px);max-width:1130px;overflow-wrap:anywhere}header,nav{display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:space-between}h1{font-size:clamp(24px,4vw,46px);line-height:1.12;letter-spacing:-.04em}h2{line-height:1.2}section,details{background:white;border:1px solid #dce1f1;border-radius:18px;padding:clamp(16px,3vw,38px);margin:16px 0}#stage{background:#22225b;color:white;font-size:clamp(19px,2.2vw,30px);min-height:350px;display:flex;flex-direction:column;justify-content:space-between}#stage small{color:#adeee9;font-size:16px}section#stage button,section#stage input{color:#181e3c}button,input,select,textarea{max-width:100%;padding:12px;border:1px solid #abb6d4;border-radius:10px;background:white;font:inherit;color:inherit}select,textarea,video{width:100%}button,summary{cursor:pointer;font-weight:600}button{margin:4px 4px 4px 0}button:focus-visible,summary:focus-visible,select:focus-visible,textarea:focus-visible{outline:4px solid #d0740d}button:disabled{opacity:.5}button.primary{background:#4541b0;color:white;border-color:#4541b0}progress{width:100%;accent-color:#5652d7}output{display:block;font-weight:600;margin-top:12px}small{font-size:14px;letter-spacing:.045em}textarea{min-height:145px}label{display:block;font-weight:600;margin:14px 0 6px}#goal{color:#474c72}#choices button[aria-pressed=true]{box-shadow:inset 0 0 0 3px #4b4ab1}
@media print{button,video,input,nav,details,textarea,select{display:none}section,#stage{break-inside:avoid;background:white;color:black;min-height:auto}#stage small{color:black}}
</style>
<header><small>OMNIQORA &nbsp; / &nbsp; ${de ? "ÜBUNG · ENTWURF" : "INDEPENDENT PRACTICE · DRAFT"}</small><small id="version"></small></header>
<h1 id="name"></h1>
<label for="classes">${de ? "Unterricht" : "Workshop session"}</label><select id="classes"></select>
<p id="goal"></p>
<section id="stage" dir="auto" aria-live="polite"><small id="counter"></small><h2 id="heading"></h2><div id="body"></div><p><small id="hint"></small></p></section>
<progress id="progress" max="6" aria-label="Slides"></progress>
<nav><button id="back">${de ? "Zurück" : "Previous"}</button><button id="print">${de ? "Drucken" : "Print handout"}</button><button class="primary" id="next">${de ? "Weiter" : "Next slide"}</button></nav>
<details><summary>${de ? "Lokale Aufzeichnung" : "Watch a local class recording"}</summary><p>${de ? "Eine freigegebene lokale Datei wählen. Kein Upload." : "Choose an authorised video on this device. Nothing is uploaded. Select the matching class above."}</p><input type=file id=video accept="video/*" aria-label="Video"><video id=film controls hidden playsinline></video><label>${de?"Untertitel (.vtt)":"Captions (.vtt)"}<input type=file id=captions accept=".vtt"></label><label>${de?"Übungspause in Sekunden":"Pause for the question at second"}<input type=number min=1 step=1 id=cue></label><output id=cueMessage aria-live=polite></output><button id=questionLink hidden>${de?"Zur Frage":"Try the question"}</button></details>
<section dir="auto"><small>01 &nbsp; / &nbsp; ${de ? "HANDOUT" : "DIGITAL HANDOUT"}</small><h2 id="topic"></h2><p id="explanation"></p><p id="example"></p><h3>${de ? "Zusammenarbeit" : "In class or live online"}</h3><p id="activity"></p><h3>${de ? "Selbststudium" : "Independent and catch-up work"}</h3><p id="lab"></p><div id="experiment"></div><p id="reading"></p></section>
<section dir="auto"><small>02 &nbsp; / &nbsp; ${de ? "ÜBUNG OHNE NOTE" : "UNGRADED PRACTICE"}</small><h2 id="prompt"></h2><div id="choices"></div><output id="feedback" aria-live="polite"></output></section>
<section dir="auto"><small>03 &nbsp; / &nbsp; ${de ? "AUFGABE" : "COURSEWORK"}</small><h2>${de ? "Lösungsweg" : "Show your working"}</h2><p id="task"></p>
<label for="work">${de ? "Eigene Notizen" : "Your working and reflection"}</label><textarea id="work" maxlength="20000"></textarea>
<p>${de ? "Keine persönlichen Angaben. Vor dem Schließen speichern." : "Keep personal details out. Save before closing. This file does not submit or grade your work."}</p><button id="save" class="primary">${de ? "Alle Notizen speichern" : "Save all responses"}</button></section>
<script>
const data=${JSON.stringify(data).replaceAll("<", "\\u003c")},de=${de}
const $=x=>document.getElementById(x),put=(x,y)=>$(x).textContent=y
let i=0,j=0,url
for(const n of document.querySelectorAll("h1,h2,p,textarea,option"))n.dir="auto";
const notes=data.classes.map(()=>''), answers=data.classes.map(()=>null)
put('name',data.title);put('version',data.version)
data.classes.forEach((l,n)=>$('classes').add(new Option((n+1)+' · '+l.title,n)))
${interact.toString()}
${practiceLab.toString()}
function slide(){
const l=data.classes[i],s=l.slides[j]
put('counter',(de?'FOLIE ':'SLIDE ')+(j+1)+' / '+l.slides.length)
put('heading',s.title);put('body',s.body);put('hint',s.support)
interact(s,de)
$('progress').max=l.slides.length;$('progress').value=j+1
$('back').disabled=j===0;$('next').disabled=j===l.slides.length-1
}
function show(){
 const l=data.classes[i],p=l.practice
 put('goal',data.outcomes[l.ids[0]])
 for(const k of ['activity','explanation','lab','reading'])put(k,l[k])
 put('topic',l.title);put('example',l.workedExample);put('task',l.homework);put('prompt',p?l.lab+' '+p.prompt:l.quiz)
 $('choices').replaceChildren();put('feedback','')
 function choose(k){
 answers[i]=k
 Array.from($('choices').children).forEach((b,n)=>b.setAttribute('aria-pressed',String(k===n)))
 put('feedback',k===p.correct?(de?'Richtig. ':'Correct. ')+p.why:(de?'Beispiel prüfen und erneut versuchen.':'Revisit the example and try again.'))
 }
 p?.choices.forEach((v,n)=>{const b=document.createElement('button');b.textContent='ABC'[n]+' · '+v;b.onclick=()=>choose(n);$('choices').append(b)})
 if(answers[i]!==null)choose(answers[i])
 $('work').value=notes[i];slide()
 practiceLab($('experiment'),l.lab,line=>{
 if(notes[i].length+line.length+1>20000){alert('Save your notes and shorten them before adding another result.');return}
 notes[i]+=(notes[i]?'\\n':'')+line;$('work').value=notes[i]
 })
}
$('work').oninput=()=>notes[i]=$('work').value
$('classes').onchange=()=>{i=$('classes').selectedIndex;j=0;show()}
$('next').onclick=()=>{j++;slide()};$('back').onclick=()=>{j--;slide()}
$('print').onclick=()=>window.print()
;(${filmControls.toString()})();
$('save').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data.title+' · '+data.version+'\\n'+notes.map((v,n)=>data.classes[n].title+'\\n'+data.classes[n].homework+'\\n'+v).join('\\n\\n')],{type:'text/plain'}));a.download='workshop.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
show();
${runtime?'('+runtime.toString()+')('+modern+');':''}
</script></html>`;
  return html;
}
