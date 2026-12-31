import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {institutions} from "../education/connector.mjs";
import {educationTools} from "./education-mcp.mjs";
import {runChecks,progress} from "./review-jobs.mjs";
function fixture(t){
  const dir=mkdtempSync(tmpdir()+"/checks-");
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir+"/jobs.db";
}
test("resume checks without duplicating work and expose only the configured institution",t=>{
  const file=fixture(t);
  const first=runChecks(file,"skillfinch",1);
  assert.equal(first.filter(j=>j.state==="checked").length,1);
  assert.ok(progress(file,"unipathway").every(j=>j.state==="pending"));
  const jobs=institutions.flatMap(org=>runChecks(file,org));
  assert.ok(jobs.every(j=>j.attempts===1 && j.state==="checked" && j.minutes>0));
  assert.equal(jobs.length,119);
  assert.equal(jobs.reduce((n,j)=>n+j.changes,0),235);
  const handle=educationTools("skillfinch",undefined,undefined,file);
  handle({jsonrpc:"2.0",id:1,method:"initialize"});
  handle({jsonrpc:"2.0",method:"notifications/initialized"});
  const call=args=>handle({jsonrpc:"2.0",id:2,method:"tools/call",params:{name:"review_progress",arguments:args}});
  assert.ok(call({org:"unipathway"}).error);
  assert.deepEqual(call({}).result.structuredContent,{institution:"skillfinch",learnerRelease:false,jobs:progress(file,"skillfinch")});
});
test("retry isolated failures, stop after three and never expose exception text",t=>{
  const file=fixture(t);
  const fail=()=>{throw Error("sensitive")};
  for(let i=0;i<4;i++)runChecks(file,"skillfinch",1,fail);
  const jobs=runChecks(file,"skillfinch");
  assert.equal(jobs[0].attempts,3);
  assert.equal(jobs[0].state,"failed");
  assert.equal(jobs[1].state,"checked");
  assert.equal(jobs[1].attempts,2);
  assert.ok(!JSON.stringify(jobs).includes("sensitive"));
});
