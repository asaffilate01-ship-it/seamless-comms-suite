// References are evidence pointers only. This workflow cannot issue grants.
export const tasks=[
 ["content","author","Lesson materials","Check the exact slides, learner edition, workbook and caption links."],
 ["quality","reviewer","Academic review","Check rights, syllabus, outcomes, accessibility and the independent review record."],
 ["register","registrar","Register and support","Rehearse admission, attendance, absence and adjustments with a test learner."],
 ["terms","finance","Fees and teaching terms","Check funding or fee route, approved tutor terms and cancellation handling."],
 ["room","tutor","Classroom and hybrid lesson","Verify the room, screen, sound, timetable and remote joining route."],
 ["assessment","assessor","Assessment and feedback","Submit test work, mark it and verify private feedback."],
 ["recovery","moderator","Recovery and isolation","Restore a private test backup, verify continuity and check that another centre cannot see it."],
 ["appeals","appealReviewer","Appeal and escalation","Rehearse an independent appeal and the escalation route."],
 ["android","tutor","Android phone","On a physical phone, verify MFA, lesson launch, touch controls and reconnect."],
 ["ios","registrar","iPhone","On a physical iPhone, check MFA, navigation, forms and sign-out."],
 ["tablet","assessor","Tablet","Check portrait and landscape, assessment controls and file access."],
 ["desktop","author","Desktop","Check keyboard navigation, screen sharing, slides and focus."],
 ["pwa","moderator","Installed PWA","Install, relaunch, reconnect and check withdrawal after sign-out."]
];
const globalActions=["pause","resume","seal"];
export const isCheck=a=>typeof a==="string"&&(a.startsWith("test/")||globalActions.includes(a));
export function readiness(c,events,person,assigned,teamReady,now){
 const role=person.role,manager=role==="director",allowed=assigned(role);
 const control=events.findLast(e=>["pause","resume"].includes(e.action));
 const paused=control?.action==="pause";
 const boundary=events.findLast(e=>!isCheck(e.action)||e.action==="resume")?.seq??0;
 const live=events.filter(e=>e.seq>boundary);
 const build=typeof c.build==="string"&&/^[a-zA-Z0-9._-]{1,64}$/.test(c.build)?c.build:null;
 const eligible=Boolean(teamReady&&build&&!paused);
 const rows=tasks.map(([key,owner,label,hint])=>{
  const prefix="test/"+key+"/";
  const records=live.filter(e=>e.action.startsWith(prefix));
  const last=records.at(-1),reported=records.findLast(e=>e.action===prefix+"report");
  const state=last?.action.slice(prefix.length)??"pending";
  const choices=[];
  if(allowed&&owner===role){
   if(eligible&&["pending","fail","reject"].includes(state))choices.push(prefix+"report");
   if(!paused&&state!=="fail")choices.push(prefix+"fail");
  }
  if(eligible&&manager&&state==="report")choices.push(prefix+"confirm",prefix+"reject");
  return {key,owner,label,hint,state,choices,report:reported?.reason,verification:state==="confirm"?last.reason:null};
 });
 const passed=rows.filter(x=>x.state==="confirm").length;
 const complete=eligible&&passed===rows.length;
 const sealed=complete&&events.at(-1)?.action==="seal";
 const controls=[];
 if(allowed&&["director","reviewer","tutor"].includes(role)&&!paused)controls.push("pause");
 if(manager&&allowed&&paused&&control.actor!==person.id)controls.push("resume");
 if(role==="reviewer"&&allowed&&paused&&control.actor===c.people.find(p=>p.role==="director").id)controls.push("resume");
 if(manager&&complete&&!sealed)controls.push("seal");
 return {build,paused,eligible,passed,total:rows.length,sealed,controls,
   rows:rows.filter(x=>manager||x.owner===role),checkedAt:now,
   decision:sealed?events.at(-1).id:null};
}
