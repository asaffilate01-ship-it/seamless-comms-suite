// Private staff-side import. No publication, approvals or privileged keys.
import { validate, schools } from '../web/course.js'
import { project } from './connector.mjs'
import { isDeepStrictEqual } from 'node:util'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
const tracks = new Set('AIB-C01 CLF-C02 AIF-C01 SAA-C03 DVA-C03 SOA-C03 DEA-C01 MLA-C02 SAP-C03 DOP-C02 AIP-C01 ANS-C01 SCS-C03'.split(' '))
const check=(ok,reason)=>{if(!ok)throw Error(reason)}
export function prepare(rows,institution){
  check(['skillfinch','unipathway','traindirekt'].includes(institution),'Unknown institution')
  const ids=new Set(), seen=new Set()
  check(rows.length===tracks.size,'Expected a complete private batch')
  return rows.map(({institution:org,track,id,revision,draft:raw})=>{
    check(org===institution && tracks.has(track) && !seen.has(track),'Scope or track mismatch')
    check(typeof id==='string' && /^[a-f0-9]{8}-[a-f0-9]{4}-5[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id) && !ids.has(id) && revision===0,'Invalid identity')
    const draft=validate(raw,true)
    check(draft.school===schools[org] && draft.code===org+'-01' && draft.version===track+'-R3-20261230','Bad edition')
    const learner=project(draft,org)
    check(!/youtube|youtu\.be|glasp\.co|videohighlight|<script/i.test(JSON.stringify(learner)),'Unexpected learner source')
    ids.add(id);seen.add(track)
    return {id,revision,draft}
  })
}
export async function stage(rows,institution,session,send=fetch){
  const batch=prepare(rows,institution)
  check(typeof session==='string' && session.length>32,'Staff session required')
  async function post(action,data){
    const r=await send('https://omniqora.itechlounge.co.uk/api/education/v1',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
      headers:{authorization:'Bearer '+session,'content-type':'application/json'},
      body:JSON.stringify({institution,action,data})
    })
    if(!r.ok)throw Error('Draft '+action+' stopped (HTTP '+r.status+'). Reconcile before retry.')
    return r.json()
  }
  const list=await post('list',{})
  check(Array.isArray(list),'Unexpected workspace')
  const result=[]
  for(const row of batch){
    const {id,draft}=row
    const existing=list.find(x=>x.id===id)
    check(!list.some(x=>x.title===draft.title && x.id!==id),'Existing course title requires reconciliation')
    if(!existing){
      const saved=await post('save',row)
      check(saved.id===id && saved.revision===1,'Unverified receipt')
    }
    const actual=await post('read',{id,revision:1})
    check(actual.revision===1 && isDeepStrictEqual(actual.draft,draft),'Existing revision differs')
    result.push({id,status:existing?'verified prior draft':'verified new draft'})
  }
  return result
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const [org,folder,mode]=process.argv.slice(2)
  check(['unipathway','skillfinch','traindirekt'].includes(org),'Specify institution')
  const rows=await Promise.all([...tracks].map(async t=>JSON.parse(await readFile(folder+'/'+org+'-'+t+'.json','utf8'))))
  if(mode==='--stage-private')console.log(await stage(rows,org,process.env.OQ_STAFF_SESSION))
  else console.log(prepare(rows,org).length,'validated locally')
}
