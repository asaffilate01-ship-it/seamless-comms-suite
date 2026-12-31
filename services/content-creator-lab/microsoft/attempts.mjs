// Server-only rehearsal adapter. No browser routes, assignment or approval creation.
// The host must recheck authorisation and any withdrawals on each operation.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {randomUUID,createHash} from 'node:crypto'
import {scope,requireValue as check} from '../portability/records.mjs'
import {learningStore} from '../portability/learning-store.mjs'
import {lookup} from './stage.mjs'
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s)
const hash=b=>createHash('sha256').update(b).digest('hex')
export function sittings(db,actor,{roots,authorise,clock=Date.now}){
 const principal=Object.freeze({...actor})
 const [org,tenant]=scope(principal,'learner')
 const person=principal.id,homePage='https://omniqora.itechlounge.co.uk/education/'+org+'/'+tenant
 const transport=learningStore(db,principal)
 db.exec(`CREATE TABLE IF NOT EXISTS microsoft_sittings(
  org TEXT,tenant TEXT,person TEXT,assignment TEXT,registration TEXT UNIQUE,
  binding TEXT NOT NULL,deadline INTEGER NOT NULL,revision INTEGER NOT NULL,
  responses TEXT NOT NULL,status TEXT NOT NULL,PRIMARY KEY(org,tenant,person,assignment))`)
 // Only opaque assignment IDs cross the learner boundary. Resolve edition on the
 // server at start. Subsequently resolve the archived bank from the saved binding.
 return function use(assignment,action='resume',input={}){
  check(uuid(assignment)&&['start','resume','save','submit'].includes(action))
  const who=[org,tenant,person,assignment]
  db.exec('BEGIN IMMEDIATE')
  try{
   const previous=db.prepare('SELECT * FROM microsoft_sittings WHERE org=? AND tenant=? AND person=? AND assignment=?').get(...who)
   const stored=previous?Object.freeze(JSON.parse(previous.binding)):null
   const grant=authorise(principal,assignment,stored)
   check(grant?.org===org&&grant.tenant===tenant&&grant.person===person&&grant.assignment===assignment)
   const {course,exam,version,revision,release,bankHash,courseHash}=grant
   check(uuid(course)&&uuid(release)&&Number.isSafeInteger(revision)&&revision>0)
   check(typeof version==='string'&&/^MS[34]-/.test(version))
   const binding=JSON.stringify({course,exam,version,revision,release,bankHash,courseHash})
   if(previous)check(previous.binding===binding)
   else check(action==='start'&&grant.current===true)
   const root=roots[version[2]]
   const row=lookup(root,org,exam)
   check(row.id===course&&row.version===version&&row.bank===bankHash&&row.course===courseHash)
   const bytes=readFileSync(join(root,'Private',org,exam,'bank.json'))
   check(hash(bytes)===row.bank)
   const bank=JSON.parse(bytes)
   const now=clock()
   check(Number.isSafeInteger(now))
   if(!previous)check(Number.isSafeInteger(grant.minutes)&&grant.minutes>0&&grant.minutes<=420)
   const deadline=previous?.deadline??now+grant.minutes*60000
   const registration=previous?.registration??randomUUID()
   const answers=previous?JSON.parse(previous.responses):bank.map(()=>null)
   let rev=previous?.revision??0,status=previous?.status??'open'
   let verb
   if(!previous){
    db.prepare('INSERT INTO microsoft_sittings VALUES(?,?,?,?,?,?,?,?,?,?)')
     .run(...who,registration,binding,deadline,rev,JSON.stringify(answers),status)
    verb='initialized'
   }else if(status==='open'&&now>=deadline){
    status='expired'
    verb='terminated'
   }else if(action==='save'||action==='submit'){
    check(status==='open'&&input.registration===registration&&input.revision===rev)
    if(action==='save'){
     const {index,value}=input
     check(Number.isInteger(index)&&index>=0&&index<bank.length)
     const q=bank[index]
     if(q.options)check(Number.isInteger(value)&&value>=0&&value<q.options.length)
     else if(Object.hasOwn(q,'numeric'))check(Number.isFinite(value))
     else check(typeof value==='string'&&value.length<=12000)
     answers[index]=value
     verb='answered'
    }else{
     status='submitted'
     verb='terminated' // No pass, grade or credit inferred from submission.
    }
   }
   if(previous&&verb){
    const changed=db.prepare('UPDATE microsoft_sittings SET responses=?,revision=?,status=? WHERE registration=? AND revision=?')
     .run(JSON.stringify(answers),rev+1,status,registration,rev)
    check(changed.changes===1)
    rev++
   }
   if(verb){
    const id=randomUUID()
    const statement={id,actor:{objectType:'Agent',account:{homePage,name:person}},
     object:{objectType:'Activity',id:homePage+'/microsoft/'+course+'/'+version+'/assessment/'+bankHash},
     verb:{id:'http://adlnet.gov/expapi/verbs/'+verb},
     context:{registration,extensions:{[homePage+'/release']:release,[homePage+'/revision']:revision}},
     timestamp:new Date(now).toISOString()}
    const response=transport({org,tenant,path:'/statements?statementId='+id,method:'PUT',
     headers:{'X-Experience-API-Version':'1.0.3'},body:JSON.stringify(statement)})
    check(response.status===204)
   }
   db.exec('COMMIT')
   return {registration,version,deadline,revision:rev,status,
    answers:status==='open'?answers:[],
    items:status==='open'?bank.map(({prompt,options})=>({prompt,options})):[]}
  }catch(error){db.exec('ROLLBACK');throw error}
 }
}
