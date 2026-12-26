// Run locally with operator-supplied preflight snapshots. No browser receives
// the source snapshots. Rebuild for every new evidence cut.
import {portfolio} from "./preflight.mjs";
import {scheme} from "./editor.js";
import {pathwaysFor,pack} from "../curriculum/pilots.mjs";
import {schools} from "../web/course.js";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";

export function educationReport(input,now=Date.now()){
  const rows=portfolio(input,now).map(({institution:org,...audit})=>{
    const programmes=pathwaysFor(org).map(({id,title})=>{
      const c=pack(id,org),lessons=scheme(c);
      return {id,title,weeks:c.weeks,lessons:lessons.length,minutes:c.minutes,
        outcomes:c.outcomes.length,slides:c.count*lessons.length,
        repeats:lessons.filter(l=>l.repeatedActivity).map(l=>l.lesson),
        questions:lessons.filter(l=>l.duplicateQuestion||!l.assessment).map(l=>l.lesson)};
    });
    return {name:schools[org],programmes,...audit};
  });
  const count=new Set(rows.flatMap(r=>r.programmes.map(p=>p.id))).size;
  const data=JSON.stringify(rows).replaceAll("<","\\u003c");
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Omniqora · Education overview</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f6fa;color:#132843;font:16px/1.52 system-ui,sans-serif}
header,main{max-width:1240px;margin:auto;padding:22px 4%}header,nav,.line{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
header b{font-size:1.14rem;letter-spacing:-.04em}header b:before{content:"";display:inline-block;width:13px;height:13px;background:#0e736a;border:4px solid #94ebe0;transform:rotate(30deg);margin-right:12px;border-radius:6px}
header small,.sub,small{color:#506580}main{padding-top:0}h1,h2,h3,p{margin:0}h1{font-size:clamp(1.8rem,4vw,3.2rem);line-height:1.15;letter-spacing:-.045em;margin:.5rem 0}
.hero{border-radius:22px;background:linear-gradient(110deg,#102843,#124454);padding:clamp(20px,4vw,45px);color:white}
.hero p{color:#cef3ed;max-width:68ch}.eyebrow{font-size:.75rem;font-weight:700;letter-spacing:.13em;text-transform:uppercase}
#metrics,.grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))}
#metrics{grid-template-columns:repeat(4,1fr);margin-top:24px;border-top:1px solid #47717e;padding-top:16px}
#metrics strong{display:block;font-size:1.9rem;line-height:1.1;color:#a6f8e7;font-variant-numeric:tabular-nums}
nav{margin:22px 0}label{display:grid;gap:4px;font-size:.84rem;font-weight:650}nav label{flex:1 0 170px}nav label:first-child{flex:2 1 240px}
input,select,button{max-width:100%;min-width:0;font:inherit;font-size:1rem;min-height:45px;background:white;border:1px solid #b0c1d1;color:#17344e;padding:9px 13px;border-radius:11px}
button{cursor:pointer;color:white;background:#0a635c;border:0;align-self:end}button:hover{background:#11433f}
:focus-visible{outline:3px solid #237bc6;outline-offset:3px}
article,details{background:white;border:1px solid #d8e3ed;border-radius:16px;padding:20px;overflow-wrap:anywhere}
article{display:flex;flex-direction:column;gap:13px}h3{letter-spacing:-.035em;font-size:1.22rem}
article button{width:100%;margin-top:auto;background:#e6f4f2;color:#08524c;font-weight:650}article button:hover{color:white}
.tag{display:inline-block;font-size:.78rem;background:#fff3d7;color:#78470b;padding:4px 10px;border-radius:8px;font-weight:650}
.track{height:8px;border-radius:8px;background:#e6edf4;overflow:hidden}.track i{height:100%;display:block;background:#18776e}
#heading{margin:18px 0}#heading h2{font-size:1.3rem}details{margin-bottom:10px}details p{margin:.7em 0}summary{cursor:pointer;font-weight:700}
footer{margin:22px 0;padding:15px 0;border-top:1px solid #cfdae6;font-size:.9rem}
@media(max-width:650px){#metrics{grid-template-columns:repeat(2,1fr);font-size:.86rem}header{padding:15px 4%}nav{gap:8px}nav label{flex-basis:125px}.line{gap:6px}}
@media print{nav,button,header small{display:none}.hero,.hero p,#metrics strong{background:white;color:black}article,details{break-inside:avoid}}
</style></head>
<body><header><b>Omniqora / Education</b><small>Private snapshot · ${new Date(now).toISOString().slice(0,16).replace("T"," ")} UTC</small></header>
<main>
<section class="hero"><p class="eyebrow">Academic operations</p><h1>Education overview</h1>
<p>Review ${count} pilot programmes across ten institutions. Each edition requires its own evidence and independent decision.</p><div id="metrics"></div></section>
<nav aria-label="Report filters"><label>Search<input type="search" placeholder="Course or institution" id="search"></label>
<label>Institution<select id="school"><option value="">All institutions</option></select></label>
<label>View<select id="mode"><option value="overview">Overview</option><option value="courses">Programme list</option><option value="practice">Activity review</option><option value="evidence">Evidence tasks</option></select></label>
<button id="reset">Reset</button></nav>
<div class="line" id="heading"><h2 id="title"></h2><span class="sub" aria-live="polite" id="count"></span></div>
<div id="list"></div>
<footer>Private catalogue snapshot. Repeated activities may be intentional. Checks cover the supplied evidence only. Refresh evidence at the institution before making any decision. This report cannot approve, enrol or publish.</footer>
<noscript>Open the downloaded report in a browser with JavaScript enabled to filter the catalogue.</noscript></main>
<script>
const rows=${data};
const by=id=>document.getElementById(id),school=by("school"),list=by("list"),mode=by("mode"),q=by("search");
function add(parent,tag,text,style){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(style)e.className=style;parent.append(e);return e}
const labels={missing:"No evidence supplied",ambiguous:"Multiple snapshots",invalid:"Invalid evidence",refresh:"Refresh evidence",blocked:"Review required","independent review":"Independent review due"};
const next={missing:"Request an authorised preflight snapshot.",ambiguous:"Reconcile duplicate snapshots.",invalid:"Check identifiers and institution scope.",refresh:"Request fresh evidence after expiry or withdrawal.",blocked:"Resolve each evidence issue below.","independent review":"Verify source records and confirm the edition with an independent reviewer."};
for(const r of rows)add(school,"option",r.name).value=r.name;
function draw(){
 list.replaceChildren();by("metrics").replaceChildren();
 const query=q.value.trim().toLowerCase();
 const filtered=rows.filter(r=>!school.value||r.name===school.value).map(r=>({...r,programmes:r.programmes.filter(p=>(r.name+" "+p.title+" "+p.id).toLowerCase().includes(query)&&(mode.value!=="practice"||p.repeats.length))})).filter(r=>r.programmes.length);
 const ps=filtered.flatMap(r=>r.programmes);
 for(const [n,label] of [[filtered.length,"Institutions"],[ps.length,"Pilot editions"],[ps.reduce((s,p)=>s+p.lessons,0),"Lessons"],[ps.filter(p=>p.repeats.length).length,"Editions with repeats"]]){
   const card=add(by("metrics"),"div");add(card,"strong",n);add(card,"span",label)
 }
 list.className=mode.value==="overview"?"grid":"";
 by("title").textContent=mode.selectedOptions[0].textContent;
 const max=Math.max(1,...filtered.map(r=>r.programmes.length));
 for(const r of filtered){
   const ps=r.programmes;
   if(mode.value==="overview"){
     const card=add(list,"article");add(card,"h3",r.name);add(add(card,"div"),"span",labels[r.state],"tag");
     add(card,"div",ps.length+" editions · "+ps.reduce((s,p)=>s+p.lessons,0)+" lessons");
     add(add(card,"div",undefined,"track"),"i").style.width=100*ps.length/max+"%";
     add(card,"small",ps.filter(p=>p.repeats.length).length+" editions with repeated practice");
     add(card,"button","View programmes →").onclick=()=>{school.value=r.name;mode.value="courses";draw();mode.focus()};
   }else if(mode.value==="evidence"){
     const item=add(list,"details");item.open=true;add(item,"summary",r.name+" · "+labels[r.state]);
     add(item,"p",next[r.state]);
     for(const t of r.tasks||[])add(item,"p",t.owner+" · "+t.issue);
     if(r.pendingMappings)add(item,"p","Reviewer · "+r.pendingMappings+" pending identity mappings");
   }else for(const p of ps){
     const item=add(list,"details");add(item,"summary",p.title+" · "+r.name);
     add(item,"p",p.id+" · "+p.weeks+" weeks · "+p.lessons+" lessons of "+p.minutes+" min · "+p.slides+" slides · "+p.outcomes+" outcomes","sub");
     add(item,"p",p.repeats.length?"Compare activities in lessons "+p.repeats.join(", ")+".":"No repeated activity text found.");
     add(item,"p",p.questions.length?"Check prompts and marking evidence in lessons "+p.questions.join(", ")+".":"Distinct prompts with assessment fields present. Academic review remains pending.");
   }
 }
 by("count").textContent=list.childElementCount+" results";
 if(!filtered.length)add(list,"p","No matches. Clear the filters to see all institutions.");
}
by("reset").onclick=()=>{q.value=school.value="";mode.value="overview";draw();q.focus()};
q.oninput=school.onchange=mode.onchange=draw;draw();
</script></body></html>`;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const input=process.argv[2]==="--catalogue"?[]:JSON.parse(readFileSync(0,"utf8"));
    process.stdout.write(educationReport(input));
  }catch{
    console.error("Unable to prepare report. Check the private preflight snapshots.");
    process.exitCode=1;
  }
}
