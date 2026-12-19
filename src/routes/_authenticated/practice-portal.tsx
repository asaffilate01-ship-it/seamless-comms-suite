import {createFileRoute} from "@tanstack/react-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {useServerFn} from "@tanstack/react-start";
import {useRef,useState} from "react";
import {Card,CardContent} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Textarea} from "@/components/ui/textarea";
import {Badge} from "@/components/ui/badge";
import {acceptPracticeProposalPortal,getMyPracticePortal,listMyPracticePortals,respondPracticeRequestPortal} from "@/modules/practice-delivery/functions";
import {uploadPracticeRequestDocument} from "@/modules/practice-delivery/files.functions";
import {RequestFiles} from "@/modules/practice-delivery/request-files";
import {PracticeSectionLinks} from "@/modules/practice-delivery/workspace-ui";
import {canRespond,humanStatus,practiceDate,practiceMoney,proposalOpen} from "@/modules/practice-delivery/presentation";
import {FileUp,RefreshCw,ShieldCheck} from "lucide-react";
import {toast} from "sonner";

export const Route=createFileRoute("/_authenticated/practice-portal")({component:PracticePortal,head:()=>({meta:[{title:"Practice Client Portal — Omniqora"},{name:"robots",content:"noindex"}]})});
const sections=[["requests","Document requests"],["jobs","Work in progress"],["proposals","Proposals"],["signatures","Signatures"]] as const;
function toBase64(file:File){return new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(",")[1]||"");r.onerror=()=>reject(new Error("File could not be read"));r.readAsDataURL(file);});}
function status(status:string){return <Badge variant="outline" className="whitespace-normal text-left">{humanStatus(status)}</Badge>;}

