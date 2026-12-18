import { test } from "node:test";
import assert from "node:assert/strict";
import { finishScopedIntelligenceJob, type ScopedJobFinish } from "../../src/modules/intelligence/scoped-job-finish.ts";

const now = new Date("2026-12-11T11:00:00.000Z");
const input: ScopedJobFinish = {
 tenantId:"tenant-a", productKey:"dishbee", jobId:"job-a", attempts:2, success:true,
 result:{reviewed:false}, providerKey:"fixture", model:"fixture", waitingReview:false,
};
function fixture(jobOverrides:Record<string,unknown>={}, runOverrides:Record<string,unknown>={}) {
 const job:Record<string,any> = {
  id:input.jobId, tenant_id:input.tenantId, product_key:input.productKey,
  status:"processing", worker_key_id:"worker-a", attempts:2,
  locked_at:"2026-12-11T10:58:00.000Z", subject_type:"ai_agent_run", subject_id:"run-a",
  job_type:"agent.run", ...jobOverrides,
 };
 const run:Record<string,any> = { id:"run-a",tenant_id:input.tenantId,product_key:input.productKey,status:"running",...runOverrides };
 const calls:string[] = [];
 const db = {
  from(table:string) {
   calls.push(table);
   const row=table==="intelligence_jobs"?job:run;
   const predicates:Array<()=>boolean>=[];
   let patch:Record<string,unknown>={};
   const builder={
    update(value:Record<string,unknown>){patch=value;return builder;},
    eq(key:string,value:unknown){predicates.push(()=>row[key]===value);return builder;},
    gt(key:string,value:string){predicates.push(()=>typeof row[key]==="string"&&row[key]>value);return builder;},
    in(key:string,values:unknown[]){predicates.push(()=>values.includes(row[key]));return builder;},
    select(){return builder;},
    async maybeSingle(){
     if(!predicates.every(p=>p()))return {data:null,error:null};
     Object.assign(row,patch);return {data:{...row},error:null};
    },
   };
   return builder;
  }
 };
 return {db,job,run,calls};
}
test("only a current tenant/product/worker/attempt can finish; duplicate receipt cannot rewrite",async()=>{
 const f=fixture();
 assert.deepEqual(await finishScopedIntelligenceJob(f.db,"worker-a",input,now),{outcome:"settled",status:"completed"});
 assert.equal(f.job.status,"completed");
 assert.equal(f.job.locked_at,null);
 assert.equal(f.run.status,"completed");
 assert.deepEqual(f.run.result,input.result);
 assert.deepEqual(await finishScopedIntelligenceJob(f.db,"worker-a",{...input,result:{changed:true}},now),{outcome:"refused"});
 assert.deepEqual(f.job.result,input.result);
});
test("foreign tenant, product, worker, stale attempt, expired lease and terminal state refuse before parent mutation",async()=>{
 for(const overrides of [
  {tenant_id:"tenant-b"}, {product_key:"other"}, {worker_key_id:"worker-b"}, {attempts:3},
  {locked_at:"2026-12-11T10:50:00.000Z"}, {locked_at:null}, {status:"cancelled"}, {status:"completed"},
 ]){
  const f=fixture(overrides),before={...f.job};
  assert.deepEqual(await finishScopedIntelligenceJob(f.db,"worker-a",input,now),{outcome:"refused"});
  assert.deepEqual(f.job,before);assert.equal(f.run.status,"running");assert.deepEqual(f.calls,["intelligence_jobs"]);
 }
});
test("missing worker, malformed attempt and invalid clock are rejected without DB calls",async()=>{
 const f=fixture();
 for(const attempts of [0,-1,1.5,Infinity,2147483648])assert.equal((await finishScopedIntelligenceJob(f.db,"worker-a",{...input,attempts},now)).outcome,"refused");
 assert.equal((await finishScopedIntelligenceJob(f.db,"",input,now)).outcome,"refused");
 assert.equal((await finishScopedIntelligenceJob(f.db,"worker-a",input,new Date("invalid"))).outcome,"refused");
 assert.deepEqual(f.calls,[]);
});
test("explicit failed attempt retains legacy retry backoff and never marks parent failed prematurely",async()=>{
 const f=fixture();
 assert.deepEqual(await finishScopedIntelligenceJob(f.db,"worker-a",{...input,success:false,error:"fixture failure"},now),{outcome:"settled",status:"queued"});
 assert.equal(f.job.next_attempt_at,"2026-12-11T11:04:00.000Z");assert.equal(f.run.status,"running");
 assert.deepEqual(f.calls,["intelligence_jobs"]);
 const terminal=fixture({attempts:5});
 assert.deepEqual(await finishScopedIntelligenceJob(terminal.db,"worker-a",{...input,attempts:5,success:false},now),{outcome:"settled",status:"failed"});
 assert.equal(terminal.run.status,"failed");
});
test("waiting review is preserved; foreign or cancelled parent requires reconciliation",async()=>{
 const review=fixture();
 assert.deepEqual(await finishScopedIntelligenceJob(review.db,"worker-a",{...input,waitingReview:true},now),{outcome:"settled",status:"waiting_review"});
 assert.equal(review.run.status,"waiting_review");assert.equal(review.run.completed_at,null);
 for(const overrides of [{product_key:"other"},{tenant_id:"tenant-b"},{status:"cancelled"}]){
  const f=fixture({},overrides),before={...f.run};
  assert.deepEqual(await finishScopedIntelligenceJob(f.db,"worker-a",input,now),{outcome:"reconciliation_required",status:"completed"});
  assert.deepEqual(f.run,before);assert.equal(f.job.status,"completed");
 }
});
test("transport ambiguity does not manufacture success or attempt a second write",async()=>{
 let calls=0;
 const db={from(){calls++;throw Error("synthetic private error");}};
 assert.deepEqual(await finishScopedIntelligenceJob(db,"worker-a",input,now),{outcome:"unavailable"});
 assert.equal(calls,1);
 const f=fixture();
 const uncertain={from(table:string){if(table==="ai_agent_runs")throw Error("private projection error");return f.db.from(table);}};
 assert.deepEqual(await finishScopedIntelligenceJob(uncertain,"worker-a",input,now),{outcome:"reconciliation_required",status:"completed"});
 assert.equal(f.job.status,"completed");
});
test("non-agent job completion does not touch the run projection",async()=>{
 const f=fixture({job_type:"event.projection"});
 assert.equal((await finishScopedIntelligenceJob(f.db,"worker-a",input,now)).outcome,"settled");
 assert.deepEqual(f.calls,["intelligence_jobs"]);
});
