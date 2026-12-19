import {Input} from "@/components/ui/input";
import {AlertDialog,AlertDialogTrigger,AlertDialogContent,AlertDialogHeader,AlertDialogTitle,AlertDialogDescription,AlertDialogFooter,AlertDialogCancel,AlertDialogAction} from "@/components/ui/alert-dialog";
import {requestFilters,isOverdue,historyRange,PRACTICE_PAGE_SIZE,type RequestFilter,type RequestQueueEntry} from "./request-workflow";
import {Button} from "@/components/ui/button";
import {Download} from "lucide-react";
import {humanStatus,practiceDate} from "./presentation";

export function PracticeSectionLinks({label,sections}:{label:string;sections:readonly (readonly [string,string])[]}){
 return <nav aria-label={label} className="flex flex-wrap gap-2">{sections.map(([id,title])=><a key={id} className="max-w-full rounded-md border bg-background px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" href={"#"+id}>{title}</a>)}</nav>;
}
export type AttachmentItem={id:string;status:string;createdAt:string;fileName:string;sizeBytes:number|null;available:boolean};
export function PracticeAttachmentRow({item,busy,onDownload}:{item:AttachmentItem;busy:string|null;onDownload:(id:string)=>void}){
 return <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border bg-background p-3">
  <div className="min-w-0 flex-1 basis-40"><p className="break-words text-sm font-medium">{item.fileName}</p><p className="text-xs text-muted-foreground">{humanStatus(item.status)} · {practiceDate(item.createdAt)}{item.sizeBytes!==null?" · "+Math.ceil(item.sizeBytes/1024)+" KB":""}</p></div>
  <Button size="sm" variant="outline" disabled={!item.available||!!busy} onClick={()=>onDownload(item.id)} aria-label={"Download "+item.fileName}><Download className="mr-2 h-4 w-4"/>{busy===item.id?"Preparing…":"Download"}</Button>
 </div>;
}

export function PracticeConfirmAction({label,title,description,disabled,onConfirm,primary=false}:{label:string;title:string;description:string;disabled?:boolean;onConfirm:()=>void;primary?:boolean}){
 return <AlertDialog><AlertDialogTrigger asChild><Button className="h-auto min-h-9 max-w-full whitespace-normal py-2" size="sm" variant={primary?"default":"outline"} disabled={disabled}>{label}</Button></AlertDialogTrigger>
  <AlertDialogContent className="max-h-[90vh] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-lg">
   <AlertDialogHeader><AlertDialogTitle className="break-words">{title}</AlertDialogTitle><AlertDialogDescription className="break-words">{description}</AlertDialogDescription></AlertDialogHeader>
   <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction className="h-auto whitespace-normal py-2" disabled={disabled} onClick={onConfirm}>Confirm {label.toLowerCase()}</AlertDialogAction></AlertDialogFooter>
  </AlertDialogContent>
 </AlertDialog>;
}
export function PracticeRequestControls({search,filter,onSearch,onFilter,shown,total,history=false,disabled=false}:{search:string;filter:RequestFilter;onSearch:(value:string)=>void;onFilter:(value:RequestFilter)=>void;shown:number;total:number|null;history?:boolean;disabled?:boolean}){
 return <div className="grid min-w-0 gap-3 sm:grid-cols-2">
  <label className="grid min-w-0 gap-1 text-sm font-medium">Search requests<Input value={search} maxLength={200} onChange={e=>onSearch(e.target.value)} placeholder="Search by title, instructions or client" disabled={disabled}/></label>
  <label className="grid min-w-0 gap-1 text-sm font-medium">Request status<select className="h-10 w-full min-w-0 rounded-md border bg-background px-2" value={filter} onChange={e=>onFilter(e.target.value as RequestFilter)} disabled={disabled}>{requestFilters.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
  <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2"><p className="text-sm text-muted-foreground" aria-live="polite">{history?(total===null?"Checking request count…":total+" matching requests"):"Showing "+shown+" of "+total+" loaded requests"}</p>{(search||filter!=="action")&&<Button size="sm" variant="outline" disabled={disabled} onClick={()=>{onSearch("");onFilter("action");}}>Reset filters</Button>}</div>
 </div>;
}
export function PracticeRequestDeadline({request}:{request:RequestQueueEntry}){
 return <p className="mt-1 text-xs text-muted-foreground">Due: {practiceDate(request.due_at)}{isOverdue(request)&&<span className="ml-2 rounded border border-current px-1.5 py-0.5 font-medium text-foreground">Overdue</span>}</p>;
}

export function PracticeHistoryPager({offset,returned,matched,onPage,disabled=false}:{offset:number;returned:number;matched:number;onPage:(v:number)=>void;disabled?:boolean}){
 const range=historyRange(offset,returned,matched);
 return <nav aria-label="Request history pages" className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-md border p-3">
  <p className="text-sm text-muted-foreground" aria-live="polite">{range.first?range.first+"–"+range.last+" of "+matched+" matching requests":matched+" matching requests; no rows on this page"}</p>
  <div className="flex flex-wrap gap-2">
   <Button className="h-auto whitespace-normal py-2" size="sm" variant="outline" disabled={disabled||!range.previous} onClick={()=>onPage(Math.max(0,offset-PRACTICE_PAGE_SIZE))}>Previous page</Button>
   <Button className="h-auto whitespace-normal py-2" size="sm" variant="outline" disabled={disabled||!range.next} onClick={()=>onPage(offset+PRACTICE_PAGE_SIZE)}>Next page</Button>
  </div>
 </nav>;
}
