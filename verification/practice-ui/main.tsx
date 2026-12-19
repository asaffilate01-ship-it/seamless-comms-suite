import React,{useState} from "react";
import {createRoot} from "react-dom/client";
import "../../src/styles.css";
import {PracticeSectionLinks,PracticeAttachmentRow} from "../../src/modules/practice-delivery/workspace-ui";
function Fixture(){
 const [selected,setSelected]=useState("");
 const name="Quarterly-financial-records-with-an-intentionally-long-filename-for-responsive-testing.pdf";
 const example={id:"fixture",status:"submitted",createdAt:"2026-12-19T10:00:00Z",fileName:name,sizeBytes:2048,available:true};
 return <main className="min-h-screen bg-surface-2 p-4 sm:p-8"><div className="mx-auto max-w-5xl space-y-6">
 <h1 className="font-display text-3xl font-semibold">Practice component QA</h1>
 <PracticeSectionLinks label="Practice workspace sections" sections={[["records","Document review"],["jobs","Jobs & recurring work"],["proposals","Proposals"],["submissions","Submission review"]]}/>
 <section id="records" className="space-y-3"><h2 className="text-xl font-semibold">Document review</h2><PracticeAttachmentRow item={example} busy={null} onDownload={setSelected}/>
 <PracticeAttachmentRow item={{...example,id:"missing",fileName:"Unavailable document",available:false}} busy={null} onDownload={setSelected}/><p role="status">{selected?"Selected "+selected:"No download selected"}</p></section>
 <section id="jobs"><h2>Jobs</h2></section><section id="proposals"><h2>Proposals</h2></section><section id="submissions"><h2>Submissions</h2></section>
 </div></main>;
}
createRoot(document.getElementById("root")!).render(<Fixture/>);
