import {progress} from "./review-jobs.mjs";
import { scheme, repeatedActivities } from "./editor.js";
// Local stdio only. Institution is fixed by the operator, never by a model.
import {createInterface} from "node:readline";
import {pathToFileURL} from "node:url";
import {readFileSync} from "node:fs";
import {institutions} from "../education/connector.mjs";
import {pathwaysFor,pack} from "../curriculum/pilots.mjs";
import {audit} from "./preflight.mjs";

const version="2025-06-18";
export function educationTools(org, snapshot, videoReport, jobsFile){
  if(!institutions.includes(org))throw Error("Select one institution");
  const catalogue=pathwaysFor(org);
  const tools=[];
  function tool(name,description,properties={}){
    tools.push({name,description,inputSchema:{type:"object",properties,required:Object.keys(properties),additionalProperties:false},annotations:{readOnlyHint:true,openWorldHint:false}});
  }
  tool("list_programmes","Private pilot programme codes for this institution. No approval implied.");
  tool("check_curriculum","Counts and coverage gaps in the bundled pilot edition. No answer keys or student data.",{programme:{type:"string",enum:catalogue.map(p=>p.id)}});
  tool("plan_activity_review","Rank bundled pilot programmes by repeated activities. Lesson numbers only. Intentional practice is possible. No draft changes.");
  tool("plan_teaching","Draft teaching weeks and review priorities from one bundled course. No content, schedule writes or release authority.",{programme:{type:"string",enum:catalogue.map(p=>p.id)}});
  if(videoReport)tool("review_video_coverage","Local evidence coverage by outcome number. Counts and timestamps only. No transcript, private decision or answer key.");
  if(jobsFile)tool("review_progress","Local draft checks, teaching minutes and proposed activity counts. Academic review remains pending.");
  if(snapshot)tool("review_readiness","Summarise the operator's local evidence snapshot. No live access, personal records or grants.");
  let state=0;
  return function handle(msg){
    const {method,id,params={}}=msg||{};
    const err=(code,message)=>({jsonrpc:"2.0",id:id??null,error:{code,message}});
    const result=value=>({jsonrpc:"2.0",id,result:value});
    if(msg?.jsonrpc!=="2.0"||typeof method!=="string")return err(-32600,"Invalid request");
    if(id===undefined){
      if(method==="notifications/initialized"&&state===1)state=2;
      return;
    }
    if(typeof id!=="string"&&!Number.isSafeInteger(id))return err(-32600,"Invalid id");
    if(method==="ping")return result({});
    if(method==="initialize"&&!state){
      state=1;
      return result({protocolVersion:version,capabilities:{tools:{}},serverInfo:{name:"omniqora-education",version:"1.0.0"}});
    }
    if(state!==2)return err(-32600,"Initialize first");
    if(method==="tools/list")return result({tools});
    if(method!=="tools/call")return err(-32601,"Unknown method");
    const definition=tools.find(x=>x.name===params?.name);
    const args=params?.arguments===undefined?{}:params.arguments;
    if(!definition||!args||typeof args!=="object"||Array.isArray(args)||Object.keys(args).length!==definition.inputSchema.required.length||
      !definition.inputSchema.required.every(k=>Object.hasOwn(args,k)&&definition.inputSchema.properties[k].enum.includes(args[k])))
      return err(-32602,"Unknown tool or invalid parameters");
    try{
      let data;
      if(params.name==="review_progress")data={jobs:progress(jobsFile,org)};
      if(params.name==="list_programmes")data={catalogue};
      if(params.name==="plan_activity_review"){
        const queue=catalogue.map(({id})=>{
          const groups=repeatedActivities(pack(id,org));
          return {programme:id,groups,repeats:groups.reduce((n,g)=>n+g.length-1,0)};
        }).filter(row=>row.repeats).sort((a,b)=>b.repeats-a.repeats);
        data={source:"bundled pilot",checked:catalogue.length,queue};
      }
      if(params.name==="plan_teaching"){
        const rows=scheme(pack(args.programme,org));
        data={programme:args.programme,source:"bundled pilot",assumedTermWeeks:12,rows,
          review:rows.filter(r=>r.duplicateQuestion||r.repeatedActivity||!r.assessment).map(r=>r.lesson)};
      }
      if(params.name==="check_curriculum"){
        const course=pack(args.programme,org),rows=course.classes;
        data={repeatedActivities:repeatedActivities(course),programme:args.programme,lessons:rows.length,slides:rows.reduce((n,l)=>n+l.content.slides.length,0),
          outcomes:course.outcomes.length,unmapped:course.outcomes.flatMap((_,i)=>rows.some(l=>l.ids.includes(i))?[]:[i+1]),
          missingAssessment:rows.flatMap((l,i)=>l.content.quiz&&l.content.rubric&&l.content.markScheme?[]:[i+1])};
      }
      if(params.name==="review_video_coverage"){
        const report=videoReport();
        if(report.org!==org||!Array.isArray(report.rows)||!report.rows.length||report.rows.length>120||
            !Array.isArray(report.sources)||report.sources.length<1||report.sources.length>12)throw Error();
        const rows=report.rows.map((r,i)=>{
          if(!Array.isArray(r.refs)||r.refs.length>report.sources.length)throw Error();
          const evidence=r.refs.map(({source,at})=>{
            if(!Number.isInteger(source)||source<0||source>=report.sources.length||
                !Number.isFinite(at)||at<0||at>=86400)throw Error();
            return {source:source+1,seconds:Math.floor(at)};
          });
          return {outcome:i+1,evidence,gap:!evidence.length,decision:!!r.decision?.trim(),drafted:!!r.lesson};
        });
        data={recordings:report.sources.length,rows};
      }
      if(params.name==="review_readiness"){
        const input=snapshot();if(input.org!==org)throw Error();
        const {issues,pendingMappings}=audit(input);
        data={source:"local snapshot",issues,pendingMappings};
      }
      const structuredContent={institution:org,learnerRelease:false,...data};
      return result({structuredContent,content:[{type:"text",text:JSON.stringify(structuredContent)}]});
    }catch{return result({isError:true,content:[{type:"text",text:"No verified result. Check the local inputs."}]})}
  };
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const file=process.env.EDU_REVIEW_SNAPSHOT;
  const report=process.env.EDU_VIDEO_REPORT;
  const handle=educationTools(process.argv[2],file?()=>JSON.parse(readFileSync(file,"utf8")):undefined,
    report?()=>JSON.parse(readFileSync(report,"utf8")):undefined,process.env.EDU_REVIEW_JOBS);
  for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
    try{const r=handle(JSON.parse(line));if(r)console.log(JSON.stringify(r))}
    catch{console.log(JSON.stringify({jsonrpc:"2.0",id:null,error:{code:-32700,message:"Invalid JSON"}}))}
  }
}
