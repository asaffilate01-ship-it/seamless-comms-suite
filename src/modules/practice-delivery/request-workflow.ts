// Presentation-only request prioritisation. The server/RLS remains authoritative.
export type RequestQueueEntry={id:string;title:string;description?:string|null;status:string;due_at?:string|null;client_id?:string;clientName?:string;clientRef?:string};
export type RequestFilter="action"|"submitted"|"outstanding"|"rejected"|"overdue"|"accepted"|"waived"|"all";
export const requestFilters:readonly (readonly [RequestFilter,string])[]=[
 ["action","Action needed"],["submitted","Submitted for review"],["outstanding","Outstanding"],["rejected","Correction requested"],["overdue","Overdue"],["accepted","Accepted"],["waived","Waived"],["all","All statuses"]
];
export function isOpenRequest(status:string){return status==="outstanding"||status==="rejected";}
function dueTime(value:string|null|undefined){
 if(!value)return Infinity;const t=Date.parse(value);return Number.isFinite(t)?t:Infinity;
}
export function isOverdue(r:RequestQueueEntry,now=Date.now()){
 return isOpenRequest(r.status)&&dueTime(r.due_at)<now;
}
export function requestCounts(rows:readonly RequestQueueEntry[],now=Date.now()){
 return {action:rows.filter(r=>isOpenRequest(r.status)||r.status==="submitted").length,submitted:rows.filter(r=>r.status==="submitted").length,overdue:rows.filter(r=>isOverdue(r,now)).length};
}
export function filterRequests<T extends RequestQueueEntry>(rows:readonly T[],filter:RequestFilter,search:string,now=Date.now()):T[]{
 const terms=search.trim().toLocaleLowerCase("en-GB").split(/\s+/).filter(Boolean);
 const rank=(r:T)=>r.status==="submitted"?0:isOverdue(r,now)?1:r.status==="rejected"?2:r.status==="outstanding"?3:4;
 return rows.filter(r=>(filter==="all"|| (filter==="action"?(isOpenRequest(r.status)||r.status==="submitted"):filter==="overdue"?isOverdue(r,now):r.status===filter))&&
 terms.every(term=>[r.title,r.description,r.clientName,r.clientRef].filter(Boolean).join(" ").toLocaleLowerCase("en-GB").includes(term)))
 .sort((a,b)=>rank(a)-rank(b)||dueTime(a.due_at)-dueTime(b.due_at)||a.title.localeCompare(b.title,"en-GB")||a.id.localeCompare(b.id));
}
// Due date is explicitly end-of-day UTC; reject rollover dates.
export function requestDeadline(date:string):string|null{
 if(!date)return null;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error("Choose a valid due date");
 const d=new Date(date+"T23:59:59.999Z");
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==date)throw new Error("Choose a valid due date");
 return d.toISOString();
}
export type PracticeMime="application/pdf"|"image/png"|"image/jpeg"|"text/csv";
export function checkFileSelection(file:{name:string;type:string;size:number}):PracticeMime{
 if(file.size<1||file.size>5*1024*1024)throw new Error("Select a file of 1 byte to 5 MB.");
 if(!file.name.trim()||file.name.length>240)throw new Error("Choose a file with a name of 1–240 characters.");
 const types:readonly string[]=["application/pdf","image/png","image/jpeg","text/csv"];
 if(types.includes(file.type))return file.type as PracticeMime;
 // Some operating systems report CSV with an empty or Excel MIME type. Only
 // allow that fallback for .csv; the server still validates UTF-8 bytes.
 if(/\.csv$/i.test(file.name)&&["","application/vnd.ms-excel"].includes(file.type))return "text/csv";
 throw new Error("Use PDF, PNG, JPEG or CSV.");
}
