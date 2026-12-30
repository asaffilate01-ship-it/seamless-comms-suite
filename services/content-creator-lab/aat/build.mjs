// Build with Node 24 from a PRIVATE reviewed-source file. No network or release actions.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {validate,schools} from '../web/course.js'
import {project} from '../education/connector.mjs'
import {buildSet,digest} from '../portability/standards.mjs'
import JSZip from 'jszip'
import assert from 'node:assert/strict'
const [input,out]=process.argv.slice(2)
const data=JSON.parse(readFileSync(input,'utf8'))
const orgs=['skillfinch','unipathway','traindirekt']
const clean=x=>assert(!/youtu\.?be|filmot|glasp\.co|first intuition|opentuition|accountingcoach|<iframe|vimeo|<embed/i.test(x),'External tuition reference')
const file=(dir,name,content)=>writeFileSync(join(dir,name),typeof content==='string'||Buffer.isBuffer(content)?content:JSON.stringify(content),{flag:'wx',mode:0o600})
const phases=[
 ['Read the evidence','Identify the account, period and decision. Separate source facts from assumptions.','A marked-up record with an explanation of why each fact matters.','Which missing detail would change your conclusion?'],
 ['Reconstruct the method','Cover the model answer. Rebuild the reasoning in the order a colleague could check it.','A numbered solution and a second way to check the conclusion.','Which step would you perform first if the evidence arrived out of order?'],
 ['Test an error','Reverse the decision or deliberately omit one input. Label the error and trace its effect.','The defective and corrected records side by side, with the change highlighted.','How could an incorrect answer still look plausible?'],
 ['Check the evidence','Work as the independent reviewer. Trace every assertion to a document, computation or stated condition.','A review log naming the evidence inspected, exceptions and owner.','Which claim still relies on judgement?'],
 ['Change an assumption','Choose a material input and change it. If using a qualitative case, withdraw one approval or source document.','A before-and-after comparison including what remains unchanged.','At what point would you reverse your recommendation?'],
 ['Explain to a manager','Prepare the recommendation before writing the technical appendix. Identify the risk of doing nothing.','A three-sentence briefing with the workings attached.','Which technical term needs plain language?'],
 ['Reconcile independently','Build a second route to the result. For a decision, set out the strongest opposing case.','A reconciliation or reasoned comparison of alternatives.','Which check is independent of the original preparer?'],
 ['Design a control','Identify where the error could enter. Put a prevention step before that point and a check afterwards.','A process diagram with both control owners and retained evidence.','What exception could evade the first control?'],
 ['Validate a spreadsheet','Separate inputs, processing and output in a sheet. For a narrative decision use evidence, criterion and conclusion.','An annotated sheet and two tests including a blank or invalid entry.','What would a blank field mean here?'],
 ['Compare policies','Compare the stated treatment with a plausible alternative. Specify when each approach could apply.','A decision table with criteria and exceptions.','Which assumption makes the alternative inappropriate?'],
 ['Respond to challenge','Ask a partner to challenge the weakest claim without seeing the model. Answer using the supplied evidence.','A challenge log, reply and revised recommendation.','What was the strongest objection and why?'],
 ['Investigate a discrepancy','Introduce a second conflicting document. Identify the difference and trace the point at which the records diverged.','An exception report with quantified impact or a reason it cannot be measured.','What must be resolved before release?'],
 ['Plan a handover','Assume a colleague must finish the work next week. Identify dependencies and distinguish complete from unresolved steps.','A reproducible handover with review owner and due date.','Could a new colleague repeat the work from your notes?'],
 ['Apply under time pressure','Attempt the brief unaided, then perform an independent check using the remaining time.','A timed attempt with a correction log and a time budget.','Which check should you retain even with one minute left?'],
 ['Teach the decision','Explain the case to a new starter. Ask them to identify one unsupported assumption and correct their response.','A one-page worked explanation, challenge and correction.','What is the shortest example that disproves the error?'],
 ['Consolidate and defend','Rebuild the task from the source, then defend your judgement to a reviewer.','A signed practice review with rationale and one improvement.','Which further question would test genuine understanding?']
,['Compare two periods','Repeat the decision for an earlier reporting period. Identify which evidence is date sensitive.','A timeline and explanation of any change in treatment.','What would make this comparison unfair?'],
 ['Assess materiality','Rank the consequences of a wrong answer by financial effect and by sensitivity.','A ranked risk assessment and proposed corrective action.','Can a small amount still require urgent attention?'],
 ['Audit the trail','Walk from the final conclusion back to the initial evidence, then reverse the direction.','An indexed evidence trail with a missing-record test.','What could the reverse check uncover?'],
 ['Complete a capstone','Combine the method and review into a short briefing for a colleague, then test it against an exception.','A final workpaper with evidence, method, independent check and action.','Which part would need specialist review?']
]
function compile(route,p,u,org){
 const version='AAT-R2-'+p.route+'-U'+p.unit, title=version+' · '+u.name
 const outcomes=[],classes=[],bank=[],moderation=[]
 const rows=+p.slots
 for(let i=0;i<rows;i++){
  const j=Math.floor(i*u.topics.length/rows),k=i-Math.ceil(j*rows/u.topics.length)
  const [phase,task,evidence,challenge]=phases[k]
  const topic=u.topics[j], [question,model]=u.recall[j]
  const id=version+'-'+String(i+1).padStart(3,'0')
  const outcome=(j+1)+'. '+topic+' · '+phase
  const refs=p.anchors[j], [edition,ref,page]=refs[k%refs.length]
  const source=route.specification+'#page='+page
  const lab=u.lab[1+(i%5)], demonstration=u.lab[0]
  const calc=demonstration.steps.map(([n,f,v])=>n+' = '+f+' = '+v).join('\n')
  const calcTask=lab.steps.map(([n])=>n).join(' · ')
  const focus=[3,3,1,1,1,1,4,3,3,2,2,2,2,1,0,2,3,1,1,3,1,3,3,3][u.id]
  const applied=j===focus && k%3===2
  const briefing=applied?lab.text:question
  const expected=applied?lab.steps.map(([n,f,v])=>n+' = '+f+' = '+v).join('\n'):model
  const work=applied?calcTask+' · '+task:task
  const heading=topic+' · '+phase
  const judgement='Identify the decision, show the evidence and state one limitation.'
  const principle=applied?u.rule:model
  const practice=applied?lab.text+' '+calcTask+' '+task:question+' '+task
  const action=applied?u.assignment:'Using the opening problem, submit the following. '+evidence
  const mark='Award 2 for an accurate treatment, 2 for evidence or working, 1 for a valid independent check and 1 for a relevant limitation. Accept justified alternatives. '
  const guide=mark+expected+' Expect the following evidence. '+evidence
  const lecture=[
    [topic,briefing,'Identify what is given and what must be decided.','Ask everyone to commit to a first answer. Record differences before showing the method.'],
    ['Explain the method',applied?principle:'Start from the evidence. '+task,'Use the amounts or conditions given. Do not import a tax rate from another year.',u.tip],
    ['Model a solution',applied?demonstration.text:question,applied?calc:model,'Model one decision at a time. '+(applied?calc:model)],
    [phase,work,'Show the evidence behind each line. '+(applied?'Use the case on the opening slide.':topic),expected],
    ['Independent review',challenge,evidence,'Have a second reviewer compare evidence with the solution. '+expected],
    ['Submit and reflect',action,judgement,guide]
  ].map(([title,body,support,notes],n)=>({title:(15*n)+'–'+(15*n+15)+' · '+title,body,support,notes}))
  const quiz=challenge+' Apply your answer to '+topic.toLowerCase()+'. '+briefing
  const content={title:heading,explanation:principle,workedExample:applied?demonstration.text+'\n'+calc:question+'\n'+model,
   activity:practice,lab:briefing+'\n'+work+'\n'+evidence,misconception:applied?u.no:'Do not replace evidence with a conclusion. Test this explanation against the stated facts. '+model,
   quiz,answer:expected+' '+judgement,homework:action+' '+challenge,markScheme:guide,rubric:mark,revision:'Rework without notes. '+question,
   narration:topic+'. '+principle+' '+challenge,reading:'AAT · '+route.name+' · '+u.name+' · outcome '+(j+1)+'. '+(p.unit==9||[14,15,22].includes(+p.unit)?'Use the edition confirmed for your sitting. All numerical tax assumptions here are for practice only.':'Use the tutor-issued specification for this route.'),slides:lecture}
  outcomes.push(outcome);classes.push({ids:[i],focus:heading,content})
  bank.push({prompt:phase+' · '+practice+' '+challenge,rubric:guide,outcome})
  moderation.push({id,outcome,source,edition,ref,scope:'Locator only. Verify the full outcome and applicable edition.',sha256:digest(JSON.stringify(content)),state:'unreviewed'})
 }
 // One private station per outcome plus a separate three-line numeric station.
 u.bank.forEach(([prompt,rubric],j)=>bank.push({outcome:outcomes[Math.ceil(j*rows/u.topics.length)],prompt,rubric}))
 const numeric=u.examCase
 numeric.steps.forEach(([label,,numericKey])=>bank.push({outcome:outcomes[Math.ceil([3,3,1,1,1,1,4,3,3,2,2,2,2,1,0,2,3,1,1,3,1,3,3,3][u.id]*rows/u.topics.length)+2],prompt:numeric.text+' '+label+'? Enter a number without units.',numeric:numericKey}))
 const draft=validate({title,version,school:schools[org],code:org+'-01',board:'Independent AAT preparation',source:route.specification,rights:'Original private review. No external media.',level:route.name,delivery:'Classroom, online and hybrid',language:'English',support:'English',weeks:rows,frequency:1,minutes:90,count:6,outcomes,classes},true)
 const learner=project(draft,org)
 assert.equal(learner.classes.length,rows)
 const text=JSON.stringify(learner);clean(text)
 for(const [prompt] of u.bank)assert(!text.includes(prompt))
 assert(!text.includes(numeric.text))
 assert(!/"(answer|markScheme|rubric|notes|bank|video)"\s*:/.test(text))
 return {draft,learner,bank,moderation}
}
mkdirSync(out,{mode:0o700})
const register=[],queue=[]
for(const org of orgs){
 const dir=join(out,org);mkdirSync(dir,{mode:0o700})
 for(const q of [9,13,20,12,16,7,8,17,21,22,23]){
  const route=data.routes.find(r=>r.route==q)
  for(const p of data.paths.filter(p=>p.route==q)){
   const u=data.units[p.unit]
   const {draft,learner,bank,moderation}=compile(route,p,u,org)
   const {report,bytes}=await buildSet(draft,bank)
   const unit=join(dir,draft.version);mkdirSync(unit,{mode:0o700})
   const set=await JSZip.loadAsync(bytes,{checkCRC32:true})
   for(const [name,entry] of Object.entries(report.files)){
    const zip=await JSZip.loadAsync(await set.file(entry).async('nodebuffer'),{checkCRC32:true})
    if(name==='qti')continue
    const html=await zip.file('index.html').async('string');clean(html)
    for(const [prompt] of u.bank)assert(!html.includes(prompt))
    assert(!html.includes(u.examCase.text))
   }
   file(unit,'draft.json',draft);file(unit,'bank.json',bank);file(unit,'review.zip',bytes)
   const id=createHash('sha256').update('ledger-r2/'+org+'/'+draft.version).digest('hex').slice(0,32).replace(/^(........)(....).(...).(...)(............)$/,'$1-$2-4$3-8$4-$5')
   register.push({org,id,version:draft.version,title:draft.title,lessons:draft.classes.length,items:bank.length,course:report.course,bank:report.bank,hashes:report.hashes,projected:digest(JSON.stringify(learner)),status:'private-candidate'})
   if(org===orgs[0])queue.push(...moderation)
  }
 }
}
file(out,'catalogue.json',register);file(out,'review-queue.json',queue)
console.log(register.length,'unit sets,',queue.length,'route lesson entries')
