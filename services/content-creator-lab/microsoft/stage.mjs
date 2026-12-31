import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {validate,schools} from '../web/course.js'
import {project} from '../education/connector.mjs'
import {createHash} from 'node:crypto'
const digest=x=>createHash('sha256').update(x).digest('hex')
import assert from 'node:assert/strict'

// Fingerprint of the private, offline review edition. No course content in Git.
const pinned='8aba923ba2630e4fffc90eeab216d7e6e8265c2b748319e185cc0b414a8024f7'
export function lookup(root,org,exam){
 assert(['skillfinch','unipathway','traindirekt'].includes(org))
 assert(typeof exam==='string'&&/^(?:[A-Z]{2}|62)-\d{3}$/.test(exam))
 const catalogue=readFileSync(join(root,'Private','catalogue.json'))
 assert([pinned,'bcedbd73f7c8b535bfb6218b4db4a43995b46ba70f3b3200e0aa07db3ab65ef9'].includes(digest(catalogue)),'Unknown edition')
 const rows=JSON.parse(catalogue).filter(r=>r.org===org&&r.exam===exam)
 assert.equal(rows.length,1)
 return rows[0]
}
export function prepare(root,org,exam,revision=0){
 assert(Number.isSafeInteger(revision)&&revision>=0)
 const row=lookup(root,org,exam),staff=join(root,'Private',org,exam),dir=join(root,'LMS',schools[org],exam)
 const draft=validate(JSON.parse(readFileSync(join(staff,'draft.json'))),true)
 assert(row.approved===false&&draft.school===schools[org]&&draft.version===row.version&&draft.code===org+'-01')
 assert(draft.minutes===90&&draft.classes.length===row.classes&&draft.count===9)
 assert.equal(digest(JSON.stringify(draft)),row.course)
 assert.equal(digest(readFileSync(join(staff,'bank.json'))),row.bank)
 assert.equal(digest(JSON.stringify(project(draft,org))),row.projected)
 for(const [name,expected] of Object.entries(row.hashes))
  assert.equal(digest(readFileSync(join(name==='qti'?staff:dir,name+'.zip'))),expected)
 return {institution:org,action:'save',data:{id:row.id,revision,draft}}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [dir,org,code,mode,expected]=process.argv.slice(2)
 assert(process.argv.length<=7&&(!expected||mode==='--save-draft'&&/^[1-9][0-9]*$/.test(expected)))
 const body=prepare(dir,org,code,expected===undefined?0:Number(expected))
 if(mode===undefined)console.log('Checked private draft',org,code,body.data.id)
 else{
  assert.equal(mode,'--save-draft')
  const {OMNIQORA_ORIGIN:origin,OMNIQORA_STAFF_JWT:jwt}=process.env
  assert(origin==='https://omniqora.itechlounge.co.uk'&&jwt?.split('.').length===3)
  const response=await fetch(origin+'/api/education/v1',{method:'POST',headers:{authorization:'Bearer '+jwt,'content-type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(30000)})
  const receipt=await response.json()
  assert(response.ok&&receipt.id===body.data.id&&receipt.revision===body.data.revision+1,'Reconcile the exact stored draft before retrying')
  console.log('Saved for review',org,code,body.data.id)
 }
}
