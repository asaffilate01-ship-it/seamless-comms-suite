// Private read-only operator check. Use the same DB transaction as the
// hand-off. Never use a returned object as a reusable permission or token.
import {lookup,prepare} from './stage.mjs'
import {modulesForReview} from './projection.mjs'
import assert from 'node:assert/strict'
export async function currentRelease(db,root,{org,tenant,space,exam,release,revision}){
 assert(Number.isSafeInteger(revision)&&revision>0)
 const row=lookup(root,org,exam)
 const {data}=prepare(root,org,exam)
 const {rows}=await db.query(`
   select r.staff->'learner' as learner
   from course_studio.releases e
   join course_studio.revisions r using(space,course,revision)
   join course_studio.spaces s on s.id=e.space
   join public.tenants t on t.id=s.tenant_id
   join public.tenant_products p on p.tenant_id=t.id and p.product_key=s.product_key
   where e.event_id=$1 and e.space=$2 and e.course=$3 and e.revision=$4
     and s.tenant_id=$5 and s.institution=$6 and s.enabled
     and t.status='active' and t.slug<>'demo-beauty-muenchen' and p.status='active'
     and r.staff->'draft'=$7::jsonb
     and course_studio.cleared(e.space,e.course,e.revision)
     and not exists (
       select from jsonb_each_text($8::jsonb) pin
       where not exists (select from course_studio.interop_receipt i
         where i.space=e.space and i.course=e.course and i.revision=e.revision
           and i.profile=pin.key and i.artifact=pin.value))
   for share of s,t,p`,[release,space,row.id,revision,tenant,org,JSON.stringify(data.draft),JSON.stringify(row.hashes)])
 assert(rows.length===1,'No matching current academic and interoperability clearance')
 return {org,tenant,exam,course:row.id,version:row.version,revision,release,
  bankHash:row.bank,courseHash:row.course,content:modulesForReview(rows[0].learner,row)}
}
