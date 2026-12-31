import {archives} from './editions'
import type { SupabaseClient } from '@supabase/supabase-js'

const size=2097152
const reply=(status:number,data:object={})=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
async function digest(bytes:ArrayBuffer){
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
}

// Only pinned archive parts may enter this staff-only store. No download route or signed URL.
export async function receivePart(req:Request,storage:SupabaseClient['storage'],authorize:(r:Request)=>Promise<Response>){
 try{
  const url=new URL(req.url), org=url.searchParams.get('org')||'', raw=url.searchParams.get('part')||''
  if(req.method!=='POST'||req.headers.get('content-type')!=='application/octet-stream'||!Object.hasOwn(archives,org)||!/^([0-9]|[1-9][0-9])$/.test(raw))return reply(400)
  const edition=archives[org],i=Number(raw),expected=edition.chunks[i]
  const bearer=req.headers.get('authorization')
  if(!expected||!bearer||!req.body)return reply(400)
  // Use the same verified user, AAL2 and course-space checks as a revision read.
  const auth=await authorize(new Request(req.url,{method:'POST',headers:{authorization:bearer,'content-type':'application/json'},
    body:JSON.stringify({institution:org,action:'read',data:{id:edition.anchor,revision:1}})}))
  if(!auth.ok)return reply(403)
  const anchor=await auth.json()
  if(anchor.revision!==1||anchor.draft?.code!==org+'-01')return reply(409)
  const bytes=new Uint8Array(Math.min(size,edition.size-size*i))
  const reader=req.body.getReader()
  let offset=0
  for(;;){
   const {done,value}=await reader.read()
   if(done)break
   if(offset+value.length>bytes.length){await reader.cancel();return reply(413)}
   bytes.set(value,offset);offset+=value.length
  }
  if(offset!==bytes.length||await digest(bytes.buffer)!==expected)return reply(422)
  const bucket='oq-private-intake-'+org+'-v1'
  let meta=await storage.getBucket(bucket)
  if(!meta.data&&i===0){
    const created=await storage.createBucket(bucket,{public:false,fileSizeLimit:size,allowedMimeTypes:['application/octet-stream']})
    if(created.error)return reply(503)
    meta=await storage.getBucket(bucket)
  }
  if(meta.error||meta.data?.id!==bucket||meta.data.public!==false)return reply(503)
  const store=storage.from(bucket)
  const key=edition.hash+'/'+i+'-'+expected+'.bin'
  // Storage objects are immutable. Even a duplicate must pass an independent read-back.
  await store.upload(key,bytes,{contentType:'application/octet-stream',upsert:false,cacheControl:'0'})
  const saved=await store.download(key)
  if(saved.error||!saved.data||saved.data.size!==offset||await digest(await saved.data.arrayBuffer())!==expected)return reply(503)
  return reply(200,{org,part:i,hash:expected})
 }catch{return reply(503)}
}
