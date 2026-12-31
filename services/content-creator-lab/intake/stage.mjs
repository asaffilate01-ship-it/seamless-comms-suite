// Trusted private workstation only. No delivery, approval or overwrite actions.
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import {readFileSync,appendFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {validate,schools} from '../web/course.js'
import {project} from '../education/connector.mjs'
const sha=b=>createHash('sha256').update(b).digest('hex')
export function prepare(folder,org,tenant){
 const db=new DatabaseSync(join(folder,'private.sqlite'),{readOnly:true})
 try{
  const index=readFileSync(join(folder,'index.json'))
  assert(db.prepare('select 1 from scope where org=? and tenant=?').get(org,tenant))
  assert(db.prepare('select 1 from imports where pin=?').get(sha(index)))
  const manifest=JSON.parse(index)
  assert.equal(manifest.institution,org)
  const requests=[],held=[]
  for(const row of manifest.rows){
   const ref=row.assets.find(a=>a.name==='draft.json'&&a.kind==='staff')
   if(!ref){held.push(row.id);continue}
   const b=db.prepare('select body from objects where hash=?').get(ref.sha256).body
   assert.equal(sha(b),ref.sha256)
   const draft=JSON.parse(Buffer.from(b).toString())
   assert.equal(draft.school,schools[org])
   const d=validate(draft,true)
   assert(d.classes.every((c,i)=>c.ids.length===1&&c.ids[0]===i))
   project(d,org)
   requests.push({institution:org,action:'save',data:{id:row.id,revision:0,draft}})
  }
  return {requests,held}
 }finally{db.close()}
}
export async function stage(requests,folder,token){
 assert(token&&token.split('.').length===3)
 const ledger=join(folder,'attempts.ndjson')
 let prior=[]
 try{prior=readFileSync(ledger,'utf8').trim().split('\n').map(JSON.parse)}catch(e){if(e.code!=='ENOENT')throw e}
 const write=r=>appendFileSync(ledger,JSON.stringify(r)+'\n',{mode:0o600,flush:true})
 let saved=0
 for(const request of requests){
  const id=request.data.id, body=JSON.stringify(request),hash=sha(body)
  assert(request.action==='save'&&request.data.revision===0&&Buffer.byteLength(body)<=6000000)
  const previous=prior.filter(r=>r.id===id).at(-1)
  if(previous){assert(previous.saved&&previous.hash===hash,'Reconcile unresolved revision before resuming');continue}
  write({id,hash,saved:false})
  const response=await fetch('https://omniqora.itechlounge.co.uk/api/education/v1',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body,redirect:'error',signal:AbortSignal.timeout(30000)})
  assert(response.ok,'Reconcile private draft before retrying')
  const receipt=await response.json()
  assert.equal(receipt.id,id)
  write({id,hash,saved:true,revision:receipt.revision});saved++
 }
 return saved
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [, ,folder,mode]=process.argv
 const {requests,held}=prepare(folder,process.env.EDU_ORG,process.env.EDU_TENANT)
 console.log({eligible:requests.length,localOnly:held.length})
 if(mode==='--save-private')console.log({saved:await stage(requests,folder,process.env.OMNIQORA_STAFF_JWT)})
}
