import {MasterInbox} from "./MasterInbox"
import {StudioLink} from "./StudioLink"
import {useState} from "react"
import {useServerFn} from "@tanstack/react-start"
import {Button} from "@/components/ui/button"
import {prepareVideoBrief} from "./functions"
import {languages,type BriefRow} from "./voxentri"

type Language=typeof languages[number]
export function VideoHandoff({tenantId,briefs}:{tenantId:string;briefs:BriefRow[]}){
 const ready=briefs.filter(b=>b.tenant_id===tenantId&&b.status==="ready")
 const [briefId,setId]=useState(""),[kind,setKind]=useState<"lesson"|"advert">("lesson")
 const [locale,setLocale]=useState<Language>("English (UK)"),[second,setSecond]=useState<Language|"">("")
 const [raw,setRaw]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false)
 const request=useServerFn(prepareVideoBrief)
 const active=ready.some(b=>b.id===briefId)
 function reset(){setRaw("");setError("")}
 async function check(download:boolean){
 if(busy||!active)return
 setBusy(true);setError("")
 try{
 const next=JSON.stringify(await request({data:{tenantId,briefId,locale,second,kind}}),null,2)
 if(download&&raw===next){
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([next],{type:"application/json"}))
 a.download="voxentri-"+kind+".json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }else if(download)setError("The brief changed. Review this version before downloading.")
 setRaw(next)
 }catch{setRaw("");setError("Could not prepare this brief. Check access, status, languages and the 1,500-character combined message limit.")}
 finally{setBusy(false)}
 }
 const field="mt-1 block min-h-11 w-full rounded-md border bg-background p-2 text-foreground"
 return <section aria-label="Voxentri handoff" className="mt-6 min-w-0 space-y-4 rounded-xl border bg-card p-5">
 <h2 className="font-semibold">Prepare a Voxentri video</h2>
 <p className="text-sm text-muted-foreground">Transfer a reviewed brief to New project in Voxentri. Check text for personal or client information. No generation or publication starts here.</p>
 {!ready.length?<p role="status">A ready creative brief is required.</p>:<>
 <fieldset disabled={busy} className="grid min-w-0 gap-4 text-sm md:grid-cols-2">
 <label className="min-w-0">Creative brief<select className={field} value={active?briefId:""} onChange={e=>{reset();setId(e.target.value)}}><option value="">Choose a ready brief</option>{ready.map(b=><option key={b.id} value={b.id}>{b.objective}</option>)}</select></label>
 <label>Production<select className={field} value={kind} onChange={e=>{reset();setKind(e.target.value==="lesson"?"lesson":"advert")}}><option value="lesson">Lesson · landscape</option><option value="advert">Advert · vertical and landscape</option></select></label>
 <label>Primary language<select className={field} value={locale} onChange={e=>{reset();setLocale(e.target.value as Language);setSecond("")}}>{languages.map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Additional language<select className={field} value={second} onChange={e=>{reset();setSecond(e.target.value as Language|"")}}><option value="">None</option>{languages.filter(x=>x!==locale).map(x=><option key={x}>{x}</option>)}</select></label>
 </fieldset>
 <p className="text-sm">{kind==="lesson"?"Offers and calls to action are omitted. Academic review remains required.":"Check brand claims, prices and usage permissions before release."}</p>
 <Button disabled={!active||busy} onClick={()=>check(false)}>{busy?"Checking…":"Review transfer"}</Button>
 {error&&<p role="alert">{error}</p>}
 {raw&&active&&<><pre dir="auto" className="max-h-60 overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 text-xs">{raw}</pre><Button variant="outline" disabled={busy} onClick={()=>check(true)}>Download reviewed JSON</Button>
 <StudioLink key={raw} reviewed={raw} verify={async()=>JSON.stringify(await request({data:{tenantId,briefId,locale,second,kind}}),null,2)}/></>}
 <MasterInbox key={tenantId+":"+raw} reviewed={raw} verify={async()=>JSON.stringify(await request({data:{tenantId,briefId,locale,second,kind}}),null,2)}/></>}
 </>}
 </section>
}