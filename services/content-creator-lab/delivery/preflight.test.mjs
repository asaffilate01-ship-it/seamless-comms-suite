import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID as uuid} from "node:crypto";
import {readFileSync} from "node:fs";
import {audit,candidates} from "./preflight.mjs";
import {blueprint} from "./blueprints.mjs";
import {institutions} from "../education/connector.mjs";
import {rehearsalStaff} from "./operations.mjs";
function fixture(org){
 const tenant=uuid(),studioTenant=uuid(),origin="https://campus.invalid",service="https://service.invalid";
 const staff=Object.fromEntries(Object.keys(rehearsalStaff).map(k=>[k,uuid()]));
 const run={staff,registration:uuid()};
 const revision={tenant_id:studioTenant,institution:org,course:uuid(),author:uuid(),revision:1,
   event_id:uuid(),fingerprint:"a".repeat(64),independent:true,acknowledged:true};
 return {org,tenant,studioTenant,service,origin,runs:{[uuid()]:run},
  bindings:[{tenant,org,service,origin,expires:new Date(Date.now()+60000).toISOString()}],
  grants:Object.entries(staff).map(([role,user_id])=>({role,user_id,org,tenant,active:true,mfa:true})),
  reviewers:[{institution:org,tenant_id:studioTenant,subject:uuid(),mfa:true}],
  central:[revision],inbox:[{...revision,state:"pending_local_review"}]};
}
for(const org of institutions)test("Commissioning scope and disk for "+org,()=>{
 const x=fixture(org);
 assert.equal(blueprint(org),readFileSync(new URL("./blueprints/"+org+".yaml",import.meta.url),"utf8"));
 assert.deepEqual(audit(x).issues,[]);
 assert.equal(audit(x).learnerRelease,false);
 assert.ok(audit({...x,bindings:x.bindings.concat(x.bindings)}).issues.length);
 assert.ok(audit(x,Date.now()+120000).issues.length);
 x.grants[1].tenant=uuid();x.grants[2].mfa=false;x.grants[3].active=false;
 x.reviewers[0].subject=x.central[0].author;
 const report=audit(x);
 assert.equal(report.issues.length,4);
 assert.ok(!JSON.stringify(report).includes(x.grants[0].user_id));
 assert.throws(()=>audit({...x,studioTenant:uuid()}));
});
test("Draft links remain proposals and exclude stale, duplicate and released identities",()=>{
 const x=fixture("skillfinch"),r=x.central[0];
 r.event_id=null;r.independent=false;r.acknowledged=false;r.course=uuid();
 const select=()=>candidates(x.central,x.inbox,x.studioTenant,x.org);
 assert.equal(select().length,1);
 assert.equal(audit(x).learnerRelease,false);
 x.inbox.push({...x.inbox[0]});assert.equal(select().length,0);x.inbox.pop();
 x.central.push({...r,revision:2,fingerprint:"b".repeat(64)});assert.equal(select().length,0);x.central.pop();
 r.event_id=uuid();assert.equal(select().length,0);
});

import {portfolio} from "./preflight.mjs";
test("Portfolio aggregates only redacted scoped evidence and never releases",()=>{
 const now=Date.now();
 const rows=institutions.map(org=>({...fixture(org),issued:new Date(now-1000).toISOString(),expires:new Date(now+10000).toISOString(),revoked:false}));
 const result=portfolio(rows,now);
 assert.equal(result.length,10);
 assert.ok(result.every(r=>r.state==="independent review" && !r.learnerRelease));
 rows[0].grants[1].mfa=false;
 rows[1].revoked=true;
 rows[2].tenant="bad";
 const issues=portfolio([...rows.slice(0,-1),rows[3]],now);
 assert.equal(issues[0].tasks[0].owner,"registrar");
 assert.equal(issues[1].state,"refresh");
 assert.equal(issues[2].state,"invalid");
 assert.equal(issues[3].state,"ambiguous");
 assert.equal(issues.at(-1).state,"missing");
 assert.equal(portfolio(rows,now+10000)[0].state,"refresh");
 assert.throws(()=>portfolio([{org:"unknown"}]));
 assert.doesNotMatch(JSON.stringify(issues),/[0-9a-f]{8}-|https:/);
});

import {educationReport} from "./education-report.mjs";
test("The offline education report never embeds raw roster or approval snapshots",()=>{
 const now=Date.now(),x=fixture("skillfinch");
 const snapshot={...x,issued:new Date(now-1000).toISOString(),expires:new Date(now+10000).toISOString(),revoked:false,notes:"</script>SECRET"};
 const html=educationReport([snapshot],now);
 assert.match(html,/independent review/);
 assert.match(html,/SkillFinch/);
 assert.doesNotMatch(html,/SECRET|privateKey|markScheme|[a-f0-9]{8}-[a-f0-9]{4}-|campus\.invalid/);
 assert.equal((html.match(/<script>/g)||[]).length,1);
 assert.throws(()=>educationReport([{org:"unknown"}]));
});
