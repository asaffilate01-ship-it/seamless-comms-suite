import assert from "node:assert/strict";
import {review} from "../../src/modules/transformation/transaction-review.ts";
const row=(kind,id,data={})=>({kind,id,revision:1,data:{id,owner:"Team",evidence_ref:"document",...data}});
const today="2027-01-02";
const agreement=(id,currency,monthly_cost,exit_date,status="active")=>row("tsa",id,{currency,monthly_cost,exit_date,status});
const records=[
 row("company","A"),row("company","B"),row("control","C",{status:"failed"}),
 row("checkpoint","X",{blocking:true,status:"not_applicable",exception_reason:"Outside scope"}),
 row("tdd_finding","F",{finding_status:"mitigating",severity:"critical"}),
 row("asset","M",{day_one_required:true,disposition:"separate",transferability:"restricted",company_id:"A",target_company_id:"B"}),
 row("tsa_obligation","O",{tsa_id:"T",provider_company_id:"A",recipient_company_id:"B",consent_status:"confirmed",exit_roadmap:"Cutover"}),
 row("tsa_obligation","bad",{tsa_id:"missing",provider_company_id:"A",recipient_company_id:"A",consent_status:"draft"}),
 agreement("T","GBP","0.10","2027-02-01"),agreement("T2","GBP","0.20","2027-01-01"),agreement("T3","EUR","3100","2027-03-01"),
 agreement("T4","EUR","999","2027-01-01","exited"),agreement("T5","GBP","invalid","2027-02-30"),
 row("business_financials","P",{period_start:"2026-12-31",period_end:"2026-01-01"}),
 row("receivable","I",{outstanding:"0",due_date:"2026-01-01"}),
 row("receivable","H",{outstanding:"100",due_date:"2026-01-01",collection_hold:true}),
 row("planning_scope","S",{requirements_ref:"scope",target_company_id:"B",day_one_date:"2027-04-01",inventory_complete:true,workforce_complete:true,costs_complete:true}),
 row("person_private","hidden"),row("constructor","inherited")
];
const before=JSON.stringify(records);
const {entries,charges}=review(records,today);
assert.deepEqual(charges,["EUR 3,100.00","GBP 0.30"]);
assert.equal(JSON.stringify(records),before);
const find=id=>entries.find(e=>e.row.id===id);
for(const id of ["C","F","M","bad","T2","T5"])assert.equal(find(id).priority,0,id);
for(const id of ["T","P","H"])assert.equal(find(id).priority,1,id);
for(const id of ["S","X","O","T3","T4","I"])assert.equal(find(id).priority,2,id);
assert.equal(find("H").reasons.length,2);
assert.equal(find("hidden"),undefined);
assert.equal(find("inherited"),undefined);
assert.deepEqual(review([],today),{entries:[],charges:[]});
console.log("Passed transaction scope, transfer, TSA linkage, consent, exit dates, exact currency totals, evidence and account checks");
