import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";

async function loadTs(relative,deps={}){
 const source=await readFile(new URL(relative,import.meta.url),"utf8");
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 const mod={exports:{}};
 vm.runInNewContext(compiled.outputText,{
  exports:mod.exports,module:mod,
  require(id){if(!(id in deps))throw new Error("Unapproved dependency "+id);return deps[id];},
 });
 return mod.exports;
}
const catalog=await loadTs("../../src/modules/agent-factory/catalogue.ts");
const planner=await loadTs("../../src/modules/agent-factory/planner.ts",{"./catalogue":catalog});
const cricketPolicy=await loadTs("../../src/modules/intelligence/criclume-policy.ts");

test("CricLume cannot queue unbudgeted AI runs on Omniqora generic route",async()=>{
 assert.equal(cricketPolicy.legacyIntelligenceRunAllowed("criclume"),false);
 assert.equal(cricketPolicy.legacyIntelligenceRunAllowed("  CriClUmE "),false);
 assert.equal(cricketPolicy.legacyIntelligenceRunAllowed("dishbee"),true);
 assert.match(cricketPolicy.CRICLUME_BUDGET_REQUIRED,/budgeted Agent Factory admission/);
 const route=await readFile(new URL("../../src/modules/intelligence/service.server.ts",import.meta.url),"utf8");
 assert.match(route,/if\(!legacyIntelligenceRunAllowed\(input.productKey\)\)/);
 assert.match(route,/BUDGETED_ADMISSION_REQUIRED/);
 assert.match(route,/connection.verify/);
 assert.match(route,/intelligence.connection.verify/);
 assert.match(route,/modelExecutionReady:false/);
});

test("universal agent factory covers every product, plus named SaaS blueprints",()=>{
 for(const key of ["xpertjobs","autohashi","zivvo","craftvaro","gabley","taxnuvia","lawquo","eventplanr","dishbee","finvessa","haccora","kindelo","moneybridge","unipathway","formation-genie","merqano","criclume"]){
  const agents=catalog.agentsForProduct(key);
  assert.ok(agents.some(a=>a.key==="shared.daily-brief"),"missing core for "+key);
  assert.ok(agents.some(a=>a.productKeys.includes(key)),"missing vertical for "+key);
 }
 assert.ok(catalog.agentsForProduct("unregistered-saas").some(a=>a.key==="shared.crm-assistant"));
 const keys=catalog.agentBlueprints.map(x=>x.key);
 assert.equal(keys.length,new Set(keys).size);
 assert.ok(catalog.mcpConnectorFamilies.length>=15);
 assert.ok(catalog.mcpConnectorFamilies.every(f=>f.status==="catalogue_only"));
});

test("CricLume cricket agents are exclusively read-only or human-reviewed drafts",()=>{
 const agents=catalog.agentsForProduct("criclume").filter(a=>a.key.startsWith("criclume."));
 assert.equal(agents.length,6);
 assert.ok(agents.every(a=>a.requiredCapabilities.length===1));
 assert.ok(agents.every(a=>a.requiredCapabilities[0]==="criclume.matches.aggregate.read"));
 assert.ok(agents.every(a=>["read_only","draft"].includes(a.mode)));
 assert.ok(agents.every(a=>a.risk==="sensitive"));
 const denied=planner.planAgentActivation({
  productKey:"criclume",blueprintKey:"criclume.match-analyst",
  verifiedCapabilities:[],approvedCapabilities:[]
 });
 assert.equal(denied.status,"design_only");
 const accepted=planner.planAgentActivation({
  productKey:"criclume",blueprintKey:"criclume.match-analyst",
  verifiedCapabilities:["criclume.matches.aggregate.read"],
  approvedCapabilities:["criclume.matches.aggregate.read"]
 });
 assert.equal(accepted.status,"configuration_ready");
 assert.equal(accepted.requiresHumanReview,true);
});

test("tenant tool permissions and live connector verification are both required",()=>{
 const denied=planner.planAgentActivation({productKey:"xpertjobs",blueprintKey:"xpertjobs.candidate-review",verifiedCapabilities:[],approvedCapabilities:[]});
 assert.equal(denied.status,"design_only");
 assert.deepEqual(JSON.parse(JSON.stringify(denied.unavailableCapabilities)),["recruitment.applications.read"]);
 const unapproved=planner.planAgentActivation({productKey:"xpertjobs",blueprintKey:"xpertjobs.candidate-review",
  verifiedCapabilities:["recruitment.applications.read"],approvedCapabilities:[]});
 assert.equal(unapproved.status,"design_only");
 const planned=planner.planAgentActivation({productKey:"xpertjobs",blueprintKey:"xpertjobs.candidate-review",
  verifiedCapabilities:["recruitment.applications.read"],approvedCapabilities:["recruitment.applications.read"]});
 assert.equal(planned.status,"configuration_ready");
 assert.equal(planned.requiresHumanReview,true);
 assert.match(planned.reason,/independent use-case approval/);
 assert.equal(planner.planAgentActivation({productKey:"lawquo",blueprintKey:"xpertjobs.candidate-review",
  verifiedCapabilities:[],approvedCapabilities:[]}),null);
});

const verifiedAt="2026-10-11T12:00:00.000Z",now=new Date("2026-10-12T12:00:00.000Z");
const base={currency:"GBP",priceVersion:"approved-rate-1",verifiedAt,
 inputPerMillionMinor:1000,cachedInputPerMillionMinor:100,outputPerMillionMinor:4000,
 minimumRiskGrade:"regulated",approved:true,evaluationPassed:true,supportedRegions:["GB"],supportedCapabilities:["text"]};
