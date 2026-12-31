import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import {pathwaysFor,pack} from "../curriculum/pilots.mjs";
import {institutions} from "../education/connector.mjs";
import {scheme} from "./editor.js";
import {propose} from "./review-pack.mjs";

// Checkpoint only numeric review indicators. No learner data or free text.
function tasks(org){
  if(!institutions.includes(org)) throw Error("Unknown institution");
  return pathwaysFor(org).map(({id})=>{
    const revision=createHash("sha256").update(JSON.stringify(["review-v1",org,id,pack(id,org)])).digest("hex");
    return [org,id,revision];
  });
}
export function progress(file,org){
  const rows=tasks(org);
  const db=new DatabaseSync(file,{readOnly:true});
  try{
    const read=db.prepare("SELECT state,attempts,changes,gaps,minutes FROM edu_review_job WHERE org=? AND programme=? AND revision=?");
    return rows.map(args=>{
      const row=read.get(...args);
      const programme=args[1];
      if(!row)return {programme,state:"pending"};
      if(!["failed","checked"].includes(row.state) ||
        ![row.attempts,row.changes,row.gaps,row.minutes].every(x=>Number.isSafeInteger(x)&&x>=0))throw Error("Invalid checkpoint");
      return {programme,...row};
    });
  } finally { db.close(); }
}
export function runChecks(file,org,limit=Infinity,build=propose){
  const rows=tasks(org);
  const db=new DatabaseSync(file);
  try{
    db.exec(`PRAGMA busy_timeout=5000;
      PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS edu_review_job(
        org TEXT, programme TEXT, revision TEXT, state TEXT, attempts INTEGER,
        changes INTEGER, gaps INTEGER, minutes INTEGER,
        PRIMARY KEY(org,programme,revision)) STRICT;`);
    const read=db.prepare("SELECT state,attempts FROM edu_review_job WHERE org=? AND programme=? AND revision=?");
    const write=db.prepare("INSERT OR REPLACE INTO edu_review_job VALUES (?,?,?,?,?,?,?,?)");
    // An interrupted transaction rolls back just this edition. Another
    // worker must recheck the revision under the write lock before working.
    for(const args of rows){
      if(limit<=0) break;
      db.exec("BEGIN IMMEDIATE");
      const prev=read.get(...args);
      if(prev?.state!=="checked" && (prev?.attempts??0)<3){
        let values;
        try{
          const {course,changes}=build(org,args[1]);
          const plan=scheme(course);
          const gaps=plan.filter(l=>l.duplicateQuestion || l.repeatedActivity || !l.assessment).length;
          values=["checked",changes.length,gaps,plan.reduce((n,l)=>n+l.minutes,0)];
        }catch{ values=["failed",0,0,0]; }
        const [state,...metrics]=values;
        write.run(...args,state,(prev?.attempts??0)+1,...metrics);
        limit--;
      }
      db.exec("COMMIT");
    }
  } finally { db.close(); }
  return progress(file,org);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  process.umask(0o077);
  const [, ,org,file]=process.argv;
  const jobs=runChecks(file,org);
  console.log(JSON.stringify({institution:org,learnerRelease:false,jobs},null,2));
  if(jobs.some(j=>j.state!=="checked"))process.exitCode=1;
}
