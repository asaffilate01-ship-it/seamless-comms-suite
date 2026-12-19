import {expect,test} from "bun:test";
import {canRespond,practiceMoney,proposalOpen,requestReviewActions,practiceDate} from "../../src/modules/practice-delivery/presentation";
test("role and request status affordances",()=>{
 expect(canRespond("client_owner","outstanding")).toBe(true);
 expect(canRespond("client_contributor","rejected")).toBe(true);
 expect(canRespond("client_viewer","outstanding")).toBe(false);
 expect(canRespond("client_owner","submitted")).toBe(false);
 expect(requestReviewActions("submitted")).toEqual(["accepted","rejected","waived"]);
 expect(requestReviewActions("accepted")).toEqual([]);
});
test("proper minor unit and date display and proposal expiry",()=>{
 expect(practiceMoney(12345,"GBP")).toBe("£123.45");
 expect(practiceMoney(500,"JPY")).toContain("500");
 expect(practiceDate(null)).toBe("Not set");
 expect(proposalOpen("issued","2026-01-01",Date.parse("2026-02-01"))).toBe(false);
 expect(proposalOpen("issued",null)).toBe(true);
});

import {filterRequests,requestCounts,requestDeadline,checkFileSelection,isOverdue,checkBatchSelection,historyRange} from "../../src/modules/practice-delivery/request-workflow";
test("queue prioritises review, overdue and correction with explicit status filters",()=>{
 const rows=[{id:"1",title:"Bank statements",status:"outstanding",clientName:"North Ltd",due_at:"2026-12-20"},{id:"2",title:"Annual report",status:"submitted",clientName:"South Ltd"},{id:"3",title:"VAT return",status:"rejected",clientName:"North Ltd",due_at:"2026-12-18"},{id:"4",title:"Archive",status:"accepted",due_at:"2026-12-01"},{id:"5",title:"Payroll",status:"outstanding",description:"December records",due_at:null}];
 const now=Date.parse("2026-12-19");
 expect(filterRequests(rows,"action","",now).map(x=>x.id)).toEqual(["2","3","1","5"]);
 expect(filterRequests(rows,"overdue","north VAT",now).map(x=>x.id)).toEqual(["3"]);
 expect(filterRequests(rows,"all","december",now).map(x=>x.id)).toEqual(["5"]);
 expect(requestCounts(rows,now)).toEqual({submitted:1,overdue:1,action:4});
 expect(isOverdue(rows[3],now)).toBe(false);
 expect(rows.map(x=>x.id)).toEqual(["1","2","3","4","5"]);
});
test("date boundaries and file selection are strict before server submission",()=>{
 expect(requestDeadline("2027-01-04")).toBe("2027-01-04T23:59:59.999Z");
 expect(requestDeadline("")).toBe(null);
 expect(()=>requestDeadline("2026-02-30")).toThrow();
 expect(checkFileSelection({name:"records.csv",size:100,type:"application/vnd.ms-excel"})).toBe("text/csv");
 expect(()=>checkFileSelection({name:"records.xls",size:100,type:"application/vnd.ms-excel"})).toThrow();
 expect(()=>checkFileSelection({name:"records.pdf",size:5*1024*1024+1,type:"application/pdf"})).toThrow();
});

test("bounded selection and exact page navigation",()=>{
 const file={name:"records.pdf",size:100,type:"application/pdf"};
 expect(checkBatchSelection([file,{name:"data.csv",size:120,type:""}])).toEqual(["application/pdf","text/csv"]);
 expect(()=>checkBatchSelection(Array(6).fill(file))).toThrow();
 expect(()=>checkBatchSelection([{...file,size:3*1024*1024},{...file,size:3*1024*1024}])).toThrow("combined");
 expect(historyRange(0,20,43)).toEqual({first:1,last:20,previous:false,next:true});
 expect(historyRange(40,3,43)).toEqual({first:41,last:43,previous:true,next:false});
 expect(historyRange(40,0,20)).toEqual({first:0,last:0,previous:true,next:false});
});
