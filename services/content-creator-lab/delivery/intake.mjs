import {isCheck,readiness} from "./first-class.mjs";
import {createHash,randomUUID} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {institutions} from "../education/connector.mjs";
import {candidates} from "./preflight.mjs";
import {rehearsalStaff} from "./operations.mjs";
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
const ref=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{2,80}$/.test(x);
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const check=x=>{if(!x)throw Error("Invalid or stale teaching setup")};
export const roles=Object.keys(rehearsalStaff);
const staffRoles=roles.filter(x=>x!=="learner");
export function validate(c){
 check(institutions.includes(c.org)&&[c.tenant,c.studioTenant,c.run,c.registration,c.author,c.course].every(uuid));
 check(Number.isSafeInteger(c.revision)&&c.revision>0&&Number.isFinite(Date.parse(c.expires)));
 check(Array.isArray(c.people)&&c.people.length===roles.length&&new Set(c.people.map(p=>p.id)).size===roles.length);
 for(const role of roles){
  const p=c.people.find(p=>p.role===role);
  check(uuid(p?.id)&&ref(p.label)&&ref(p.evidence)&&Number.isFinite(Date.parse(p.until)));
  if(role==="reviewer")check(p.id!==c.author&&ref(p.qualification)&&ref(p.independence));
 }
 check(c.people.find(p=>p.role==="author").id===c.author);
 check(ref(c.plan)&&["UK","DE","PK"].includes(c.market));
 if(!c.mapping){
  check(!["skillfinch","unipathway","traindirekt"].includes(c.org));
  return null;
 }
 const {central,inbox}=c.mapping;
 const matches=candidates(central,inbox,c.studioTenant,c.org);
 const m=matches[0],src=central.find(x=>x.course===c.course&&x.revision===c.revision&&x.institution===c.org);
 check(matches.length===1&&inbox.length===1&&m.source===c.course&&m.sourceRevision===c.revision&&src.author===c.author);
 check(typeof src.fingerprint==="string"&&/^[a-f0-9]{64}$/.test(src.fingerprint)&&ref(c.mapping.rights));
 return {...m,fingerprint:src.fingerprint,rights:c.mapping.rights};
}

