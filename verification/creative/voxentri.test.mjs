import assert from 'node:assert/strict'
import {test} from 'node:test'
import {makeVideoBrief} from '../../src/modules/creative/voxentri.ts'
const row={tenant_id:'tenant-A',id:crypto.randomUUID(),objective:'Saving for a goal',status:'ready',audience:'Students',message:'Use a simple example',offer:'Private price',call_to_action:'Shop',assetUrl:'private',payment:'secret'}
test('lesson omits commercial fields and carries a stable replay key',()=>{
 const a=makeVideoBrief(row,'tenant-A','lesson','English (UK)','Urdu')
 assert.equal(a.source,'omniqora.learn')
 assert.deepEqual(a.languages,['English (UK)','Urdu'])
 assert.equal(a.offer+a.cta,'')
 assert.equal(a.requestId,row.id)
 assert.doesNotMatch(JSON.stringify(a),/tenant-A|Private price|secret|private/)
})
test('commercial includes both frames and only specified text',()=>{
 const b=makeVideoBrief(row,'tenant-A','advert','German','')
 assert.equal(b.formats.length,2)
 assert.equal(b.offer,row.offer)
 assert.equal(b.cta,row.call_to_action)
 assert.ok(!Object.hasOwn(b,'assetUrl'))
})
test('foreign, incomplete, unsupported and oversized drafts rejected',()=>{
 for(const patch of [{tenant_id:'tenant-B'},{status:'draft'},{message:'x'.repeat(1501)},{objective:' '},{message:'a\x00b'}])assert.throws(()=>makeVideoBrief({...row,...patch},'tenant-A','advert','German',''))
 for(const bad of ['German','Unknown'])assert.throws(()=>makeVideoBrief(row,'tenant-A','lesson','German',bad))
})
