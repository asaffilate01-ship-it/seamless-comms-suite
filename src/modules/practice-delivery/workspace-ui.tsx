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