function PracticePortal(){
 const listFn=useServerFn(listMyPracticePortals);
 const portals=useQuery({queryKey:["my-practice-portals"],queryFn:()=>listFn(),retry:false,gcTime:0,refetchOnMount:"always"});
 const [selected,setSelected]=useState("");
 const eligible=portals.isSuccess&&!portals.isFetching?portals.data??[]:[];
 const clientId=eligible.find(p=>p.client_id===selected)?.client_id??eligible[0]?.client_id??"";
 return <main className="min-h-screen bg-surface-2 px-4 py-6 sm:px-8 sm:py-10">
  <div className="mx-auto max-w-5xl space-y-6">
   <header className="flex flex-wrap items-start justify-between gap-4">
    <div className="min-w-0"><h1 className="font-display text-3xl font-semibold tracking-tight">Client portal</h1><p className="mt-2 text-sm text-muted-foreground">Review requests, submit records and track your practice work.</p></div>
    <Button variant="outline" onClick={()=>portals.refetch()} disabled={portals.isFetching}><RefreshCw className="mr-2 h-4 w-4"/>Refresh access</Button>
   </header>
   {portals.isFetching?<Card><CardContent className="p-6 text-sm" role="status">Checking your portal access…</CardContent></Card>:
    portals.isError?<Card><CardContent className="space-y-3 p-6"><h2 className="font-semibold">Unable to verify your access</h2><p className="text-sm text-muted-foreground">No client information has been displayed. Retry the access check.</p><Button onClick={()=>portals.refetch()}>Try again</Button></CardContent></Card>:
    !clientId?<Card><CardContent className="space-y-2 p-6"><h2 className="font-semibold">No active client portal</h2><p className="text-sm text-muted-foreground">Ask your practice to confirm your client access and account membership.</p></CardContent></Card>:
    <><label className="block space-y-2 text-sm font-medium">Client account<select className="block h-11 w-full min-w-0 rounded-md border bg-background px-3" value={clientId} onChange={e=>setSelected(e.target.value)}>{eligible.map(p=><option key={p.client_id} value={p.client_id}>{p.display_name} · {humanStatus(p.portal_role)}</option>)}</select></label>
    <PortalClient key={clientId} clientId={clientId}/></>}
  </div>
 </main>;
}
function PortalClient({clientId}:{clientId:string}){
 const getFn=useServerFn(getMyPracticePortal);
 const respond=useServerFn(respondPracticeRequestPortal),accept=useServerFn(acceptPracticeProposalPortal),upload=useServerFn(uploadPracticeRequestDocument);
 const cache=useQueryClient();
 const q=useQuery({queryKey:["practice-portal",clientId],queryFn:()=>getFn({data:{clientId}}),retry:false,gcTime:0,refetchOnMount:"always"});
 const [notes,setNotes]=useState<Record<string,string>>({}),[pending,setPending]=useState<string|null>(null),[error,setError]=useState<string|null>(null);
 const lock=useRef(false);
 async function run(id:string,fn:()=>Promise<unknown>,msg:string){
  if(lock.current)return;lock.current=true;setPending(id);setError(null);
  try{await fn();toast.success(msg);setNotes(v=>({...v,[id]:""}));await cache.invalidateQueries({queryKey:["practice-request-files",clientId,id]});await q.refetch();}
  catch(e){setError(e instanceof Error?e.message:"Unable to complete this action");}
  finally{lock.current=false;setPending(null);}
 }
 async function onUpload(id:string,file:File|null){
  if(!file)return;
  await run(id,async()=>{
   if(file.size<1||file.size>5*1024*1024)throw new Error("Select a file of 1 byte to 5 MB.");
   const allowed=["application/pdf","image/png","image/jpeg","text/csv"];if(!allowed.includes(file.type))throw new Error("Use PDF, PNG, JPEG or CSV.");
   await upload({data:{requestId:id,fileName:file.name,mimeType:file.type as "application/pdf"|"image/png"|"image/jpeg"|"text/csv",base64:await toBase64(file),response:notes[id]??""}});
  },"Document submitted for review");
 }
 if(q.isFetching&&!q.data)return <p role="status">Loading client workspace…</p>;
 if(q.isError||!q.data)return <Card><CardContent className="space-y-3 p-6"><h2 className="font-semibold">Client workspace unavailable</h2><p className="text-sm text-muted-foreground">Your access may have changed. Refresh before continuing.</p><Button onClick={()=>q.refetch()}>Retry</Button></CardContent></Card>;
 const data=q.data,role=data.access?.portal_role,requests=data.requests??[],jobs=data.jobs??[],proposals=data.proposals??[],signatures=data.signatures??[];
 const actionable=requests.filter((r:any)=>["outstanding","rejected"].includes(r.status));
 return <div className="space-y-6">
  <Card><CardContent className="p-5 sm:p-6">
   <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 className="break-words font-display text-xl font-semibold">{data.client?.display_name}</h2><p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><ShieldCheck className="h-4 w-4"/>{humanStatus(role??"client viewer")}</p></div><Button variant="outline" size="sm" disabled={q.isFetching||!!pending} onClick={()=>q.refetch()}>Refresh workspace</Button></div>
   <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">{[[actionable.length,"Requests to review"],[jobs.length,"Jobs"],[proposals.filter((p:any)=>proposalOpen(p.status,p.valid_until)).length,"Open proposals"],[signatures.length,"Signature records"]].map(([n,label])=><div key={String(label)} className="rounded-lg border p-3"><div className="text-2xl font-semibold tabular-nums">{n}</div><p className="text-xs text-muted-foreground">{label}</p></div>)}</div>
  </CardContent></Card>
  <PracticeSectionLinks label="Client portal sections" sections={sections}/>
  {error&&<div role="alert" className="rounded-lg border border-destructive bg-background p-4 text-sm"><p className="font-semibold text-destructive">Action not confirmed</p><p className="mt-1 break-words">{error}</p><Button className="mt-2" size="sm" variant="outline" onClick={()=>{setError(null);void q.refetch();}}>Refresh status</Button></div>}
  <section id="requests" className="scroll-mt-4 space-y-3"><h2 className="text-xl font-semibold">Document requests</h2>
   {!requests.length?<p className="rounded-lg border bg-background p-5 text-sm text-muted-foreground">No documents or information have been requested.</p>:requests.slice().sort((a:any,b:any)=>Number(["outstanding","rejected"].includes(b.status))-Number(["outstanding","rejected"].includes(a.status))).map((r:any)=><Card key={r.id}><CardContent className="p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><h3 className="break-words font-semibold">{r.title}</h3>{r.description&&<p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{r.description}</p>}<p className="mt-2 text-xs text-muted-foreground">Due: {practiceDate(r.due_at)}</p></div>{status(r.status)}</div>
    {r.response_note&&<div className="mt-3 rounded-md bg-muted p-3 text-sm"><p className="font-medium">Submitted note</p><p className="mt-1 whitespace-pre-wrap break-words">{r.response_note}</p></div>}
    {canRespond(role,r.status)?<div className="mt-4 space-y-3">
     <label className="block text-sm font-medium" htmlFor={"note-"+r.id}>Response note</label><Textarea id={"note-"+r.id} maxLength={10000} placeholder="Add information or a note to accompany your document" value={notes[r.id]??""} disabled={!!pending} onChange={e=>setNotes(v=>({...v,[r.id]:e.target.value}))}/>
     <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!!pending||!(notes[r.id]??"").trim()} onClick={()=>void run(r.id,()=>respond({data:{requestId:r.id,response:notes[r.id]??"",documentId:null}}),"Note submitted for review")}>Submit note</Button>
      <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm font-medium focus-within:ring-2 focus-within:ring-ring"><FileUp className="h-4 w-4"/>{pending===r.id?"Submitting…":"Choose document"}<input className="sr-only" type="file" aria-label={"Upload file for "+r.title} disabled={!!pending} accept=".pdf,.png,.jpg,.jpeg,.csv" onChange={e=>{const file=e.target.files?.[0]??null;e.currentTarget.value="";void onUpload(r.id,file);}}/></label></div>
     <p className="text-xs text-muted-foreground">PDF, PNG, JPEG or CSV; maximum 5 MB. Files are stored privately after commissioning.</p>
    </div>:["outstanding","rejected"].includes(r.status)?<p className="mt-3 text-sm text-muted-foreground">Your access is read only. A client owner or contributor can respond.</p>:null}
    <RequestFiles requestId={r.id} scope={clientId}/>
   </CardContent></Card>)}
  </section>
  <section id="jobs" className="scroll-mt-4 space-y-3"><h2 className="text-xl font-semibold">Work in progress</h2>{!jobs.length?<p className="rounded-lg border bg-background p-5 text-sm text-muted-foreground">No jobs are available.</p>:<div className="grid gap-3 sm:grid-cols-2">{jobs.map((x:any)=><Card key={x.id}><CardContent className="p-4"><div className="flex flex-wrap items-start justify-between gap-2"><b className="break-words">{x.engagement_type}</b>{status(x.status)}</div><p className="mt-2 text-sm text-muted-foreground">{practiceDate(x.period_start)} – {practiceDate(x.period_end)}</p><p className="text-sm text-muted-foreground">External due: {practiceDate(x.external_due_at)}</p></CardContent></Card>)}</div>}</section>
  <section id="proposals" className="scroll-mt-4 space-y-3"><h2 className="text-xl font-semibold">Proposals</h2>{!proposals.length?<p className="rounded-lg border bg-background p-5 text-sm text-muted-foreground">No proposals have been issued.</p>:proposals.map((p:any)=><Card key={p.id}><CardContent className="space-y-3 p-5"><div className="flex flex-wrap justify-between gap-2"><div><h3 className="break-words font-semibold">{p.proposal_ref}</h3><p className="text-lg font-semibold tabular-nums">{practiceMoney(p.total_minor,p.currency)}</p><p className="text-xs text-muted-foreground">Valid until: {practiceDate(p.valid_until)}</p></div>{status(p.status)}</div><p className="whitespace-pre-wrap break-words text-sm">{p.terms}</p>{proposalOpen(p.status,p.valid_until)&&role==="client_owner"&&<div className="flex flex-wrap gap-2"><Button disabled={!!pending} onClick={()=>void run(p.id,()=>accept({data:{proposalId:p.id,accept:true}}),"Proposal accepted")}>Accept proposal</Button><Button disabled={!!pending} variant="outline" onClick={()=>void run(p.id,()=>accept({data:{proposalId:p.id,accept:false}}),"Proposal declined")}>Decline</Button></div>}</CardContent></Card>)}<p className="text-xs text-muted-foreground">Portal acceptance is separate from any formal provider e-signature.</p></section>
  <section id="signatures" className="scroll-mt-4 space-y-3"><h2 className="text-xl font-semibold">Signature status</h2>{!signatures.length?<p className="rounded-lg border bg-background p-5 text-sm text-muted-foreground">No signature requests are available.</p>:signatures.map((s:any)=><div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background p-4 text-sm"><span>{s.signer_name??"Signature request"}{s.signed_at?" · "+practiceDate(s.signed_at):""}</span>{status(s.status)}</div>)}</section>
 </div>;
}
