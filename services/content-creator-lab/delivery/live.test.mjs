import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {liveRooms} from './live.mjs'
import {airCourse} from '../curriculum/aviation.mjs'
test('shared class with 65 distinct registrations, expiry, cohort isolation and schedule cancellation',t=>{
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 db.exec('create table edu_session(org,tenant,run,lesson,teacher,room,start,finish,mode)')
 const org='aviation',tenant=randomUUID(),tutor=randomUUID(),course=airCourse(org,'airdata'),runs={}
 const exchange={course:randomUUID(),revision:1}
 for(let i=0;i<66;i++)runs[i]={cohort:i===65?'two':'one',registration:randomUUID(),staff:{tutor,learner:randomUUID()},plan:'airdata',exchange}
 const config={org,tenant,runs}
 let now=100
 const live=liveRooms(db,config,()=>now)
 db.prepare('insert into edu_session values(?,?,?,?,?,?,?,?,?)').run(org,tenant,'0',1,tutor,'A',20,60000,'live')
 const teach=command=>live('0',{id:tutor,mfa:true,org,tenant,role:'tutor'},course,'studying',command)
 const join=(i,command)=>live(String(i),{id:runs[i].staff.learner,mfa:true,org,tenant,role:'learner'},course,'planned',command)
 teach({action:'start',revision:0})
 for(let i=0;i<65;i++)assert.equal(join(i,{action:'signal',value:'ready',revision:1}).body,course.classes[0].content.slides[0].body)
 assert.equal(teach().counts.ready,65)
 assert.equal(join(65).active,false)
 assert.equal(join(0).counts,undefined)
 teach({action:'move',revision:1,position:2})
 assert.equal(join(15).signal,undefined)
 assert.throws(()=>join(0,{action:'signal',value:'help',revision:1}))
 now+=30001
 assert.equal(join(0).active,false)
 teach({action:'start',revision:2})
 db.exec('delete from edu_session')
 assert.equal(join(0).active,false)
 runs[65].cohort='one'
 assert.throws(()=>liveRooms(db,config))
})
