import {readFileSync,realpathSync,lstatSync} from "node:fs";
import {intake} from "./intake.mjs";

// Only the original private ledger is accepted. Never consume a downloaded packet.
function readSetup(config,id){
 const file=config.staffConfig,path=file+".sqlite",run=config.runs[id];
 for(const name of [file,path]){
  const stat=lstatSync(name);
  if(!stat.isFile()||stat.mode&0o077||realpathSync(name)!==name)throw Error("Private evidence required");
 }
 const entries=JSON.parse(readFileSync(file,"utf8")).filter(x=>x.org===config.org);
 const c=entries[0];
 if(entries.length!==1||c.run!==id||c.registration!==run.registration||c.tenant!==config.tenant||
    c.studioTenant!==config.studioTenant||c.auth!==config.auth||c.build!==config.staffBuild||
    c.market!==run.market||c.plan!==run.plan||c.course!==run.exchange?.course||
    c.revision!==run.exchange.revision||c.people.some(p=>run.staff[p.role]!==p.id))
   throw Error("Staff record does not match");
 const ledger=intake(path,false,Date.now,true);
 try{return ledger.visit(c,run.staff.director)}finally{ledger.close()}
}
export function onRoster(config,id,role){
 if(!config.staffConfig)return true;
 try{
  const status=readSetup(config,id).rows.find(row=>row.role===role)?.state;
  return status===(role==="director"?"accept":"assign");
 }catch{return false}
}
export function firstClassIssues(config,id,central,inbox){
 if(!config.staffConfig)return [];
 try{
  const {launch,packet}=readSetup(config,id);
  if(launch.paused)return ["Teaching paused by staff"];
  if(!packet)return ["Complete current staff assignments and course identity review"];
  if(!launch.sealed)return ["First lesson checks need independent confirmation"];
  if(central.author!==packet.staff.author)return ["Studio author differs from the reviewed author"];
  const m=packet.mapping;
  if(m&&(m.decision!==inbox.mappingDecision||m.fingerprint!==central.fingerprint))
    return ["Receiver mapping does not match the current decision"];
  return [];
 }catch{return ["Private staff ledger unavailable or registration changed"]}
}