const rates=[
 {...base,providerKey:"provider-a",modelKey:"capable-a"},
 {...base,providerKey:"provider-b",modelKey:"capable-b",inputPerMillionMinor:500,cachedInputPerMillionMinor:undefined,outputPerMillionMinor:1000},
 {...base,providerKey:"stale",modelKey:"cheap",verifiedAt:"2025-01-01T00:00:00.000Z",inputPerMillionMinor:0,outputPerMillionMinor:0},
 {...base,providerKey:"not-evaluated",modelKey:"cheap",evaluationPassed:false,inputPerMillionMinor:0,outputPerMillionMinor:0},
];
const request={tariffs:rates,currency:"GBP",risk:"regulated",region:"GB",requiredModelCapabilities:["text"],
 runBudgetMinor:100,now,workload:{inputTokens:10000,cachedInputTokens:4000,outputTokens:3000,expectedToolCostMinor:3}};

test("cost router chooses evaluated verified cheapest model, not stale or unapproved offers",()=>{
 const choice=planner.routeByVerifiedCost(request);
 assert.equal(choice.providerKey,"provider-b");
 assert.equal(choice.estimatedCostMinor,11);
 assert.equal(planner.routeByVerifiedCost({...request,runBudgetMinor:10}),null);
 assert.equal(planner.routeByVerifiedCost({...request,region:"DE"}),null);
 assert.equal(planner.routeByVerifiedCost({...request,requiredModelCapabilities:["video"]}),null);
 assert.equal(planner.routeByVerifiedCost({...request,currency:"USD"}),null);
 assert.equal(planner.routeByVerifiedCost({...request,workload:{...request.workload,cachedInputTokens:11000}}),null);
});

test("agent registration is explicitly an assessed use case, not implicit live execution",async()=>{
 const ui=await readFile(new URL("../../src/modules/agent-factory/AgentFactoryPanel.tsx",import.meta.url),"utf8");
 const route=await readFile(new URL("../../src/routes/_authenticated/app.intelligence.tsx",import.meta.url),"utf8");
 assert.match(ui,/upsertAiUseCase/);
 assert.match(ui,/execution:"not_enabled"/);
 assert.match(ui,/Register for independent review/);
 assert.match(ui,/queueBudgetedFactoryTask/);
 assert.match(ui,/providerReady/);
 // Reject direct global fetch() calls, but permit approved React Query operations.refetch().
 assert.doesNotMatch(ui,/createActionProposal|\bfetch\s*\(/);
 assert.match(route,/AgentFactoryPanel/);
 const doc=await readFile(new URL("../../docs/ai-factory/UNIVERSAL-AGENT-FACTORY.md",import.meta.url),"utf8");
 assert.match(doc,/budget reservations/i);
 assert.match(doc,/made-up percentage savings/i);
});

test("CricLume budget admission remains service-only, region-priced and worker quarantined",async()=>{
 const sql=await readFile(new URL("../../supabase/migrations/20261025090000_criclume_budgeted_admission_v1.sql",import.meta.url),"utf8");
 assert.match(sql,/CREATE TABLE public.criclume_ai_pilot_controls/);
 assert.match(sql,/enabled boolean NOT NULL DEFAULT false/);
 assert.match(sql,/worker_ready boolean NOT NULL DEFAULT false/);
 assert.match(sql,/CREATE TABLE public.criclume_ai_source_bindings/);
 assert.match(sql,/CREATE TABLE public.criclume_ai_budgeted_admissions/);
 assert.match(sql,/FORCE ROW LEVEL SECURITY/);
 assert.match(sql,/auth.role\(\) IS DISTINCT FROM 'service_role'/);
 assert.match(sql,/intelligence.run.budgeted/);
 assert.match(sql,/intelligence.run.cancel/);
 assert.match(sql,/source_organisation_id=_source_org/);
 assert.match(sql,/Independently approved aggregate-only cricket agent required/);
 assert.match(sql,/r.evaluation_passed/);
 assert.match(sql,/r.status='approved'/);
 assert.match(sql,/country=ANY\(r.supported_regions\)/);
 assert.match(sql,/CASE uc.risk_level WHEN 'high' THEN 3/);
 assert.match(sql,/budget.reserved_minor\+budget.spent_minor\+chosen.cost_minor>budget.limit_minor/);
 assert.match(sql,/ai_budgeted_run_reservations/);
 assert.match(sql,/criclume.budgeted.readonly/);
 assert.match(sql,/j.job_type NOT IN\(/);
 assert.match(sql,/job.attempts<>0/);
 assert.match(sql,/s.v->'brandIds' IS NULL/);
 assert.match(sql,/s.v->'locationIds' IS NULL/);
 assert.match(sql,/status='released'/);
 assert.doesNotMatch(sql,/set_config\(.+request.jwt.claim.sub/);
 assert.doesNotMatch(sql,/EXECUTE format\(.+user_supplied/);
});

test("cost routing requires explicit approval, finite freshness and exact rounding",()=>{
 for(const patch of [{approved:"false"},{evaluationPassed:1},{modelKey:" "},{providerKey:" "},{priceVersion:" "}]){
   assert.equal(planner.routeByVerifiedCost({...request,tariffs:[{...rates[0],...patch}]}),null);
 }
 assert.equal(planner.routeByVerifiedCost({...request,maxAgeDays:Infinity}),null);
 const exact={...request,tariffs:[{...rates[0],inputPerMillionMinor:1000001}],
  workload:{inputTokens:1000000000001,cachedInputTokens:0,outputTokens:0,expectedToolCostMinor:0},
  runBudgetMinor:1000001000001};
 assert.equal(planner.routeByVerifiedCost(exact),null);
 assert.equal(planner.routeByVerifiedCost({...exact,runBudgetMinor:1000001000002}).estimatedCostMinor,1000001000002);
});
