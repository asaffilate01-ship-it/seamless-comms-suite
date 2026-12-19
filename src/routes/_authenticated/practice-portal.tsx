import {createFileRoute} from "@tanstack/react-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {useServerFn} from "@tanstack/react-start";
import {useRef,useState} from "react";
import {Card,CardContent} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Badge} from "@/components/ui/badge";
import {acceptPracticeProposalPortal,getMyPracticePortal,getMyPracticeRequestHistory,listMyPracticePortals,respondPracticeRequestPortal} from "@/modules/practice-delivery/functions";
import {uploadPracticeRequestDocument,uploadPracticeRequestBatch} from "@/modules/practice-delivery/files.functions";
import {RequestFiles} from "@/modules/practice-delivery/request-files";
import {PracticeSectionLinks,PracticeConfirmAction,PracticeRequestControls,PracticeRequestDeadline,PracticeHistoryPager} from "@/modules/practice-delivery/workspace-ui";
import {PracticeDocumentComposer,type DocumentDraft} from "@/modules/practice-delivery/document-composer";
import {PRACTICE_PAGE_SIZE,type RequestFilter} from "@/modules/practice-delivery/request-workflow";
import {canRespond,humanStatus,practiceDate,practiceMoney,proposalOpen} from "@/modules/practice-delivery/presentation";
import {RefreshCw,ShieldCheck} from "lucide-react";
import {toast} from "sonner";

export const Route=createFileRoute("/_authenticated/practice-portal")({component:PracticePortal,head:()=>({meta:[{title:"Practice Client Portal — Omniqora"},{name:"robots",content:"noindex"}]})});
const sections=[["requests","Document requests"],["jobs","Work in progress"],["proposals","Proposals"],["signatures","Signatures"]] as const;
function toBase64(file:File){return new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(",")[1]||"");r.onerror=()=>reject(new Error("File could not be read"));r.readAsDataURL(file);});}
function status(status:string){return <Badge variant="outline" className="whitespace-normal text-left">{humanStatus(status)}</Badge>;}

