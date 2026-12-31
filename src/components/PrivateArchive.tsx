import {useEffect,useRef,useState} from 'react'
import {archives} from './editions'

type Session=()=>Promise<{id:string;token:string}>
export async function inspectArchive(file:File){
  if(!Object.values(archives).some(x=>x.size===file.size))throw Error()
  const sum=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
  const hash=Array.from(new Uint8Array(sum),x=>x.toString(16).padStart(2,'0')).join('')
  const org=Object.keys(archives).find(k=>archives[k].hash===hash)
  if(!org)throw Error()
  return org
}
export async function uploadParts(file:File,org:string,session:Session,stop:()=>boolean,progress:(n:number)=>void){
  if(await inspectArchive(file)!==org)throw Error()
  const account=await session()
  for(const [i,hash] of archives[org].chunks.entries()){
    const current=await session()
    if(stop()||current.id!==account.id)throw Error()
    const result=await fetch('/api/education/v1?mode=private-archive&org='+org+'&part='+i,{
      method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(60000),
      headers:{Authorization:'Bearer '+current.token,'Content-Type':'application/octet-stream'},
      body:file.slice(i*2097152,(i+1)*2097152)
    })
    if(!result.ok)throw Error()
    const receipt=await result.json()
    if(receipt.org!==org||receipt.part!==i||receipt.hash!==hash)throw Error()
    progress(i+1)
  }
}
export function PrivateArchive({session}:{session:Session}){
 const [item,select]=useState<{file:File;org:string}>()
 const [busy,setBusy]=useState(false)
 const [message,say]=useState('')
 const stop=useRef(false)
 useEffect(()=>()=>{stop.current=true},[])
 async function send(){
  if(!item||busy)return
  setBusy(true);stop.current=false
  let done=0
  try{
   say('Checking private archive…')
   await uploadParts(item.file,item.org,session,()=>stop.current,n=>{done=n;say(n+' of '+archives[item.org].chunks.length+' parts verified')})
   say('All '+done+' parts verified in private storage. No learner access or release.')
  }catch{say('Stopped after '+done+' verified parts. Check the signed-in author, MFA, first draft and storage. Retry the same ZIP to verify existing parts.')}
  finally{setBusy(false)}
 }
 return <section className="mt-5 border-t pt-4">
  <h3 className="font-semibold">Restricted materials and assessment archive</h3>
  <p className="my-2 text-sm">Save the teaching drafts first. Select the individual institution ZIP from the private intake pack. This stores a sealed staff archive for later processing. It does not attach files to classes.</p>
  <input aria-label="Private institution archive" className="max-w-full" type="file" accept=".zip" disabled={busy} onChange={async e=>{
    const file=e.target.files?.[0];e.target.value=''
    if(!file)return
    setBusy(true);select(undefined);say('Checking local file…')
    try{select({file,org:await inspectArchive(file)});say('Archive verified locally. Check the destination.')}
    catch{say('Choose an unchanged institution ZIP from the private intake pack.')}
    finally{setBusy(false)}
  }}/>
  {item&&<div className="my-2 flex flex-wrap gap-3">
    <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground" type="button" disabled={busy} onClick={()=>void send()}>Store privately · {item.org}</button>
    {busy?<button type="button" onClick={()=>{stop.current=true}}>Stop after this part</button>:<button type="button" onClick={()=>{select(undefined);say('')}}>Clear archive</button>}
  </div>}
  <p className="text-sm" role="status">{message}</p>
 </section>
}
