import React,{useState} from "react";
import {createRoot} from "react-dom/client";
import "../../src/styles.css";
import {PracticeSectionLinks,PracticeAttachmentRow,PracticeRequestControls,PracticeRequestDeadline,PracticeConfirmAction,PracticeHistoryPager} from "../../src/modules/practice-delivery/workspace-ui";
import {PracticeDocumentComposer} from "../../src/modules/practice-delivery/document-composer";
import {filterRequests,type RequestFilter} from "../../src/modules/practice-delivery/request-workflow";
const rows=[{id:"north",title:"December bank records",status:"outstanding",clientName:"Northern Practice Client",due_at:"2026-12-18"},{id:"south",title:"Annual return",status:"submitted",clientName:"Southern Practice Client",due_at:null}];
function Fixture(){
 const [selected,setSelected]=useState(""),[search,setSearch]=useState(""),[filter,setFilter]=useState<RequestFilter>("action"),[submissions,setSubmissions]=useState<string[]>([]),[confirmed,setConfirmed]=useState(0),[offset,setOffset]=useState(0);
 const name="Quarterly-financial-records-with-an-intentionally-long-filename-for-responsive-testing.pdf";
 const example={id:"fixture",status:"submitted",createdAt:"2026-12-19T10:00:00Z",fileName:name,sizeBytes:2048,available:true};
 const matches=filterRequests(rows,filter,search,Date.parse("2026-12-19"));
 return <main className="min-h-screen bg-surface-2 p-4 sm:p-8"><div className="mx-auto max-w-5xl space-y-6">
 <h1 className="font-display text-3xl font-semibold">Practice component QA</h1>
 <PracticeSectionLinks label="Practice workspace sections" sections={[["records","Document review"],["jobs","Jobs & recurring work"],["proposals","Proposals"],["submissions","Submission review"]]}/>
 <section id="records" className="space-y-3"><h2 className="text-xl font-semibold">Document review</h2><PracticeAttachmentRow item={example} busy={null} onDownload={setSelected}/>
 <PracticeAttachmentRow item={{...example,id:"missing",fileName:"Unavailable document",available:false}} busy={null} onDownload={setSelected}/><p data-testid="download-result">{selected?"Selected "+selected:"No download selected"}</p>
 <PracticeRequestControls search={search} filter={filter} onSearch={setSearch} onFilter={setFilter} shown={matches.length} total={rows.length}/>
 {matches.map(r=><div key={r.id} className="rounded-md border bg-background p-3"><p className="break-words font-medium">{r.clientName} — {r.title}</p><PracticeRequestDeadline request={r}/></div>)}
 <PracticeHistoryPager offset={offset} returned={Math.min(20,43-offset)} matched={43} onPage={setOffset}/>
 <PracticeConfirmAction label="Accept records" title="Accept this request?" description="The internal decision is recorded; no external notification is sent." primary onConfirm={()=>setConfirmed(v=>v+1)}/>
 <p data-testid="review-result">Confirmed {confirmed}</p>
 <PracticeDocumentComposer title="December bank records" disabled={false} onSubmit={async(_note,draft)=>{
  const value=draft?.attemptId??"note";setSubmissions(v=>[...v,value]);return submissions.length>0;
 }}/>
 <p data-testid="submit-result" className="break-all">{JSON.stringify(submissions)}</p>
 </section>
 <section id="jobs"><h2>Jobs</h2></section><section id="proposals"><h2>Proposals</h2></section><section id="submissions"><h2>Submissions</h2></section>
 </div></main>;
}
createRoot(document.getElementById("root")!).render(<Fixture/>);