export function intake(path,synthetic=false,now=Date.now,readOnly=false){
 const db=new DatabaseSync(path,{readOnly});
 if(!readOnly)db.exec(`pragma journal_mode=WAL;pragma busy_timeout=4000;
 create table if not exists intake_scope(org text,tenant text,run text,registration text,digest text,
 primary key(org,tenant,run),unique(org,tenant,registration));
 create table if not exists intake_event(scope text,seq integer,id text unique,actor text,action text,
 role text,stamp integer,reason text,request text,signature text,primary key(scope,seq),unique(scope,request));`);
 function visit(c,subject,command){
  const mapping=validate(c),person=c.people.find(x=>x.id===subject),at=now();
  check(person&&at<Date.parse(c.expires)&&at<Date.parse(person.until));
  const scope=hash([synthetic,c]),ids=[c.org,c.tenant,c.run,c.registration];
  check(!readOnly||!command);
  db.exec(readOnly?"begin":"begin immediate");
  try{
   if(!readOnly)db.prepare("insert or ignore into intake_scope values(?,?,?,?,?)").run(...ids,scope);
   check(db.prepare("select digest from intake_scope where org=? and tenant=? and run=? and registration=?").get(...ids)?.digest===scope);
   const events=db.prepare("select * from intake_event where scope=? order by seq").all(scope);
   const selector=role=>c.people.find(p=>p.role===role);
   const active=role=>Date.parse(selector(role).until)>at;
   const last=role=>events.findLast(e=>e.role===role&&!isCheck(e.action)&&e.action!=="match"&&e.action!=="return");
   const state=role=>!active(role)?"expired":last(role)?.action??"pending";
   const assigned=role=>role==="director"?state(role)==="accept":
    state(role)==="assign"&&state("director")==="accept"&&last(role).seq>last("director").seq;
   const director=person.role==="director",reviewer=person.role==="reviewer";
   const decision=events.findLast(e=>["match","return"].includes(e.action));
   const validDecision=()=>decision&&assigned("reviewer")&&assigned("director")&&
    decision.seq>Math.max(last("reviewer").seq,last("director").seq);
   const visible=c.people.filter(p=>p.id===subject||director&&p.role!=="learner");
   function options(role){
    const choices=[],s=state(role);
    if(!active(role))return choices;
    if(role===person.role&&role!=="learner"){
     if(["pending","decline","withdraw","remove"].includes(s))choices.push("accept","decline");
     if(["accept","assign"].includes(s))choices.push("withdraw");
    }
    if(director&&assigned("director")&&role!=="director"&&role!=="learner"){
     if(s==="accept"||s==="assign"&&!assigned(role))choices.push("assign");
     if(s==="accept")choices.push("remove");
     if(s==="assign")choices.push("remove");
    }
    return choices;
   }
   const canReview=()=>mapping&&reviewer&&assigned("reviewer")&&assigned("director");
   const count=staffRoles.filter(assigned).length;
   const linked=validDecision()&&decision.action==="match";
   const teamReady=count===staffRoles.length&&active("learner")&&(!mapping||linked);
   const launch=readiness(c,events,person,assigned,teamReady,at);
   if(command){
    const {action,role,version,request,reason}=command;
    check(uuid(request)&&Number.isSafeInteger(version)&&ref(reason)&&roles.includes(role));
    const signature=hash([subject,version,action,role,reason,command.fingerprint]);
    const prior=events.find(x=>x.request===request);
    if(prior)check(prior.signature===signature);
    else{
     check(events.length===version);
     if(isCheck(action)){
      check(role===person.role);
      const row=launch.rows.find(x=>x.choices.includes(action));
      check(launch.controls.includes(action)||row);
      if(action.endsWith("/confirm"))check(row.report!==reason);
     }else if(["match","return"].includes(action)){
      check(canReview()&&role==="reviewer"&&command.fingerprint===mapping.fingerprint);
      check(!validDecision()||decision.action!==action);
     }else check(options(role).includes(action));
     const row={scope,seq:version+1,id:randomUUID(),actor:subject,action,role,stamp:at,reason,request,signature};
     db.prepare("insert into intake_event values(?,?,?,?,?,?,?,?,?,?)").run(...Object.values(row));
     events.push(row);
    }
    db.exec("commit");
    return visit(c,subject);
   }
   const result={org:c.org,role:person.role,version:events.length,synthetic,release:false,
    expires:c.expires,launch:person.role==="learner"?undefined:launch,rows:visible.map(p=>({role:p.role,label:p.label,evidence:p.evidence,until:p.until,
      qualification:p.role==="reviewer"?p.qualification:undefined,independence:p.role==="reviewer"?p.independence:undefined,
      state:state(p.role)==="assign"&&!assigned(p.role)?"recheck":state(p.role),choices:options(p.role)})),
    history:events.filter(e=>director||e.role===person.role).map(({seq,role,action,stamp,reason,actor})=>
      ({seq,role,action,stamp,reason,by:c.people.find(p=>p.id===actor).role}))};
   if(director||reviewer){
    result.count=count;result.total=staffRoles.length;
    if(mapping)result.mapping={...mapping,status:validDecision()?decision.action:"pending",
     choices:canReview()?["match","return"].filter(x=>!validDecision()||decision.action!==x):[]};
   }
   if(director&&teamReady){
    result.packet={launch,purpose:"Manual verification only",synthetic,release:false,org:c.org,tenant:c.tenant,run:c.run,
     registration:c.registration,plan:c.plan,market:c.market,course:c.course,revision:c.revision,
     expires:new Date(Math.min(Date.parse(c.expires),...c.people.map(p=>Date.parse(p.until)))).toISOString(),
     staff:Object.fromEntries(staffRoles.map(role=>[role,selector(role).id])),
     references:staffRoles.map(role=>({role,assignment:last(role).id,evidence:selector(role).evidence})),
     mapping:mapping?{...mapping,status:"reviewed locally",reviewer:selector("reviewer").id,decision:decision.id}:null};
   }
   db.exec("commit");
   return result;
  }catch(e){if(db.isTransaction)db.exec("rollback");throw e}
 }
 return {visit,close:()=>db.close()};
}
