// Recheck the exact saved edition on the server before any live export.
export function deck(course){
 return course.classes.flatMap(({content:l,focus},i)=>l.slides.map(s=>({
  ch:i+1,area:focus||course.school,lesson:l.title,title:s.title,body:s.body,
  note:s.notes,answer:s.support,options:null
 })))
}
export function embed(template,slides){
 if(!slides.length||template.split('__APPROVED_SLIDES__').length!==2)throw Error('Missing presentation')
 return template.replace('__APPROVED_SLIDES__',()=>JSON.stringify(slides).replaceAll('<','\\u003c'))
}
export function reviewDesk(root,cloud,safe){
 let epoch=0
 const clear=()=>{epoch++;root.replaceChildren()}
 async function open(row,preferred){
  clear()
  const generation=epoch
  const req={id:row.id,revision:row.revision}
  const report=await cloud('review',req)
  if(epoch!==generation)return
  const append=(box,tag,text)=>{const node=document.createElement(tag);node.textContent=text;box.append(node);return node}
  const button=(box,text,fn)=>{const b=append(box,'button',text);b.type='button';b.onclick=safe(async()=>{if(epoch!==generation)return;b.disabled=true;try{await fn()}finally{b.disabled=false}})}
  append(root,'h3',row.title+' · revision '+row.revision)
  append(root,'p',report.status==='unmapped'?'Held. An authorised operator must load the verified syllabus, evidence and reviewers.':report.role+' · '+report.status+' · '+report.remaining+' tasks left')
  append(root,'p',report.interop?'Interoperability checks current':'Release blocked · verify SCORM 1.2 and 2004, xAPI, cmi5, QTI and central LRS receipts.')
  if(!report.tasks.length)return
  append(root,'p','Source '+report.source+' · Package '+report.package+' · Expires '+report.expires)
  const select=append(root,'select','');select.setAttribute('aria-label','Review task')
  const box=append(root,'section','')
  const history=t=>t.history.map(h=>h.step)
  for(const t of report.tasks)select.add(new Option(t.id+' · '+t.kind+' · '+(history(t).at(-1)||'pending'),t.id))
  const role=report.role
  const choose=()=>{
   box.replaceChildren()
   const t=report.tasks[select.selectedIndex],steps=history(t)
   append(box,'h4',t.reference);append(box,'p',t.prompt)
   for(const h of t.history)append(box,'p',[h.step,h.at,h.evidence,h.citation].join(' · '))
   if(t.model)append(box,'p','Proposed response · '+t.model)
   if(['held','expired'].includes(report.status)||role==='author')return
   const evidence=append(append(box,'label','Independent solution or decision evidence'),'textarea','')
   const citation=append(append(box,'label','Source, page and supporting record'),'input','')
   evidence.maxLength=4000;citation.maxLength=600
   const step=(label,action)=>button(box,label,async()=>{
    if(evidence.value.trim().length<8||citation.value.trim().length<8)throw Error('Provide a solution and a precise reference, each at least eight characters.')
    if(['reject','revoke'].includes(action)&&!confirm('Hold this edition? Corrections require a new revision.'))return
    await cloud('review_step',{...req,task:t.id,step:action,evidence:evidence.value,citation:citation.value})
    if(epoch===generation)await open(row)
   })
   if(report.status==='approved'){if(role==='approver')step('Withdraw approval','revoke');return}
   if(role==='solver'&&!steps.length)step('Record blind response','blind')
   if(role==='solver'&&t.model&&!steps.includes('compare'))step('Record checked comparison','compare')
   if(role==='moderator'&&steps.includes('compare')&&!steps.includes('accept'))step('Accept evidence','accept')
   if(role==='approver'&&!report.remaining)append(box,'p','Open the reviewed revision and use Approve reviewed revision after checking its exact content.')
   step('Reject and require correction','reject')
  }
  const next=report.tasks.find(t=>role==='solver'?!history(t).includes(t.model?'compare':'blind'):role==='moderator'&&history(t).includes('compare')&&!history(t).includes('accept'))
  select.value=preferred||next?.id||report.tasks[0].id;select.onchange=choose;choose()
 }
 return {open,clear}
}
