import {test} from 'node:test'
import assert from 'node:assert/strict'
import {secondPass,provision} from './academic-plan.mjs'
import {embed,deck} from '../web/academic.js'
import {catalog} from '../catalog.js'
import {validate} from '../web/course.js'
import {digest} from '../curriculum/academic-review.mjs'
import {institutions} from './connector.mjs'
test('advisory reviewer has no key, write authority or invented citations',async()=>{
 const task={prompt:'Calculate the net amount',model:'PRIVATE_KEY'}
 const excerpt='Gross revenue is 900. Returns are 200.'
 const send=async(url,opt)=>{
   assert.equal(url,'http://127.0.0.1:11434/api/generate')
   assert(!opt.body.includes('PRIVATE_KEY'))
   return Response.json({response:JSON.stringify({answer:'700',quote:'Gross revenue is 900.',concern:'',approved:true})})
 }
 assert.equal((await secondPass(task,excerpt,'local',send)).decision,'advisory_only')
 await assert.rejects(secondPass(task,'This different source does not match the claim.','local',send))
})
for(const org of institutions)test(org+' binds outcomes and approved presenter',()=>{
 const course=validate(catalog[org],true)
 const tasks=Object.fromEntries([...course.classes.map((_,i)=>'c'+i),'rights','access','delivery','assessment'].map((k,i)=>[k,{lesson:i+1,kind:i<course.classes.length?'outcome':k,reference:'guide page 1',prompt:'test objective '+i,model:'Example response'}]))
 const baseline={source:digest('private source'),bundle:digest('bundle'),staff:digest(JSON.stringify(course)),tasks:digest(JSON.stringify(tasks)),ids:Object.keys(tasks),kinds:Object.fromEntries(Object.entries(tasks).map(([id,t])=>[id,t.kind]))}
 const args={course,org,tasks,baseline,guide:'private source',pack:'bundle'}
 const plan=provision(args)
 assert.equal(plan.projection.classes.length,course.classes.length)
 assert.throws(()=>provision({...args,pack:'other'}))
 tasks.c0.model='Changed answer'
 assert.throws(()=>provision(args))
 const slides=deck(course)
 assert.equal(slides.length,course.count*course.classes.length)
 assert(!embed('__APPROVED_SLIDES__',[{body:'</script>'}]).includes('<'))
})
