// Protected periodic reconciliation. Re-read current metadata on every retry.
import { DatabaseSync } from 'node:sqlite'
import { createHmac } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { isAbsolute } from 'node:path'
import { validateBinding, deliverIelts } from './unipathway-ielts.mjs'

const check = ok => { if (!ok) throw Error('Invalid sync scope') }
const uuid = x => typeof x==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x)
const tables = [
  ['practice','ielts_practice_submissions','student_id','submitted_at','reviewed_at'],
  ['recording','ielts_speaking_recordings','student_id','created_at','reviewed_at'],
  ['lab','interactive_lab_attempts','user_id','created_at','feedback_at']
]
export async function sync(binding,enrolments,file,send=fetch,now=Date.now()){
  validateBinding(binding)
  check(Array.isArray(enrolments)&&enrolments.length>0&&enrolments.length<=500)
  const users=new Set(),registrations=new Set()
  for (const e of enrolments){
    check(e.tenant===binding.tenant && uuid(e.learner)&&uuid(e.registration)&&['academic','general'].includes(e.track))
    check(!users.has(e.learner)&&!registrations.has(e.registration))
    check(new Date(e.from).toISOString()===e.from&&Date.parse(e.from)<=now)
    users.add(e.learner);registrations.add(e.registration)
  }
  const sign=(...fields)=>createHmac('sha256',binding.privacyKey).update(JSON.stringify(fields)).digest('hex')
  const db=new DatabaseSync(file)
  const counts={verified:0,unchanged:0,waiting:0,quarantined:0}
  try{
    db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS scope(id INTEGER PRIMARY KEY CHECK(id=1), fingerprint TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS receipts(item TEXT PRIMARY KEY,owner TEXT,version TEXT,state TEXT,tries INTEGER,due INTEGER,ids TEXT);`)
    const fingerprint=sign(binding.tenant,binding.source,binding.origin)
    db.prepare('INSERT OR IGNORE INTO scope VALUES(1,?)').run(fingerprint)
    check(db.prepare('SELECT fingerprint FROM scope').get().fingerprint===fingerprint)
    const get=db.prepare('SELECT * FROM receipts WHERE item=?')
    const save=db.prepare('INSERT OR REPLACE INTO receipts VALUES(?,?,?,?,?,?,?)')
    for(const e of enrolments)for(const [kind,table,user,created,reviewed] of tables){
      let cursor=''
      for(;;){
        const lab=kind==='lab'
        const query=new URLSearchParams({
          select:['id','tenant_id',user,created,reviewed,lab?'lab_kind,activity_id':'track'].join(','),
          tenant_id:'eq.'+e.tenant,[user]:'eq.'+e.learner,[created]:'gte.'+e.from,
          ...(lab?{lab_kind:'eq.language',activity_id:'like.*:en-ielts-class-*'}:{track:'eq.'+e.track}),
          order:'id.asc',limit:'100'
        })
        if(cursor)query.set('id','gt.'+cursor)
        const res=await send(binding.source+'/rest/v1/'+table+'?'+query,{redirect:'error',cache:'no-store',
          headers:{apikey:binding.sourceKey,Authorization:'Bearer '+binding.readToken},signal:AbortSignal.timeout(15000)})
        check(res.status===200)
        const rows=await res.json()
        check(Array.isArray(rows)&&rows.length<=100)
        if(!rows.length)break
        for(const row of rows){
          check(uuid(row.id)&&row.id>cursor&&row.tenant_id===e.tenant&&row[user]===e.learner&&
            Date.parse(row[created])>=Date.parse(e.from)&&(lab?row.lab_kind==='language':row.track===e.track))
          cursor=row.id
          const item=sign(kind,row.id)
          const owner=sign(e.registration,e.learner,e.track)
          const snapshot={track:e.track,created:row[created],reviewed:row[reviewed]??null}
          const version=sign(snapshot)
          const old=get.get(item)
          if(old&&(old.owner!==owner||old.state==='conflict')){counts.quarantined++;continue}
          if(old?.version===version&&old.state==='done'){counts.unchanged++;continue}
          if(old?.version===version&&old.due>now){counts.waiting++;continue}
          const tries=old?.version===version?old.tries+1:1
          save.run(item,owner,version,'pending',tries,now,old?.ids??'[]')
          try {
            const ids=await deliverIelts(binding,{tenant:e.tenant,learner:e.learner,registration:e.registration,kind,id:row.id,snapshot},send)
            save.run(item,owner,version,'done',tries,0,JSON.stringify(ids))
            counts.verified++
          }catch(err){
            const conflict=err.message==='Statement conflict'||tries>=8
            save.run(item,owner,version,conflict?'conflict':'retry',tries,now+Math.min(3600000,30000*2**tries),old?.ids??'[]')
            if(conflict)counts.quarantined++
            else counts.waiting++
          }
        }
      }
    }
    return counts
  }finally{db.close()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    process.umask(0o077)
    const env=process.env
    check(isAbsolute(env.UP_RECEIPTS))
    let input=''
    for await(const chunk of process.stdin){input+=chunk;check(input.length<200000)}
    const result=await sync({tenant:env.UP_TENANT,source:env.UP_SOURCE_ORIGIN,sourceKey:env.UP_PUBLIC_KEY,
      readToken:env.UP_READER_JWT,origin:env.UP_LRS_ORIGIN,key:env.UP_LRS_KEY,privacyKey:env.UP_PSEUDONYM_KEY},
      JSON.parse(input),env.UP_RECEIPTS)
    console.log(JSON.stringify(result))
    if(result.waiting||result.quarantined)process.exitCode=2
  }catch{console.error('IELTS reconciliation incomplete');process.exitCode=1}
}
