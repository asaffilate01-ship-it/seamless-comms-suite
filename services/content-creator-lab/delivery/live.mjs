// An optional cohort is assigned by the operator. No client supplies the room,
// content, tutor, participant identity or any assessment answer.
import {createHash} from 'node:crypto'
import {requireValue as check} from '../portability/records.mjs'
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
export function liveRooms(db,config,clock=Date.now){
 db.exec(`create table if not exists live_board(
  room text primary key, revision integer not null, slot text, position integer, until integer);
 create table if not exists live_signal(
  room text, seat text, value text, primary key(room,seat));`)
 const groups=new Map()
 for(const [id,r] of Object.entries(config.runs)){
  if(r.cohort===undefined)continue
  check(typeof r.cohort==='string'&&/^[a-z0-9_-]{1,80}$/.test(r.cohort)&&r.exchange?.course)
  const roster=groups.get(r.cohort)??new Set()
  const binding=hash([r.staff.tutor,r.plan,r.exchange.course,r.exchange.revision,r.market])
  if(!roster.size)roster.binding=binding
  check(roster.binding===binding&&!roster.has(r.staff.learner)&&roster.size<65)
  roster.add(r.staff.learner);groups.set(r.cohort,roster)
 }
 return function live(id,actor,course,phase,command){
  const r=config.runs[id], tutor=actor.role==='tutor',now=clock()
  check((tutor||actor.role==='learner')&&r.staff[actor.role]===actor.id&&actor.org===config.org&&actor.tenant===config.tenant&&actor.mfa)
  check(phase==='studying'||(!tutor&&r.cohort&&phase==='planned'))
  const room=hash([actor.org,actor.tenant,r.cohort?['group',r.cohort]:['run',id],r.staff.tutor,r.exchange.course,r.exchange.revision,course])
  const seat=hash([id,r.registration])
  db.exec('begin immediate')
  try{
   const slotFor=run=>db.prepare("select run,lesson,start,finish,teacher,room,mode from edu_session where org=? and tenant=? and run=? and teacher=? and start<=? and finish>? and mode in ('live','classroom')").get(actor.org,actor.tenant,run,r.staff.tutor,now,now)
   const own=tutor&&slotFor(id)
   const row=db.prepare('select * from live_board where room=?').get(room)??{revision:0,position:0}
   let slot=row.slot&&JSON.parse(row.slot)
   const valid=slot&&row.until>now&&hash(slotFor(slot.run)??null)===hash(slot)
   if(!valid)slot=null
   let position=row.position,revision=row.revision
   if(command!==undefined){
    check(command?.revision===revision)
    if(command.action==='signal'){
     check(!tutor&&slot&&['ready','repeat','help','clear'].includes(command.value))
     db.prepare('insert or replace into live_signal values(?,?,?)').run(room,seat,command.value)
    }else{
     check(tutor&&own)
     if(command.action==='start'){
      check(!slot);slot=own;position=0
     }else{
      check(slot&&slot.run===id)
      if(command.action==='stop')slot=null
      else if(command.action==='heartbeat'){}
      else{
       check(command.action==='move'&&Number.isInteger(command.position)&&command.position>=0&&command.position<course.classes[slot.lesson-1].content.slides.length)
       position=command.position
      }
     }
     if(command.action!=='heartbeat'){
      revision++
      db.prepare('delete from live_signal where room=?').run(room)
     }
     db.prepare('insert or replace into live_board values(?,?,?,?,?)').run(room,revision,slot?JSON.stringify(slot):null,position,now+30000)
    }
   }
   const result={revision,active:!!slot}
   if(slot){
    const l=course.classes[slot.lesson-1].content,s=l.slides[position]
    Object.assign(result,{lesson:slot.lesson,position,total:l.slides.length,title:s.title,body:s.body})
    if(tutor){
     result.owner=slot.run===id
     result.counts=Object.fromEntries(db.prepare("select value,count(*) n from live_signal where room=? and value!='clear' group by value").all(room).map(x=>[x.value,x.n]))
    }else result.signal=db.prepare('select value from live_signal where room=? and seat=?').get(room,seat)?.value
   }else if(tutor)result.available=!!own
   db.exec('commit')
   return result
  }catch(error){db.exec('rollback');throw error}
 }
}
