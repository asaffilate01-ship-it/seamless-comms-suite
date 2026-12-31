import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

// jsonb does not preserve object key order. Rebuild exactly the wire order
// of project() without dropping unknown keys or reordering any array.
function fields(input,names){
 assert(input && typeof input==='object' && !Array.isArray(input))
 assert.deepEqual(Object.keys(input).sort(),[...names].sort())
 return Object.fromEntries(names.map(k=>[k,input[k]]))
}

// Pure format conversion only. The caller must obtain a cleared release.
export function modulesForReview(learner,row){
 const data=fields(learner,['title','version','classes'])
 assert.equal(data.version,row.version)
 assert(Array.isArray(data.classes) && data.classes.length===row.classes)
 data.classes=data.classes.map(item=>{
  const lesson=fields(item,['title','objective','explanation','workedExample',
   'activity','lab','quiz','homework','revision','reading','slides'])
  assert(Array.isArray(lesson.slides))
  lesson.slides=lesson.slides.map(s=>fields(s,['title','body','support']))
  return lesson
 })
 assert.equal(createHash('sha256').update(JSON.stringify(data)).digest('hex'),row.projected)
 return {title:data.title,version:data.version,modules:data.classes}
}
