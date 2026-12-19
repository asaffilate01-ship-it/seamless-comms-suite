import {useRef,useState,useId} from "react";
import {Button} from "@/components/ui/button";
import {Textarea} from "@/components/ui/textarea";
import {FileUp} from "lucide-react";
import {checkFileSelection,type PracticeMime} from "./request-workflow";
export type DocumentDraft={file:File;mimeType:PracticeMime;attemptId:string};
export function PracticeDocumentComposer({title,disabled,onSubmit}:{title:string;disabled:boolean;onSubmit:(note:string,draft:DocumentDraft|null)=>Promise<boolean>}){
 const id=useId();
 const [note,setNote]=useState(""),[draft,setDraft]=useState<DocumentDraft|null>(null),[error,setError]=useState<string|null>(null),[working,setWorking]=useState(false);
 const lock=useRef(false);
 const busy=disabled||working;
 async function submit(){
  if(lock.current||busy||(!draft&&!note.trim()))return;
  lock.current=true;setWorking(true);setError(null);
  try{if(await onSubmit(note,draft)){setNote("");setDraft(null);}}
  catch{setError("Submission could not be confirmed. Refresh request status before trying again.");}
  finally{lock.current=false;setWorking(false);}
 }
 return <div className="mt-4 min-w-0 space-y-3 rounded-lg border bg-background p-3 sm:p-4">
  <label className="block text-sm font-medium" htmlFor={id+"-note"}>Response note</label>
  <Textarea id={id+"-note"} maxLength={10000} value={note} disabled={busy} onChange={e=>setNote(e.target.value)} placeholder="Explain your response or describe the attached document"/>
  <p className="text-xs text-muted-foreground">Choose one PDF, PNG, JPEG or CSV (up to 5 MB). Selection does not submit the file.</p>
  <label className="inline-flex min-h-10 cursor-pointer flex-wrap items-center gap-2 rounded-md border px-3 text-sm font-medium focus-within:ring-2 focus-within:ring-ring"><FileUp className="h-4 w-4"/>{draft?"Replace document":"Choose document"}<input className="sr-only" type="file" aria-label={"Choose document for "+title} disabled={busy} accept=".pdf,.png,.jpg,.jpeg,.csv" onChange={e=>{
   const file=e.target.files?.[0];e.currentTarget.value="";if(!file)return;
   try{const mimeType=checkFileSelection(file);setDraft({file,mimeType,attemptId:crypto.randomUUID()});setError(null);}
   catch(e){setError(e instanceof Error?e.message:"File could not be selected");}
  }}/></label>
  {draft&&<div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-md border p-3"><div className="min-w-0 flex-1 basis-40"><p className="text-sm font-medium">Ready to submit</p><p className="break-words text-sm">{draft.file.name}</p><p className="text-xs text-muted-foreground">{Math.ceil(draft.file.size/1024)} KB</p></div><Button className="h-auto max-w-full whitespace-normal py-2" size="sm" variant="outline" disabled={busy} onClick={()=>{setDraft(null);setError(null);}}>Remove document</Button></div>}
  {error&&<p role="alert" className="text-sm font-medium text-foreground">{error}</p>}
  <Button className="h-auto min-h-10 max-w-full whitespace-normal py-2" disabled={busy||(!draft&&!note.trim())} onClick={()=>void submit()}>{working?"Submitting…":draft?"Submit document for review":"Submit note for review"}</Button>
  {working&&<p role="status" className="text-xs text-muted-foreground">Submitting your response. Please wait for confirmation.</p>}
 </div>;
}
