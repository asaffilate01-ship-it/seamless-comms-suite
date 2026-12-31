import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/integrations/supabase/client'

import { batches } from './editions'
import { PrivateArchive } from './PrivateArchive'
const editions:Record<string,string> = {"skillfinch":"ec1b2a413c1460469df895d55306f920106911f8595b1e5dfbe173a7d77a8113","unipathway":"cf2b0a98368fc48d4446fff749700c9ed34956e04b7f037c4d1560aefaea0106","traindirekt":"c5bbfa6e40e412d918f25e14f3cacb6b032db4eda7fd26779f9624813578ff12"}
type Draft = {institution:string;action:'save';data:{id:string;revision:number;draft:Record<string,unknown>}}
export async function inspectBatch(file:File) {
  if(file.size>26000000) throw Error()
  const bytes=await file.arrayBuffer()
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
  const org=batches[hash]||Object.keys(editions).find(k=>editions[k]===hash)
  if(!org)throw Error()
  const rows:Draft[]=JSON.parse(new TextDecoder().decode(bytes))
  if(!rows.length||!rows.every(r=>r.institution===org&&r.action==='save'&&r.data.revision===0&&r.data.draft.code===org+'-01'))throw Error()
  return rows
}
function canonical(x:unknown):string {
  if(Array.isArray(x))return '['+x.map(canonical).join(',')+']'
  if(x&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical((x as Record<string,unknown>)[k])).join(',')+'}'
  return JSON.stringify(x)
}
export async function submitBatch(rows:Draft[],session:()=>Promise<{token:string;id:string}>,stop:()=>boolean,progress:(n:number,matched:number)=>void) {
  const initial=await session()
  async function post(body:unknown){
    const current=await session()
    if(current.id!==initial.id||stop())throw Error()
    return fetch('/api/education/v1',{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000),
      headers:{Authorization:'Bearer '+current.token,'Content-Type':'application/json'},body:JSON.stringify(body)})
  }
  const access=await post({action:'access'})
  if(!access.ok)throw Error()
  const grant=await access.json()
  const institution=rows[0].institution
  if(grant.subject!==initial.id||!grant.institutions.includes(institution))throw Error()
  let count=0,matched=0
  for(const row of rows){
    const {id,revision,draft}=row.data
    if(row.institution!==institution||row.action!=='save'||revision!==0)throw Error()
    const res=await post({institution,action:'save',data:{id,revision:0,draft}})
    if(res.status===409){
      const read=await post({institution,action:'read',data:{id,revision:1}})
      if(!read.ok)throw Error()
      const prior=await read.json()
      if(prior.revision!==1||canonical(prior.draft)!==canonical(draft))throw Error()
      matched++
    }else{
      if(!res.ok)throw Error()
      const receipt=await res.json()
      if(receipt.id!==id||receipt.revision!==1)throw Error()
    }
    progress(++count,matched)
  }
}
async function currentSession(){
  const {data,error}=await supabase.auth.getSession()
  if(error||!data.session)throw Error()
  return {id:data.session.user.id,token:data.session.access_token}
}
export function FirstSave({school,onSaved}:{school?:string;onSaved?:()=>void}={}){
  const [rows,setRows]=useState<Draft[]>([])
  const [busy,setBusy]=useState(false)
  const [message,say]=useState('')
  const [author,setAuthor]=useState<{id:string;email:string}>()
  const stopped=useRef(false)
  useEffect(()=>()=>{stopped.current=true},[])
  async function run(){
    if(busy||!rows.length||!author)return
    setBusy(true);stopped.current=false
    let n=0
    say('Checking verified course access…')
    try{
      await submitBatch(rows,async()=>{
        const session=await currentSession()
        if(session.id!==author.id)throw Error()
        return session
      },()=>stopped.current,(done,matched)=>{
        if(done===1&&!stopped.current)onSaved?.()
        n=done
        say(done+' of '+rows.length+' confirmed · '+(done-matched)+' saved · '+matched+' already identical')
      })
    }catch{
      say('Stopped after '+n+' confirmed. Check MFA, author permission and revision for '+(rows[n]?.data.id||'this batch')+'. Reconcile any pending save before resuming.')
    }finally{setBusy(false)}
  }
  return <details className="my-4 rounded-xl border p-4">
    <summary className="cursor-pointer font-semibold">Education · Private draft import</summary>
    <p className="my-3 text-sm">Verify your authenticator first. Select one private institution JSON batch. Only new teaching drafts are saved. Assessment banks, approvals, enrolments and publication stay separate.</p>
    <input type="file" aria-label="Institution draft batch" className="max-w-full" accept=".json" disabled={busy} onChange={async e=>{
      const f=e.target.files?.[0];e.target.value=''
      if(!f)return
      setRows([]);setAuthor(undefined);setBusy(true);say('Checking edition…')
      try{
        const checked=await inspectBatch(f)
        if(school&&checked[0].institution!==school){
          say('This file belongs to another school. Choose the matching batch.')
          return
        }
        const {data,error}=await supabase.auth.getSession()
        if(error||!data.session?.user.email){
          say('Sign in as a course author and choose the file again.')
          return
        }
        setAuthor({id:data.session.user.id,email:data.session.user.email})
        setRows(checked)
        say('Verified local edition for '+checked[0].institution+'. Confirm the school before saving.')
      }
      catch{say('Unrecognised batch. Use the original institution JSON file.')}
      finally{setBusy(false)}
    }}/>
    {rows.length>0&&<div className="mt-3 flex flex-wrap gap-3">
      <p className="w-full break-words text-sm">Author account · {author?.email} · {rows[0].data.draft.school as string}</p>
      {String(rows[0].data.draft.version).startsWith('PK15-')&&<p className="w-full text-sm">Pakistan Academy R15 · English review blocks only. Keep earlier tutorials separate. Confirm programme, language and syllabus before allocation.</p>}
      <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground" disabled={busy} type="button" onClick={()=>void run()}>Save {rows.length} private drafts · {rows[0].institution}</button>
      {busy?<button type="button" onClick={()=>{stopped.current=true}}>Stop after current request</button>:<button type="button" onClick={()=>{setRows([]);say('')}}>Clear</button>}
    </div>}
    <p role="status" className="mt-2 break-words text-sm">{message}</p>
    {!school&&<PrivateArchive session={currentSession}/>}
  </details>
}
