// Private operator API. Pass an independently retained set of test evidence.
// No browser route accepts receipts. No approval, grade or release is created.
import JSZip from 'jszip'
import {buildSet,digest,formats} from './standards.mjs'
import {validate} from '../web/course.js'
const must=x=>{if(!x)throw Error('Missing or inconsistent interoperability evidence')}
export const requirements={
 scorm12:['import','initialize','resume','commit','finish'],
 scorm2004:['import','initialize','resume','commit','terminate'],
 xapi:['launch','statement','state','resume'],
 cmi5:['import','launchData','initialized','completed','terminated'],
 qti:['import','keyComparison','scoring'],
 lrs:['write','replay','read','isolation','outageRecovery']
}
export async function register(db,{course,revision,space,moderator,draft,bank,pack,proof,expires}){
 const {report}=await buildSet(draft,bank)
 const zip=await JSZip.loadAsync(pack,{checkCRC32:true})
 must(Date.parse(expires)>Date.now()&&Object.keys(zip.files).filter(k=>!zip.files[k].dir).length===6)
 const saved=JSON.parse(await zip.file('report.json').async('string'))
 must(JSON.stringify(saved)===JSON.stringify(report))
 const items=[]
 for(const profile of [...formats,'lrs']){
  const record=proof[profile]
  const hash=profile==='lrs'?digest(JSON.stringify(report)):report.hashes[profile]
  if(profile!=='lrs')must(digest(await zip.file(report.files[profile]).async('nodebuffer'))===hash)
  must(record?.artifact===hash&&record.revision===revision&&record.course===course&&record.space===space&&
   record.moderator===moderator&&record.profile===profile&&typeof record.target==='string'&&record.target.trim()&&
   typeof record.reference==='string'&&record.reference.trim().length>=8&&requirements[profile].every(t=>record.tests?.[t]===true))
  items.push({profile,artifact:hash,evidence:digest(JSON.stringify(record))})
 }
 const {rows}=await db.query(`with p as (
 select p.* from course_studio.academic_plan p join course_studio.revisions r using(space,course,revision)
 where p.space=$1 and p.course=$2 and p.revision=$3 and p.moderator=$4 and p.package_hash=$5
 and r.staff->'draft'=$6::jsonb and p.expires>now() and not exists(select from course_studio.revisions n
 where n.space=p.space and n.course=p.course and n.revision>p.revision))
 insert into course_studio.interop_receipt(space,course,revision,profile,artifact,package_hash,evidence,inspector,expires)
 select p.space,p.course,p.revision,x.profile,x.artifact,p.package_hash,x.evidence,p.moderator,least(p.expires,$7::timestamptz)
 from p cross join jsonb_to_recordset($8::jsonb) x(profile text,artifact text,evidence text) returning profile`,
 [space,course,revision,moderator,digest(pack),JSON.stringify(validate(draft,true)),expires,JSON.stringify(items)])
 must(rows.length===6)
 return rows
}
