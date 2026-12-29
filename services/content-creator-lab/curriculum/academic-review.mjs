// Private server component. Actors and expected inventory come from the host, never request JSON.
import {createHash} from 'node:crypto'
export const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const valid = s => typeof s==='string' && /^[a-z0-9][a-z0-9._()-]{0,119}$/.test(s)
const hash = h => typeof h==='string' && /^[0-9a-f]{64}$/.test(h)
function requireThat(x){if(!x)throw Error('Academic review denied')}
function text(s){requireThat(typeof s==='string' && s.trim().length>=8 && s.length<=4000);return s.trim()}
export function inventory(m,expected) {
  requireThat([m.org,m.tenant,m.course,m.edition].every(valid) && hash(m.bundle) && hash(m.source))
  requireThat(m.source===expected.source && Array.isArray(m.rows) && m.rows.length>0)
  const needed=new Set(expected.ids)
  requireThat(needed.size===expected.ids.length && needed.size===m.rows.length)
  for(const r of m.rows){
    requireThat(r.id!=='edition'&&valid(r.id)&&needed.delete(r.id)&&hash(r.keyHash))
    for(const field of ['sourceRef','lesson','prompt']) text(r[field])
    requireThat(['outcome','assessment','delivery','access','rights'].includes(r.kind))
    requireThat(expected.kinds[r.id]===r.kind)
  }
  for(const k of ['outcome','assessment','delivery','access','rights'])requireThat(m.rows.some(r=>r.kind===k))
  return digest(JSON.stringify(m))
}
export function academicReview(db){
  db.exec(`CREATE TABLE IF NOT EXISTS academic_edition(
    scope TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, roster TEXT NOT NULL, manifest TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS academic_event(
    scope TEXT NOT NULL,seq INTEGER NOT NULL,request TEXT NOT NULL,payload TEXT NOT NULL,
    PRIMARY KEY(scope,seq),UNIQUE(scope,request));`)
  function scope(s){let a=[s.org,s.tenant,s.course,s.edition];requireThat(a.every(valid));return JSON.stringify(a)}
  function register(m,expected,roster){
    const fingerprint=inventory(m,expected)
    const ids=['author','reviewer','moderator','approver'].map(k=>roster[k])
    requireThat(ids.every(valid)&&new Set(ids).size===4)
    db.prepare('INSERT INTO academic_edition VALUES(?,?,?,?)').run(scope(m),fingerprint,JSON.stringify(ids),JSON.stringify(m))
    return fingerprint
  }
  function state(s,a){
    const k=scope(s),row=db.prepare('SELECT * FROM academic_edition WHERE scope=?').get(k)
    requireThat(row && a?.mfa===true && a.org===s.org && a.tenant===s.tenant && a.human===true)
    const role=JSON.parse(row.roster).indexOf(a.id)
    requireThat(role>=0 && a.role===['author','reviewer','moderator','approver'][role])
    const m=JSON.parse(row.manifest), events=db.prepare('SELECT payload FROM academic_event WHERE scope=? ORDER BY seq').all(k).map(r=>JSON.parse(r.payload))
    const last=new Map(events.map(e=>[e.id,e]))
    const complete=m.rows.every(r=>last.get(r.id)?.action==='accept')
    return {m,k,events,last,role,complete,fingerprint:row.fingerprint}
  }
  function status(s,a){
    const {m,events,last,complete,fingerprint}=state(s,a)
    const result=m.rows.map(({id,kind})=>({id,kind,status:last.get(id)?.action??'pending'}))
    return {fingerprint,revision:events.length,complete,result,approved:complete&&events.at(-1)?.action==='approve'}
  }
  function record(s,a,cmd){
    db.exec('BEGIN IMMEDIATE')
    try{
      const {m,k,role,events,last,complete,fingerprint}=state(s,a)
      const {request,revision,id,action}=cmd
      requireThat(valid(request)&&valid(id)&&cmd.fingerprint===fingerprint)
      const event={request,revision,id,action,actor:a.id,keyProof:action==='compare'?digest(text(cmd.key)):null,evidence:text(cmd.evidence),reference:text(cmd.reference)}
      const raw=JSON.stringify(event)
      const old=db.prepare('SELECT payload FROM academic_event WHERE scope=? AND request=?').get(k,request)
      if(old) requireThat(JSON.stringify(JSON.parse(old.payload),Object.keys(event))===raw)
      else{
        requireThat(revision===events.length && !['approve','reject','revoke'].includes(events.at(-1)?.action) || (action==='revoke'&&events.at(-1)?.action==='approve'&&revision===events.length))
        if(['approve','revoke'].includes(action)){
          requireThat(role===3&&complete&&id==='edition'&&(action!=='revoke'||events.at(-1)?.action==='approve'))
        }else{
          const r=m.rows.find(r=>r.id===id)
          requireThat(r&&id!=='edition')
          const prior=last.get(id)?.action
          if(action==='blind')requireThat(role===1&&!prior)
          else if(action==='compare')requireThat(role===1&&prior==='blind'&&digest(text(cmd.key))===r.keyHash)
          else if(action==='accept')requireThat(role===2&&prior==='compare')
          else requireThat(action==='reject'&&(role===1||role===2))
        }
        db.prepare('INSERT INTO academic_event VALUES(?,?,?,?)').run(k,revision+1,request,JSON.stringify({...event,at:new Date().toISOString()}))
      }
      db.exec('COMMIT')
      return revision+1
    }catch(e){db.exec('ROLLBACK');throw e}
  }
  function history(s,a){const {role,events}=state(s,a);requireThat(role>=2);return events}
  function requireApproved(s,a,bytes,expectedFingerprint){
    const {role,m}=state(s,a),v=status(s,a)
    requireThat(role===3&&v.approved&&v.fingerprint===expectedFingerprint&&digest(bytes)===m.bundle)
    return v.revision // check inside the host's release transaction before staging these exact bytes
  }
  return {register,status,record,history,requireApproved}
}
