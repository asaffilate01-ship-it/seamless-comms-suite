// Only private draft saves are supported. This tool never approves, delivers or publishes.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {validate,schools} from '../web/course.js'
import {project} from '../education/connector.mjs'
import {buildSet,digest} from '../portability/standards.mjs'
import assert from 'node:assert/strict'
// Reproduce sealed R2/R3 review bytes only. New exports use the current player.
import {launch as sealedPlayer} from './review-launch-r3.mjs'
export async function prepare(dir,institution,version,expected){
 assert(['skillfinch','unipathway','traindirekt'].includes(institution))
 assert(/^AAT-R[23]-\d{1,2}-U\d{1,2}$/.test(version))
 const catalogue=readFileSync(join(dir,'catalogue.json'))
 assert.equal(digest(catalogue),expected,'Check the separate catalogue fingerprint')
 // Bind R3 to the private review catalogue with practice papers separated.
 if(version.startsWith('AAT-R3-'))assert.equal(expected,'bd36237e6b770b350114539e1d5801bf39fdb0cdef7af3d82001a493b86f5c02','Unrecognised AAT R3 catalogue')
 const matches=JSON.parse(catalogue).filter(r=>r.org===institution&&r.version===version)
 assert.equal(matches.length,1)
 const row=matches[0],root=join(dir,institution,version)
 const read=name=>JSON.parse(readFileSync(join(root,name+'.json')))
 const draft=validate(read('draft'),true),bank=read('bank')
 assert.equal(draft.school,schools[institution])
 assert.equal(draft.version,version)
 assert.equal(draft.minutes,90)
 assert.equal(draft.count,6)
 assert(draft.classes.every((c,i)=>c.ids.length===1&&c.ids[0]===i))
 const projected=project(draft,institution)
 assert.equal(digest(JSON.stringify(projected)),row.projected)
 const {report,bytes}=await buildSet(draft,bank,sealedPlayer)
 assert.equal(report.course,row.course);assert.equal(report.bank,row.bank)
 assert.deepEqual(report.hashes,row.hashes)
 assert(bytes.equals(readFileSync(join(root,'review.zip'))))
 return {institution,action:'save',data:{id:row.id,revision:0,draft}}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [dir,org,version,fingerprint,flag]=process.argv.slice(2)
 const body=await prepare(dir,org,version,fingerprint)
 if(flag===undefined)console.log('Validated private candidate',org,version,body.data.id)
 else{
  assert.equal(flag,'--save-draft')
  const {OMNIQORA_ORIGIN:origin,OMNIQORA_STAFF_JWT:token}=process.env
  assert(/^https:\/\/[a-z0-9.-]+$/.test(origin)&&new URL(origin).origin===origin)
  assert(token&&token.split('.').length===3)
  const response=await fetch(origin+'/api/education/v1',{method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(30000)})
  assert(response.ok,'Private save not confirmed. Inspect the revision before retrying.')
  const receipt=await response.json()
  assert.equal(receipt.id,body.data.id,'Verify the private draft before retrying.')
  console.log('Private draft saved',receipt.id)
 }
}
