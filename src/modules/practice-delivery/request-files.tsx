import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {useServerFn} from "@tanstack/react-start";
import {Button} from "@/components/ui/button";
import {FileText} from "lucide-react";
import {toast} from "sonner";
import {getPracticeRequestDocumentDownload,listPracticeRequestDocuments} from "./files.functions";
import {PracticeAttachmentRow} from "./workspace-ui";

export function RequestFiles({requestId,scope}:{requestId:string;scope:string}){
 const list=useServerFn(listPracticeRequestDocuments),download=useServerFn(getPracticeRequestDocumentDownload);
 const [opened,setOpened]=useState(false),[busy,setBusy]=useState<string|null>(null);
 const q=useQuery({queryKey:["practice-request-files",scope,requestId],queryFn:()=>list({data:{requestId}}),enabled:opened,retry:false,gcTime:0,refetchOnMount:"always"});
 async function get(id:string){
  if(busy)return;setBusy(id);
  try{
   const result=await download({data:{requestId,linkId:id}});
   // The URL is issued by our server for this authorised attachment only.
   const link=document.createElement("a");link.href=result.url;link.download=result.fileName;link.rel="noopener noreferrer";link.click();
  }catch{toast.error("Download unavailable. Refresh access or contact the practice.");}finally{setBusy(null);}
 }
 return <div className="mt-3 min-w-0 border-t pt-3">
  <Button variant="outline" size="sm" aria-expanded={opened} onClick={()=>{setOpened(v=>!v);if(!opened)void q.refetch();}}><FileText className="mr-2 h-4 w-4"/>{opened?"Hide attachments":"View attachments"}</Button>
  {opened&&<div className="mt-3 space-y-2" aria-live="polite">
   {q.isFetching||q.isPending?<p className="text-sm text-muted-foreground">Loading attachments…</p>:q.isError?<div className="space-y-2"><p className="text-sm text-destructive">Attachments could not be loaded.</p><Button size="sm" variant="outline" onClick={()=>q.refetch()}>Retry</Button></div>:q.data?.length===0?<p className="text-sm text-muted-foreground">No attachments submitted.</p>:q.data?.map(item=><PracticeAttachmentRow key={item.id} item={item} busy={busy} onDownload={id=>void get(id)}/>)}

  </div>}
 </div>;
}
