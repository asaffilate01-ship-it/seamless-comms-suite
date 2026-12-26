import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {reconcile} from "../education/reconcile.mjs";
import {institutions} from "../education/connector.mjs";

const uuid=x=>typeof x==="string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const roles=["author","reviewer","registrar","finance","director","assessor","moderator","appealReviewer","tutor","learner"];

// Read-only. Propose a single link only where neither side is ambiguous.
// Matching course text never confers a receipt, grant or academic approval.
export function candidates(central,inbox,studioTenant,org){
 const report=reconcile(central,inbox,studioTenant,org);
 const rows=central.filter(r=>r.institution===org);
 return inbox.flatMap((draft,i)=>{
  if(report.issues[i]!=="Same content with different identity")return [];
  const selected=rows.filter(r=>r.fingerprint===draft.fingerprint);
  if(selected.length!==1 || draft.state!=="pending_local_review" || !uuid(draft.event_id) ||
      inbox.some(d=>d!==draft && (d.fingerprint===draft.fingerprint || d.event_id===draft.event_id || d.course===draft.course)) ||
      rows.some(r=>r.course===draft.course || r.event_id===draft.event_id))return [];
  const source=selected[0];
  if(source.event_id || source.acknowledged!==false || source.course===draft.course ||
      rows.some(r=>r.course===source.course && r.revision>=source.revision && r!==source) ||
      inbox.some(d=>d.course===source.course))return [];
  return [{institution:org,source:source.course,sourceRevision:source.revision,
    destination:draft.course,destinationRevision:draft.revision,event:draft.event_id,
    status:"pending independent mapping review"}];
 });
}

// Identity evidence comes from a restricted recipient export, separate from the
// Studio tenant. Report role names and counts only, never emails or user IDs.
export function audit({org,tenant,runs,grants,bindings,origin,service,studioTenant,central,inbox,reviewers},now=Date.now()){
 if(!institutions.includes(org)||!uuid(tenant)||!runs||Array.isArray(runs)||typeof runs!=="object")
   throw Error("Invalid delivery scope");
 const issues=new Set();
 const validUrl=s=>typeof s==="string" && /^https:\/\/[a-z0-9.-]+$/.test(s);
 const match=bindings.filter(b=>b.org===org && b.tenant===tenant && b.origin===origin);
 if(!validUrl(origin)||!validUrl(service)||match.length!==1||match[0].service!==service||!(Date.parse(match[0].expires)>now))
   issues.add("Gateway binding absent, ambiguous or expired");
 const registrations=new Set(),seen=new Map();
 if(!Object.keys(runs).length)issues.add("Roster absent");
 for(const [id,run] of Object.entries(runs)){
  if(!uuid(id)||!uuid(run.registration)||registrations.has(run.registration))issues.add("Invalid or repeated registration");
  registrations.add(run.registration);
  if(!run.staff||Object.keys(run.staff).length!==roles.length)issues.add("Incomplete roster");
  for(const role of roles){
   const user=run.staff?.[role];
   if(!uuid(user)){issues.add("Missing assignment · "+role);continue}
   if(seen.has(user)&&seen.get(user)!==role)issues.add("Conflicting roles across registrations");
   seen.set(user,role);
   const found=grants.filter(g=>g.user_id===user && g.org===org);
   if(found.length!==1 || found[0].role!==role || found[0].tenant!==tenant ||
      found[0].active!==true || found[0].mfa!==true)issues.add("Verify grant and MFA · "+role);
  }
 }
 const report=reconcile(central,inbox,studioTenant,org);
 const sources=central.filter(x=>x.institution===org);
 if(!sources.length)issues.add("No central revisions");
 if(!reviewers.some(r=>r.institution===org&&r.tenant_id===studioTenant&&uuid(r.subject)&&r.mfa===true&&
    sources.length>0&&sources.every(c=>uuid(c.author)&&c.author!==r.subject)))issues.add("Independent studio reviewer missing");
 if(report.unmatchedReleases || !inbox.length || report.issues.some(x=>x!=="Receipt matched, local review pending"))
   issues.add("Reconcile release and receipt before local review");
 return {institution:org,registrations:Object.keys(runs).length,issues:[...issues],receiptChecks:report,
   pendingMappings:candidates(central,inbox,studioTenant,org).length,learnerRelease:false};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const input=JSON.parse(readFileSync(0,"utf8"));
  if(process.argv[2]==="--portfolio"){
   const rows=portfolio(input);
   console.log(JSON.stringify(rows,null,2));
   if(rows.some(row=>row.state!=="independent review"))process.exitCode=2;
  }else if(process.argv[2]==="--mapping-review"){
   const {central,inbox,studioTenant,org}=input;
   console.log(JSON.stringify(candidates(central,inbox,studioTenant,org)));
  }else{
   const r=audit(input);console.log(JSON.stringify(r,null,2));if(r.issues.length)process.exitCode=2;
  }
 }catch{console.error("Invalid private snapshot. Check input fields and institutional scope.");process.exitCode=1}
}
// Only aggregate evidence leaves the institution. The report is advisory.
export function portfolio(snapshots,now=Date.now()){
  if(!Array.isArray(snapshots)||snapshots.some(s=>!institutions.includes(s?.org)))throw Error("Unknown institution");
  return institutions.map(org=>{
    const candidates=snapshots.filter(s=>s.org===org);
    const summary={institution:org,learnerRelease:false};
    if(candidates.length!==1)return {...summary,state:candidates.length?"ambiguous":"missing"};
    try{
      const s=candidates[0];
      const issued=Date.parse(s.issued),expires=Date.parse(s.expires);
      if(!(issued<=now && now<expires) || s.revoked!==false)return {...summary,state:"refresh"};
      const {issues,registrations,pendingMappings}=audit(s,now);
      const tasks=issues.map(issue=>({
        owner:/MFA|assignment|roster|roles|registration/i.test(issue)?"registrar":
              /reviewer|revision/i.test(issue)?"reviewer":"director",issue
      }));
      return {...summary,state:tasks.length||pendingMappings?"blocked":"independent review",registrations,pendingMappings,tasks};
    }catch{return {...summary,state:"invalid"}}
  });
}
