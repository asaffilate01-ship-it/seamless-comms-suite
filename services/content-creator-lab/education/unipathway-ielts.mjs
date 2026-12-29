// Trusted LMS worker. Single-centre binding, no public route and no browser grants.
import { createHmac } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { records } from './lms-records.mjs'

const requireValid = ok => { if (!ok) throw Error('Unverified IELTS record') }
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)
const sources = new Map([
  ['practice',['ielts_practice_submissions','student_id','submitted_at','track,unit_week,skill,reviewed_at,reviewed_by']],
  ['recording',['ielts_speaking_recordings','student_id','created_at','track,prompt_key,reviewed_at,reviewed_by']],
  ['lab',['interactive_lab_attempts','user_id','created_at','activity_id,lab_kind,feedback_at,feedback_by']]
])
const listening = [2,7,11,15,19,22]
const speaking = [1,6,10,14,18,24]
function activity(kind,row) {
  if (kind==='lab') {
    const match=/^(repeat|dictation|speaking):en-ielts-class-([1-9]|1[0-9]|2[0-4])$/.exec(row.activity_id)
    requireValid(row.lab_kind==='language' && match && (match[1]==='speaking'?speaking:listening).includes(Number(match[2])))
    return 'shared/lab/'+match[1]+'/'+match[2]
  }
  requireValid(['academic','general'].includes(row.track))
  if (kind==='recording') return row.track+'/speaking/recording'
  requireValid(Number.isInteger(row.unit_week)&&row.unit_week>=1&&row.unit_week<=8&&
    ['listening','speaking','reading','writing','diagnostic','mock'].includes(row.skill))
  return row.track+'/week/'+row.unit_week+'/'+row.skill
}
function time(value) {
  requireValid(typeof value==='string' && /(?:Z|[+-]\d\d:\d\d)$/.test(value) && Number.isFinite(Date.parse(value)))
  return new Date(value).toISOString()
}

// Jobs come from the institution's protected runner. Never trust client-selected registration IDs.
export function validateBinding(binding) {
  const {tenant,source,sourceKey,readToken,origin,key,privacyKey}=binding
  requireValid(uuid(tenant))
  requireValid(/^https:\/\/[a-z0-9.-]+$/.test(source)&&new URL(source).origin===source&&source!==origin)
  requireValid([sourceKey,readToken,privacyKey,key].every(s=>typeof s==='string'&&s.length>=32)&&
    new Set([sourceKey,readToken,privacyKey,key]).size===4)
  records({org:'unipathway',origin,key})
}
export async function deliverIelts(binding,job,send=fetch) {
  validateBinding(binding)
  const {tenant,source,sourceKey,readToken,origin,key,privacyKey}=binding
  const {kind,id,learner,registration}=job
  requireValid([tenant,id,learner,registration].every(uuid) && job.tenant===tenant && sources.has(kind))
  const lrs=records({org:'unipathway',origin,key},send)
  const [table,user,at,fields]=sources.get(kind)
  const query=new URLSearchParams({select:['id','tenant_id',user,at,fields].join(','),id:'eq.'+id,
    tenant_id:'eq.'+tenant,[user]:'eq.'+learner,limit:'2'})
  const response=await send(source+'/rest/v1/'+table+'?'+query,{redirect:'error',cache:'no-store',
    headers:{apikey:sourceKey,Authorization:'Bearer '+readToken},signal:AbortSignal.timeout(15000)})
  requireValid(response.status===200)
  const rows=await response.json()
  requireValid(Array.isArray(rows)&&rows.length===1)
  const row=rows[0]
  requireValid(row.id===id&&row.tenant_id===tenant&&row[user]===learner)
  const stamp=time(row[at]),review=row[kind==='lab'?'feedback_at':'reviewed_at']
  const feedback=review==null?null:time(review)
  const reviewer=row[kind==='lab'?'feedback_by':'reviewed_by']
  requireValid(!feedback||(feedback>=stamp&&uuid(reviewer)&&reviewer!==learner))
  if(job.snapshot) {
    const {track,created,reviewed}=job.snapshot
    requireValid((kind==='lab'||row.track===track)&&created===row[at]&&reviewed===(review??null))
  }
  const sign=(...parts)=>createHmac('sha256',privacyKey).update(JSON.stringify([tenant,...parts])).digest('hex')
  const account={homePage:'https://unipathway.pk',name:sign('learner',learner)}
  const uri='https://unipathway.pk/activities/ielts/'+activity(kind,row)
  const receipts=[]
  // Stable per immutable source event, including when a response was lost after commit.
  for (const [event,timestamp] of [['attempt',stamp],...(feedback?[['feedback',feedback]]:[])]) {
    const h=sign(kind,id,event,timestamp)
    const statementId=[h.slice(0,8),h.slice(8,12),'4'+h.slice(13,16),'a'+h.slice(17,20),h.slice(20,32)].join('-')
    const verb='http://adlnet.gov/expapi/verbs/'+(event==='attempt'?'attempted':'experienced')
    const objectId=uri+(event==='feedback'?'/feedback-available':'')
    // Feedback availability is a system notification, never an assertion that a learner read it.
    const actor=event==='attempt'?{objectType:'Agent',account}:{objectType:'Agent',account:{homePage:account.homePage,name:'ielts-feedback-service'}}
    const body={id:statementId,actor,verb:{id:verb},object:{objectType:'Activity',id:objectId},timestamp,context:{registration}}
    const query={statementId}
    const put=await lrs('statements',{method:'PUT',query,headers:{'content-type':'application/json'},body:JSON.stringify(body)})
    await put.body?.cancel()
    if(put.status===409)throw Error('Statement conflict')
    requireValid(put.status===204)
    const get=await lrs('statements',{query})
    requireValid(get.status===200)
    const receipt=await get.json()
    requireValid(receipt.id===statementId&&receipt.context?.registration===registration&&receipt.actor?.account?.name===actor.account.name&&
      receipt.actor.account.homePage===actor.account.homePage&&receipt.verb?.id===verb&&receipt.object?.id===objectId&&time(receipt.timestamp)===timestamp)
    receipts.push(statementId)
  }
  return receipts
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const env=process.env
    const binding={tenant:env.UP_TENANT,source:env.UP_SOURCE_ORIGIN,sourceKey:env.UP_PUBLIC_KEY,readToken:env.UP_READER_JWT,
      origin:env.UP_LRS_ORIGIN,key:env.UP_LRS_KEY,privacyKey:env.UP_PSEUDONYM_KEY}
    let input=''
    for await (const chunk of process.stdin){input+=chunk;requireValid(input.length<4096)}
    console.log(JSON.stringify({verified:await deliverIelts(binding,JSON.parse(input))}))
  } catch {console.error('UniPathway IELTS delivery not verified');process.exitCode=1}
}
