// Staff-only review materials. Never serve this archive from the learner route.
import {airPlans,airCourse,airReview,airBank} from './aviation.mjs'
import {learner,schools} from '../web/course.js'
import {embed,deck} from '../web/academic.js'
import {handbook,assessment,player} from '../exports.js'
import {questionArchive,packCourse} from '../portability/pack.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import JSZip from 'jszip'
export async function airPack(org){
 const z=new JSZip(),template=readFileSync(new URL('../web/classroom.html',import.meta.url),'utf8')
 const slides=[]
 z.file('START.md',`# ${schools[org]} · Aviation service foundation

Private staff review only. Do not issue a certificate, publish the archive or disclose the proposed assessments. These fictional cases are for communication, record keeping and service training. They do not qualify learners for a regulated role. No operational decisions, flight procedures or live passenger records are involved.

## Teach the sequence

Use the four numbered tracks in order or assign one individually. Each contains five 90-minute sessions. Combine pairs with a separate break for a 10-day course. The combined presenter has 20 chapters. The audience popup is the only window to share in Teams.

Use this 90-minute pacing guide in preference to any automatic time labels. Allow five minutes for the opening decision, ten for reading the case, fifteen for the model, twenty for the workshop, ten for peer review, ten for a private answer, ten for debrief and ten for independent-study briefing. Collect answers before moving to the debrief slide. For remote groups accept written responses and read back key numbers. Keep the observer role available to learners who prefer text.

## Assess and moderate

Use the practice sheet with the case file. The five additional questions per track are formative transfer checks. Score each correct response once and discuss missed outcomes. For the workshop assess one point each for facts, reasoning, action and limits. Keep evidence for any corrections. The guide, course imports, proposed solutions, private QTI banks, moderation task lists and teacher files must stay with staff. Only release an approved learner edition through the institution's workflow.

The two UK CAA readings are linked inside the relevant guides. Verify the current guidance for each territory before teaching. No endorsement is implied. The other two tracks use original fictional conventions. Retain an independently checked source copy and material inventory before provisioning the academic plan. This archive contains no approvals.

${airPlans.map(([id,title],i)=>(i+1)+'. '+title+' ('+id+')').join('\n')}`)
 for(const [i,[id]] of airPlans.entries()){
  const c=airCourse(org,id),bank=airBank(org,id),f=z.folder((i+1)+'-'+id),study=f.folder('Learner-review'),staff=f.folder('Staff-only')
  study.file('Lessons.html',player(learner(c),schools[org]))
  study.file('Workbook.docx',await handbook(org,c,false,'Private review'))
  study.file('Practice.docx',await assessment(c,false))
  study.file('SCORM-2004.zip',await packCourse(c,'scorm2004'))
  staff.file('Tutor-guide.docx',await handbook(org,c,true,'Private review'))
  staff.file('Practice-key.docx',await assessment(c,true))
  staff.file('Transfer-bank.zip',await questionArchive(bank))
  staff.file('Transfer-rationale.json',JSON.stringify(bank,null,2))
  staff.file('Review-tasks.json',JSON.stringify(airReview(org,id),null,2))
  staff.file('Studio.json',JSON.stringify(c))
  const d=deck(c).map((s,n)=>({...s,answer:n%8===5?c.classes[Math.floor(n/8)].content.answer:null}))
  staff.file('Presenter.html',embed(template,d))
  slides.push(...d.map(s=>({...s,ch:s.ch+i*5})))
 }
 z.file('Aviation-Foundation.html',embed(template,slides))
 return z.generateAsync({type:'nodebuffer',compression:'DEFLATE'})
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [, ,org,out]=process.argv
 writeFileSync(out,await airPack(org),{mode:0o600,flag:'wx'})
}
