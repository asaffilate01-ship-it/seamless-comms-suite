import {readFileSync,lstatSync,realpathSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {isDeepStrictEqual} from "node:util";
import {project} from "../education/connector.mjs";
import {firstClassIssues} from "./staff-link.mjs";
import {audit} from "./preflight.mjs";

const uuid=x=>typeof x==="string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const missing="Private approval file unavailable";
const mismatch="Review the registration, course revision and receipt";

// Trusted, operator-provisioned files only. No route accepts evidence from a browser.
// Reopen on each decision so revocation does not depend on a process restart.
export function releaseIssues(config,id,course,now=Date.now()){
 if(!config.requireRelease)return [];
 try{
  const run=config.runs[id];
  if(!uuid(id)||!run)return [missing];
  let e;
  if(config.sync){
   e=config.evidence?.get(id);
   if(!e)return ["Approval sources unavailable or no matching receipt"];
   if(!e.local)return ["Awaiting independent local review"];
  }else{
  if(!config.releaseDir)return [missing];
  const file=join(config.releaseDir,id+".json");
  const stat=lstatSync(file);
  if(!stat.isFile()||realpathSync(file)!==file||stat.size>12582912||(stat.mode&0o077))return [missing];
  e=JSON.parse(readFileSync(file,"utf8"));
  }
  if(e.org!==config.org||e.tenant!==config.tenant||e.run!==id||
     e.registration!==run.registration||!uuid(config.studioTenant)||e.studioTenant!==config.studioTenant||
     !config.origin||!config.service||e.origin!==config.origin||e.service!==config.service)return [mismatch];
  const issued=Date.parse(e.issued),expires=Date.parse(e.expires);
  if(!(issued<=now && now<expires && issued<expires) || e.revoked!==false)
    return ["Refresh the active approval and identity records"];
  if(e.central?.length!==1||e.inbox?.length!==1)return [mismatch];
  const [c]=e.central,[d]=e.inbox;
  if(c.interop!==true)return ["Interoperability checks unavailable"];
  if(c.academic!==true)return ["Current central academic clearance required"];
  if(!uuid(run.exchange?.course)||c.course!==run.exchange.course||c.revision!==run.exchange.revision||
     !uuid(c.reviewer)||!uuid(c.author)||c.reviewer===c.author||
     !e.reviewers.some(r=>r.subject===c.reviewer&&r.institution===config.org&&r.tenant_id===e.studioTenant&&r.mfa===true)||
     !uuid(c.event_id)||c.event_id!==e.local?.event||e.local?.reviewer!==run.staff.reviewer||
     e.local?.approved!==true||!uuid(e.local?.decision)||e.local?.registration!==run.registration)return [mismatch];
  // Hash the exact PostgreSQL payload::text export before comparing its parsed
  // learner content with the currently selected edition, including every slide.
  if(typeof e.payloadText!=="string"||
     createHash("sha256").update(e.payloadText).digest("hex")!==d.fingerprint||
     !isDeepStrictEqual(JSON.parse(e.payloadText),project(course,config.org)))return [mismatch];
  return [...audit({...e,runs:{[id]:run}},now).issues,...firstClassIssues(config,id,c,d)];
 }catch{return [missing]}
}