function PracticePortal(){
 const listFn=useServerFn(listMyPracticePortals);
 const portals=useQuery({queryKey:["my-practice-portals"],queryFn:()=>listFn(),retry:false,gcTime:0,refetchOnMount:"always",refetchOnWindowFocus:false});
 const [selected,setSelected]=useState(""),[busy,setBusy]=useState(false);
 const eligible=portals.isSuccess&&!portals.isFetching?portals.data??[]:[];
 const clientId=eligible.find(p=>p.client_id===selected)?.client_id??eligible[0]?.client_id??"";
 return <main className="min-h-screen bg-surface-2 px-4 py-6 sm:px-8 sm:py-10">
  <div className="mx-auto max-w-5xl space-y-6">
   <header className="flex flex-wrap items-start justify-between gap-4">
    <div className="min-w-0"><h1 className="font-display text-3xl font-semibold tracking-tight">Client portal</h1><p className="mt-2 text-sm text-muted-foreground">Review requests, submit records and track your practice work.</p></div>
    <Button variant="outline" onClick={()=>portals.refetch()} disabled={portals.isFetching||busy}><RefreshCw className="mr-2 h-4 w-4"/>Refresh access</Button>
   </header>
   {portals.isFetching?<Card><CardContent className="p-6 text-sm" role="status">Checking your portal access…</CardContent></Card>:
    portals.isError?<Card><CardContent className="space-y-3 p-6"><h2 className="font-semibold">Unable to verify your access</h2><p className="text-sm text-muted-foreground">No client information has been displayed. Retry the access check.</p><Button onClick={()=>portals.refetch()}>Try again</Button></CardContent></Card>:
    !clientId?<Card><CardContent className="space-y-2 p-6"><h2 className="font-semibold">No active client portal</h2><p className="text-sm text-muted-foreground">Ask your practice to confirm your client access and account membership.</p></CardContent></Card>:
    <><label className="block space-y-2 text-sm font-medium">Client account<select className="block h-11 w-full min-w-0 rounded-md border bg-background px-3" value={clientId} disabled={busy} onChange={e=>setSelected(e.target.value)}>{eligible.map(p=><option key={p.client_id} value={p.client_id}>{p.display_name} · {humanStatus(p.portal_role)}</option>)}</select></label>
    <PortalClient key={clientId} clientId={clientId} onPendingChange={setBusy}/></>}
  </div>
 </main>;
}
function PortalClient({clientId,onPendingChange}:{clientId:string;onPendingChange:(v:boolean)=>void}){
 const getFn=useServerFn(getMyPracticePortal);
 const respond=useServerFn(respondPracticeRequestPortal),accept=useServerFn(acceptPracticeProposalPortal),upload=useServerFn(uploadPracticeRequestDocument),uploadBatch=useServerFn(uploadPracticeRequestBatch),historyFn=useServerFn(getMyPracticeRequestHistory);
 const cache=useQueryClient();
 const q=useQuery({queryKey:["practice-portal",clientId],queryFn:()=>getFn({data:{clientId,includeRequests:false}}),retry:false,gcTime:0,refetchOnMount:"always"});
 const [pending,setPending]=useState<string|null>(null),[error,setError]=useState<string|null>(null),[search,setSearch]=useState(""),[filter,setFilter]=useState<RequestFilter>("action"),[offset,setOffset]=useState(0);
 const history=useQuery({queryKey:["practice-portal-history",clientId,filter,search,offset],queryFn:()=>historyFn({data:{clientId,filter,search,offset,limit:PRACTICE_PAGE_SIZE}}),enabled:q.isSuccess,retry:false,gcTime:0,refetchOnMount:"always",refetchOnWindowFocus:false});
 const lock=useRef(false);
 async function run(id:string,fn:()=>Promise<unknown>,msg:string):Promise<boolean>{
  if(lock.current||!q.isSuccess||q.isFetching)return false;lock.current=true;setPending(id);onPendingChange(true);setError(null);
  try{await fn();toast.success(msg);await cache.invalidateQueries({queryKey:["practice-request-files",clientId,id]});await Promise.all([q.refetch(),history.refetch()]);return true;}
  catch(e){setError(e instanceof Error?e.message:"Unable to complete this action");await Promise.all([q.refetch(),history.refetch()]);return false;}
  finally{lock.current=false;setPending(null);onPendingChange(false);}
 }
 async function submit(id:string,note:string,draft:DocumentDraft|null){
  return run(id,async()=>{
   if(draft){const files=await Promise.all(draft.files.map(async item=>({fileName:item.file.name,mimeType:item.mimeType,base64:await toBase64(item.file)})));
    if(files.length===1)await upload({data:{requestId:id,attemptId:draft.attemptId,...files[0],response:note}});
    else await uploadBatch({data:{requestId:id,attemptId:draft.attemptId,files,response:note}});
   }
   else await respond({data:{requestId:id,response:note,documentId:null}});
  },draft?"Document submission confirmed — check current status":"Note submitted for review");
 }
 if(q.isFetching&&!q.data)return <p role="status">Loading client workspace…</p>;
 if(q.isError||!q.data)return <Card><CardContent className="space-y-3 p-6"><h2 className="font-semibold">Client workspace unavailable</h2><p className="text-sm text-muted-foreground">Your access may have changed. Refresh before continuing.</p><Button onClick={()=>q.refetch()}>Retry</Button></CardContent></Card>;
 const data=q.data,role=data.access?.portal_role,jobs=data.jobs??[],proposals=data.proposals??[],signatures=data.signatures??[];
 const page=history.isSuccess?history.data:undefined,counts=page?.counts,matched=page?.rows??[];
 return <div className="space-y-6">
  <Card><CardContent className="p-5 sm:p-6">
   <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 className="break-words font-display text-xl font-semibold">{data.client?.display_name}</h2><p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><ShieldCheck className="h-4 w-4"/>{humanStatus(role??"client viewer")}</p></div><Button variant="outline" size="sm" disabled={q.isFetching||!!pending} onClick={()=>{void q.refetch();void history.refetch();}}>Refresh workspace</Button></div>
   <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">{[[counts?.open??"—","Your open requests"],[jobs.length,"Jobs"],[proposals.filter((p:any)=>proposalOpen(p.status,p.valid_until)).length,"Open proposals"],[counts?.overdue??"—","Overdue requests"]].map(([n,label])=><div key={String(label)} className="rounded-lg border p-3"><div className="text-2xl font-semibold tabular-nums">{n}</div><p className="text-xs text-muted-foreground">{label}</p></div>)}</div>
  </CardContent></Card>
  <PracticeSectionLinks label="Client portal sections" sections={sections}/>
  {error&&<div role="alert" className="rounded-lg border border-destructive bg-background p-4 text-sm"><p className="font-semibold text-destructive">Action not confirmed</p><p className="mt-1 break-words">{error}</p><Button className="mt-2" size="sm" variant="outline" onClick={()=>{setError(null);void q.refetch();void history.refetch();}}>Refresh status</Button></div>}
  <section id="requests" className="scroll-mt-4 space-y-3"><div><h2 className="text-xl font-semibold">Document requests</h2><p className="text-sm text-muted-foreground">{counts?counts.submitted+" requests awaiting practice review.":"Check your request history and current status."}</p></div>
   <PracticeRequestControls history search={search} filter={filter} onSearch={v=>{setSearch(v);setOffset(0);}} onFilter={v=>{setFilter(v);setOffset(0);}} shown={matched.length} total={page?.matched??null} disabled={!!pending}/>
   {history.isFetching&&!page?<p role="status" className="rounded-md border p-4 text-sm">Loading request history…</p>:history.isError?<div role="alert" className="rounded-md border p-4 text-sm"><p>Request history is unavailable. Check access and database commissioning.</p><Button size="sm" variant="outline" className="mt-2" onClick={()=>history.refetch()}>Retry history</Button></div>:!matched.length?<p className="rounded-lg border bg-background p-5 text-sm text-muted-foreground">{page?.total===0?"No documents or information have been requested.":"No requests match this page and filter."}</p>:matched.map(r=><Card key={r.id}><CardContent className="p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><h3 className="break-words font-semibold">{r.title}</h3>{r.description&&<p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{r.description}</p>}<PracticeRequestDeadline request={r}/></div>{status(r.status)}</div>
    {r.response_note&&<div className="mt-3 rounded-md bg-muted p-3 text-sm"><p className="font-medium">Submitted note</p><p className="mt-1 whitespace-pre-wrap break-words">{r.response_note}</p></div>}
    {canRespond(role,r.status)?<PracticeDocumentComposer title={r.title} disabled={!!pending||q.isFetching||history.isFetching} onSubmit={(note,draft)=>submit(r.id,note,draft)}/>:["outstanding","rejected"].includes(r.status)?<p className="mt-3 text-sm text-muted-foreground">Your access is read only. A client owner or contributor can respond.</p>:null}
    <RequestFiles requestId={r.id} scope={clientId}/>
   </CardContent></Card>)}
   {page&&<PracticeHistoryPager offset={offset} returned={matched.length} matched={page.matched} onPage={setOffset} disabled={!!pending||history.isFetching}/>}
  </section>
  <section id="jobs" className="scroll-mt-4 space-y-3"><h2 className="text-xl font-semibold">Work in progress</h2>{!jobs.length?<p className="rounded-lg border bg-background p-5 text-sm text-muted-foreground">No jobs are available.</p>:<div className="grid gap-3 sm:grid-cols-2">{jobs.map((x:any)=><Card key={x.id}><CardContent className="p-4"><div className="flex flex-wrap items-start justify-between gap-2"><b className="break-words">{x.engagement_type}</b>{status(x.status)}</div><p className="mt-2 text-sm text-muted-foreground">{practiceDate(x.period_start)} – {practiceDate(x.period_end)}</p><p className="text-sm text-muted-foreground">External due: {practiceDate(x.external_due_at)}</p></CardContent></Card>)}</div>}</section>
  <section id="proposals" className="scroll-mt-4 space-y-3"><h2 className="text-xl font-semibold">Proposals</h2>{!proposals.length?<p className="rounded-lg border bg-background p-5 text-sm text-muted-foreground">No proposals have been issued.</p>:proposals.map((p:any)=><Card key={p.id}><CardContent className="space-y-3 p-5"><div className="flex flex-wrap justify-between gap-2"><div><h3 className="break-words font-semibold">{p.proposal_ref}</h3><p className="text-lg font-semibold tabular-nums">{practiceMoney(p.total_minor,p.currency)}</p><p className="text-xs text-muted-foreground">Valid until: {practiceDate(p.valid_until)}</p></div>{status(p.status)}</div><p className="whitespace-pre-wrap break-words text-sm">{p.terms}</p>{proposalOpen(p.status,p.valid_until)&&role==="client_owner"&&<div className="flex flex-wrap gap-2"><PracticeConfirmAction label="Accept proposal" title={"Accept "+p.proposal_ref+"?"} description={"Confirm acceptance of "+practiceMoney(p.total_minor,p.currency)+". This records portal acceptance, not an external e-signature."} disabled={!!pending||q.isFetching} primary onConfirm={()=>void run(p.id,()=>accept({data:{proposalId:p.id,accept:true}}),"Proposal accepted")}/><PracticeConfirmAction label="Decline proposal" title={"Decline "+p.proposal_ref+"?"} description="This records your decision with the practice." disabled={!!pending||q.isFetching} onConfirm={()=>void run(p.id,()=>accept({data:{proposalId:p.id,accept:false}}),"Proposal declined")}/></div>}</CardContent></Card>)}<p className="text-xs text-muted-foreground">Portal acceptance is separate from any formal provider e-signature.</p></section>
  <section id="signatures" className="scroll-mt-4 space-y-3"><h2 className="text-xl font-semibold">Signature status</h2>{!signatures.length?<p className="rounded-lg border bg-background p-5 text-sm text-muted-foreground">No signature requests are available.</p>:signatures.map((s:any)=><div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background p-4 text-sm"><span>{s.signer_name??"Signature request"}{s.signed_at?" · "+practiceDate(s.signed_at):""}</span>{status(s.status)}</div>)}</section>
 </div>;
}
