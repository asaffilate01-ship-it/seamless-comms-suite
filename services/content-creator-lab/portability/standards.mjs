import JSZip from 'jszip'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {launch} from './launch.mjs'
import {handout} from '../curriculum/player.mjs'
import {validate} from '../web/course.js'
import {packCourse,questionArchive} from './pack.mjs'
export const digest=x=>createHash('sha256').update(x).digest('hex')
const xml=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export const formats=['scorm12','scorm2004','xapi','cmi5','qti']
export async function activityPack(draft,format,player=launch){
 const c=validate(draft,true),modern=format==='cmi5'
 if(!modern&&format!=='xapi')throw Error('Invalid launch profile')
 const z=new JSZip(),title=xml(c.school+' · '+c.title),desc=xml(c.outcomes.join(' · '))
 const id='https://omniqora.itechlounge.co.uk/education/course/'+digest(JSON.stringify(c))
 const header='<?xml version="1.0" encoding="UTF-8"?>'
 const labels='<title><langstring lang="en">'+title+'</langstring></title><description><langstring lang="en">'+desc+'</langstring></description>'
 if(modern)z.file('cmi5.xml',header+`<courseStructure xmlns="https://w3id.org/xapi/profiles/cmi5/v1/CourseStructure.xsd"><course id="${id}">${labels}</course><au id="${id}/au" moveOn="Completed" launchMethod="AnyWindow">${labels}<url>index.html</url></au></courseStructure>`)
 else z.file('tincan.xml',header+`<tincan xmlns="http://projecttincan.com/tincan.xsd"><activities><activity id="${id}/au" type="http://adlnet.gov/expapi/activities/course"><name lang="en">${title}</name><description lang="en">${desc}</description><launch lang="en">index.html</launch></activity></activities></tincan>`)
 z.file('index.html',handout(c,player,modern).replace("default-src 'none';","default-src 'none'; connect-src https:;").replace('<meta charset=', '<meta name="referrer" content="no-referrer"><meta charset='))
 z.forEach((_,f)=>{f.date=new Date('2000-01-01T00:00:00Z')})
 return z.generateAsync({type:'nodebuffer',compression:'DEFLATE'})
}
export function lessonBank(course){
 return course.classes.flatMap(({content:l,ids},i)=>ids.map(k=>({
   prompt:(i+1)+'. '+course.outcomes[k]+' · '+l.quiz,
   rubric:l.answer+' '+l.markScheme,outcome:course.outcomes[k]
 })))
}
export async function buildSet(draft,bank=lessonBank(draft),player=launch){
 const c=validate(draft,true)
 if(!Array.isArray(bank)||!bank.length||new Set(bank.map(q=>q.prompt)).size!==bank.length||
 bank.some(q=>typeof q.prompt!=='string'||!q.prompt.trim()||(!(typeof q.rubric==="string"&&q.rubric.trim())&&!Number.isFinite(q.numeric)&&(!Array.isArray(q.options)||q.options.length<2||
 q.options.some(v=>typeof v!=='string'||!v.trim())||new Set(q.options.map(v=>v.trim())).size!==q.options.length||
 !Number.isInteger(q.key)||!q.options[q.key]))||!c.outcomes.includes(q.outcome))||
 !c.outcomes.every(o=>bank.some(q=>q.outcome===o)))throw Error('Supply distinct, mapped assessment items for every course outcome')
 const set=new JSZip(),files={},hashes={}
 for(const name of formats){
  const buf=name==='qti'?await questionArchive(bank):name.startsWith('scorm')?await packCourse(c,name):await activityPack(c,name,player)
  const z=await JSZip.loadAsync(buf,{checkCRC32:true})
  const root={cmi5:'cmi5.xml',xapi:'tincan.xml'}[name]||'imsmanifest.xml'
  if(!z.file(root)||Object.keys(z.files).length!==(name==='qti'?bank.length+1:2))throw Error('Incomplete '+name)
  const manifest=await z.file(root).async('string')
  if(name!=='qti'&&(!manifest.includes('index.html')||!z.file('index.html')))throw Error('No launch asset')
  const entry=(name==='qti'?'private/':'learner/')+name+'.zip'
  set.file(entry,buf);files[name]=entry;hashes[name]=digest(buf)
 }
 const report={version:1,course:digest(JSON.stringify(c)),bank:digest(JSON.stringify(bank)),files,hashes,items:bank.length,outcomes:c.outcomes.length,decision:'candidate'}
 set.file('report.json',JSON.stringify(report,null,2))
 set.forEach((_,f)=>{f.date=new Date('2000-01-01T00:00:00Z')})
 return {report,bytes:await set.generateAsync({type:'nodebuffer'})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [, ,course,bank,out]=process.argv
 const read=p=>JSON.parse(readFileSync(p,'utf8'))
 const {bytes}=await buildSet(read(course),read(bank))
 writeFileSync(out,bytes,{flag:'wx',mode:0o600})
}
