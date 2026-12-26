// Stored in the existing institution-local lifecycle transaction. References only.
import { requireValue as check } from "../portability/records.mjs";

const paths = {
  internship: ["Internship requested","Employer eligibility checked","Supervisor and support checked","Agreement recorded","Midpoint review recorded","Final evidence recorded"],
  workExperience: ["Work experience requested","Host checked","Risk and support review recorded","Learning goals agreed","Attendance evidenced","Feedback recorded"],
  visa: ["Support requested", "Checklist reviewed", "Adviser referral recorded", "Follow-up closed"],
  university: ["Progression requested", "Options reviewed", "Application recorded", "Outcome recorded"],
  employment: ["Careers support requested", "Profile reviewed", "Application recorded", "Interview recorded", "Outcome recorded"],
  placement: ["Placement requested", "Supervisor checked", "Agreement recorded", "Review recorded"]
};
const visible = ["learner", "registrar", "director"];
const ref = x => typeof x === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(x);
export function progressView(s, actor) {
  if (!visible.includes(actor.role)) return {};
  const requests = s.progression || [];
  return {
    routes: Object.keys(paths).filter(kind => !requests.some(r => r.kind === kind && !r.withdrawn)),
    progression: requests.map(r => {
      const steps = paths[r.kind], last = r.log.at(-1);
      const result = {id:r.id, kind:r.kind, status:r.withdrawn ? "Withdrawn" : steps[r.log.length-1],
        updated:last.date, withdrawn:!!r.withdrawn, complete:!r.withdrawn && r.log.length===steps.length};
      if (!r.withdrawn && actor.role !== "learner") {
        result.log = r.log.map(({date, evidence},i)=>({date,evidence,stage:steps[i]}));
        if (actor.role==="registrar") result.next = steps[r.log.length];
      }
      return result;
    })
  };
}
export function progress(s,actor,action,p,today,request){
  check(visible.includes(actor.role) && ref(p.evidence));
  const rows=s.progression??=[];
  check(!rows.some(x=>x.log.some(l=>l.evidence===p.evidence)));
  const event={date:today,evidence:p.evidence,by:actor.id};
  if(action==="requestSupport"){
    check(actor.role==="learner" && typeof p.kind==="string" && Object.hasOwn(paths,p.kind));
    check(rows.length<100 && !rows.some(r=>r.kind===p.kind && !r.withdrawn));
    rows.push({kind:p.kind,id:request,log:[event]});
    return;
  }
  const row=rows.find(r=>r.id===p.item);
  check(row && !row.withdrawn);
  if(action==="withdrawSupport"){
    check(actor.role==="learner" && row.log[0].by===actor.id);
    row.withdrawn=true;
  }else{
    check(action==="advanceSupport" && actor.role==="registrar" && actor.id!==row.log[0].by);
    check(row.log.length<paths[row.kind].length && p.stage===paths[row.kind][row.log.length]);
  }
  row.log.push(event);
}
