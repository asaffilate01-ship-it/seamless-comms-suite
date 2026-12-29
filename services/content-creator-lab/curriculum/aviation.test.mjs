import test from 'node:test'
import assert from 'node:assert/strict'
import {airPlans,airReview} from './aviation.mjs'
import {specialCourse} from './programmes.mjs'
import {institutions,project} from '../education/connector.mjs'
import {provision} from '../education/academic-plan.mjs'
import {digest} from './academic-review.mjs'
import {bankFor,rehearsal} from '../portability/practice.mjs'
import {deck} from '../web/academic.js'
for(const org of institutions)test(org+' aviation teaching, moderation inventory and isolated exams',()=>{
 const practice=rehearsal()
 let minutes=0
 for(const [id] of airPlans){
  const course=specialCourse(org,id),bank=bankFor(org,id),tasks=airReview(org,id)
  assert.equal(course.classes.length,5)
  assert.equal(deck(course).length,40)
  assert.equal(bank.length,5)
  minutes+=course.minutes*course.classes.length
  const learner=JSON.stringify(project(course,org))
  const attempt=practice(org,id,{action:'start',plan:id,extra:0}).attempt
  assert.equal(attempt.items.length,5)
  for(const q of bank){
   assert(!learner.includes(q.prompt))
   assert(!JSON.stringify(attempt).includes(q.why))
   assert(course.outcomes.includes(q.outcome))
   assert(q.options[q.key])
  }
  const guide=course.source,pack=JSON.stringify({course,bank})
  const baseline={ids:Object.keys(tasks),kinds:Object.fromEntries(Object.entries(tasks).map(([k,t])=>[k,t.kind])),staff:digest(JSON.stringify(course)),tasks:digest(JSON.stringify(tasks)),bundle:digest(pack),source:digest(guide)}
  const args={org,course,tasks,baseline,guide,pack}
  assert.equal(Object.keys(provision(args).tasks).length,22)
  assert.throws(()=>provision({...args,pack:pack+'edit'}))
 }
 assert.equal(minutes,1800)
})
