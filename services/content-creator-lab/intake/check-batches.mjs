import {validate} from '../web/course.js'
import {project} from '../education/connector.mjs'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const ids=new Set()
for(const [school,total] of Object.entries({SkillFinch:134,UniPathway:438,TrainDirekt:122})){
 const org=school.toLowerCase()
 const rows=JSON.parse(readFileSync(join(process.argv[2],org+'.json')))
 assert.equal(rows.length,total)
 let count=0
 for(const row of rows){
  assert.equal(row.institution,org);assert.equal(row.action,'save')
  assert.equal(row.data.revision,0);assert(!ids.has(row.data.id));ids.add(row.data.id)
  const d=validate(row.data.draft,true)
  assert.equal(d.school,school)
  const p=project(d,org)
  for(const [i,l] of p.classes.entries()){
   assert.deepEqual(d.classes[i].ids,[i])
   assert.deepEqual(Object.keys(l).sort(),['activity','explanation','homework','lab','objective','quiz','reading','revision','slides','title','workedExample'])
   for(const s of l.slides)assert.deepEqual(Object.keys(s).sort(),['body','support','title'])
   count++
  }
 }
 console.log(org,total,count)
}
