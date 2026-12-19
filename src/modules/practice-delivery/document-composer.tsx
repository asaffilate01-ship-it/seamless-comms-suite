import {useRef,useState,useId} from "react";
import {Button} from "@/components/ui/button";
import {Textarea} from "@/components/ui/textarea";
import {FileUp} from "lucide-react";
import {checkBatchSelection,type PracticeMime} from "./request-workflow";
export type DocumentDraft={files:{file:File;mimeType:PracticeMime}[];attemptId:string};
export function PracticeDocumentComposer({title,disabled,onSubmit}:{title:string;disabled:boolean;onSubmit:(note:string,draft:DocumentDraft|null)=>Promise<boolean>}){
 const id=useId();
 const [note,setNote]=useState(""),[draft,setDraft]=useState<DocumentDraft|null>(null),[error,setError]=useState<string|null>(null),[working,setWorking]=useState(false);
 const lock=useRef(false),busy=disabled||working;
 function choose(files:File[]){
  try{
   const combined=[...(draft?.files.map(f=>f.file)??[]),...files];
   const mimeTypes=checkBatchSelection(combined);
   setDraft({files:combined.map((file,i)=>({file,mimeType:mimeTypes[i]})),attemptId:crypto.randomUUID()});setError(null);
  }catch(e){setError(e instanceof Error?e.message:"Files could not be selected");}
 }
 function remove(i:number){
  const remaining=draft?.files.filter((_,index)=>index!==i)??[];
  setDraft(remaining.length?{files:remaining,attemptId:crypto.randomUUID()}:null);setError(null);
 }
 async function submit(){
  if(lock.current||busy||(!draft&&!note.trim()))return;
  lock.current=true;setWorking(true);setError(null);
  try{if(await onSubmit(note,draft)){setNote("");setDraft(null);}}
  catch{setError("Submission could not be confirmed. Refresh request status before trying again.");}
  finally{lock.current=false;setWorking(false);}
 }
 return <div className="mt-4 min-w-0 space-y-3 rounded-lg border bg-background p-3 sm:p-4">
  <label className="block text-sm font-medium" htmlFor={id+"-note"}>Response note</label>
  <Textarea id={id+"-note"} maxLength={10000} value={note} disabled={busy} onChange={e=>setNote(e.target.value)} placeholder="Explain your response or describe the documents"/>
  <p className="text-xs text-muted-foreground">Choose up to five PDF, PNG, JPEG or CSV documents (5 MB combined). Selection does not submit files.</p>
  <label className="inline-flex min-h-10 cursor-pointer flex-wrap items-center gap-2 rounded-md border px-3 text-sm font-medium focus-within:ring-2 focus-within:ring-ring"><FileUp className="h-4 w-4"/>{draft?"Add documents":"Choose documents"}<input className="sr-only" type="file" multiple aria-label={"Choose documents for "+title} disabled={busy||(draft?.files.length??0)>=5} accept=".pdf,.png,.jpg,.jpeg,.csv" onChange={e=>{const files=Array.from(e.target.files??[]);e.currentTarget.value="";if(files.length)choose(files);}}/></label>
  {draft&&<div className="min-w-0 space-y-2 rounded-md border p-3"><p className="text-sm font-medium">Ready to submit: {draft.files.length} document{draft.files.length===1?"":"s"}</p><p className="text-xs text-muted-foreground">{Math.ceil(draft.files.reduce((sum,f)=>sum+f.file.size,0)/1024)} KB combined</p>
   {draft.files.map((item,i)=><div key={i} className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t pt-2"><div className="min-w-0 flex-1 basis-40"><p className="break-all text-sm">{item.file.name}</p><p className="text-xs text-muted-foreground">{Math.ceil(item.file.size/1024)} KB</p></div><Button aria-label={"Remove "+item.file.name} className="h-auto max-w-full whitespace-normal py-2" size="sm" variant="outline" disabled={busy} onClick={()=>remove(i)}>Remove document</Button></div>)}
  </div>}
  {error&&<p role="alert" className="text-sm font-medium text-foreground">{error}</p>}
  <Button className="h-auto min-h-10 max-w-full whitespace-normal py-2" disabled={busy||(!draft&&!note.trim())} onClick={()=>void submit()}>{working?"Submitting…":draft?draft.files.length===1?"Submit document for review":"Submit documents for review":"Submit note for review"}</Button>
  {working&&<p role="status" className="text-xs text-muted-foreground">Submitting your response. Please wait for confirmation.</p>}
 </div>;
}
