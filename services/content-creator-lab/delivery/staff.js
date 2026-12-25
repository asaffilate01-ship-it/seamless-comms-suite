const $=id=>document.getElementById(id);
const add=(parent,tag,text)=>{
 const el=document.createElement(tag);el.textContent=text??"";parent.append(el);return el;
};
const names={skillfinch:"SkillFinch",unipathway:"UniPathway",traindirekt:"TrainDirekt",aldermere:"Aldermere",stemcoach:"STEMCoach",aviation:"Aviation Academy",dispatchdeck:"DispatchDeck",quantminster:"Quantminster",ilmvero:"Ilmvero",lessonahead:"LessonAhead",appealReviewer:"Appeal reviewer",
 accept:"Accept nomination",decline:"Decline",assign:"Confirm assignment",remove:"Remove assignment",withdraw:"Withdraw",match:"Confirm exact match",return:"Return for correction"};
Object.assign(names,{pause:"Pause teaching",resume:"Clear hold and retest",seal:"Confirm first lesson checks",report:"Submit evidence",fail:"Report failure",confirm:"Verify evidence",reject:"Return to staff"});
const title=s=>names[s.split("/").at(-1)]??s[0].toUpperCase()+s.slice(1);
const states={accept:"Accepted",decline:"Declined",assign:"Assigned",remove:"Removed",withdraw:"Withdrawn",match:"Matched locally",return:"Returned"};
const settings=await (await fetch("/settings")).json();
let client,factor,expiry;
const checked=o=>{if(o.error)throw Error();return o.data};
function clear(){
 clearTimeout(expiry);
 $("desk").replaceChildren();$("qr").removeAttribute("src");$("qr").hidden=true;
 $("credentials").reset();$("factor").reset();factor=null;
}
async function safe(fn){
 if(document.body.inert)return;
 document.body.inert=true;$("status").textContent="Checking…";
 try{await fn()}
 catch(e){
  if(e.message==="stale")$("status").textContent="Decision not recorded. Refresh and check the evidence.";
  else{clear();$("status").textContent="Access unavailable. Check your sign-in, authenticator and nomination.";if(client)login()}
 }finally{document.body.inert=false}
}
function login(){
 $("login").hidden=false;$("credentials").hidden=false;$("challenge").hidden=true;$("logout").hidden=true;
}
async function request(command){
 const headers={"Content-Type":"application/json"};
 if(settings.synthetic)headers["x-rehearsal-role"]=$("role").value;
 else headers.authorization="Bearer "+checked(await client.auth.getSession()).session.access_token;
 const r=await fetch("/setup/"+$("org").value,{headers,method:command?"POST":"GET",body:command?JSON.stringify(command):undefined,cache:"no-store",redirect:"error"});
 if(!r.ok)throw Error(r.status===409?"stale":"denied");
 const data=await r.json();render(data);return data;
}
function render(data){
 clearTimeout(expiry);
 if(!settings.synthetic)expiry=setTimeout(()=>{clear();login();client.auth.signOut({scope:"local"});$("status").textContent="Session locked. Sign in again."},300000);
 const desk=$("desk");desk.replaceChildren();$("login").hidden=true;$("logout").hidden=settings.synthetic;
 $("status").textContent=title(data.org)+" · "+title(data.role)+" · "+(settings.synthetic?"Rehearsal":"MFA verified")+" · Delivery on hold";
 function actions(box,role,choices,fingerprint){
  if(!choices.length)return;
  const form=add(box,"form"),label=add(form,"label","Evidence reference"),ref=add(label,"input");
  ref.required=true;ref.pattern="[A-Za-z0-9_\\-]{2,80}";ref.placeholder="Reference only, no personal details";
  const buttons=add(form,"div");buttons.className="buttons";
  for(const action of choices){
   const b=add(buttons,"button",title(action));b.value=action;
   if(["decline","remove","withdraw","return"].includes(action))b.className="sub";
  }
  form.onsubmit=e=>{
   e.preventDefault();const action=e.submitter?.value;
   if(!action||!confirm(title(action)+" for "+title(role)+" at "+title(data.org)+"?"))return;
   safe(()=>request({role,action,reason:ref.value,fingerprint,request:crypto.randomUUID(),version:data.version}));
  };
 }
 if(data.total){
  const strip=add(desk,"div");strip.className="strip";
  add(strip,"b",data.count+" / "+data.total+" staff confirmed");
  const meter=add(strip,"progress");meter.max=data.total;meter.value=data.count;meter.setAttribute("aria-label","Confirmed staff");
  add(strip,"span","Expires "+new Date(data.expires).toLocaleDateString());
 }
 if(data.mapping){
  const m=data.mapping,box=add(desk,"section");add(box,"h2","Course identity · "+(states[m.status]??"Pending review"));
  add(box,"p","Compare the original editions and rights evidence before recording a decision. Matching content alone does not authorise teaching.");
  for(const [key,value] of [["Studio",m.source+" · revision "+m.sourceRevision],["Destination",m.destination+" · revision "+m.destinationRevision],["Content fingerprint",m.fingerprint],["Rights",m.rights]]){
   add(box,"small",key);add(box,"code",value);
  }
  actions(box,"reviewer",m.choices,m.fingerprint);
 }
 add(desk,"h2",data.role==="director"?"Staff assignments":"Your nomination");
 const grid=add(desk,"div");grid.className="grid";
 for(const row of data.rows){
  const card=add(grid,"article");add(card,"h3",title(row.role)+" · "+row.label);
  add(card,"em",states[row.state]??title(row.state));
  add(card,"small","Evidence "+row.evidence+" · Valid until "+new Date(row.until).toLocaleDateString());
  if(row.qualification)add(card,"p","Qualifications "+row.qualification+" · Independence "+row.independence);
  actions(card,row.role,row.choices);
 }
 if(data.launch){
  const a=data.launch;
  const panel=add(desk,"section");panel.id="readiness";
  const heading=add(panel,"div");heading.className="checksHead";
  add(heading,"h2","First lesson checks");
  add(heading,"b",a.passed+" / "+a.total+" verified");
  const text=a.paused?"Teaching paused. A different authorised person must clear the hold. All checks must then be repeated.":
   !a.build?"A build reference is required before testing.":
   !a.eligible?"Confirm all staff and resolve the course identity before submitting checks.":
   a.sealed?"Checks confirmed. Academic release and delivery permissions are still required.":
   "Submit an evidence reference after each test. A director must verify it independently.";
  const notice=add(panel,"p",text);notice.className=a.paused?"paused":"note";
  add(panel,"small","Build "+(a.build||"pending")+" · "+(data.synthetic?"Rehearsal only":"Private record"));
  const controls=add(panel,"div");controls.className="controls";
  actions(controls,data.role,a.controls);
  const labels={pending:"Not tested",report:"Awaiting verification",confirm:"Verified",fail:"Failed",reject:"Returned"};
  const checks=add(panel,"div");checks.className="checks";
  for(const item of a.rows){
   const detail=add(checks,"details");detail.dataset.test=item.key;
   const summary=add(detail,"summary");
   add(summary,"span",item.label);
   const badge=add(summary,"em",labels[item.state]);badge.className=item.state;
   add(detail,"p",title(item.owner)+" · "+item.hint);
   if(item.report)add(detail,"small","Submitted evidence · "+item.report);
   if(item.verification)add(detail,"small","Verification · "+item.verification);
   actions(detail,data.role,item.choices);
  }
 }
 if(data.packet){
  const box=add(desk,"section");add(box,"h2","Staff review record");
  add(box,"p","Recheck the latest decisions before using this private record. No permissions or approvals are issued by this download.");
  add(box,"button","Download review record").onclick=()=>safe(async()=>{
   const fresh=await request();
   if(!fresh.packet||fresh.version!==data.version){$("status").textContent="The record changed. Review the latest decisions before downloading.";return}
   const link=document.createElement("a");link.download=data.org+"-review.json";link.href=URL.createObjectURL(new Blob([JSON.stringify(fresh.packet,null,2)],{type:"application/json"}));
   link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
  });
 }
 const history=add(add(desk,"section"),"details");add(history,"summary","Decision history ("+data.history.length+")");
 const list=add(history,"ol");
 for(const row of data.history.toReversed())add(list,"li",new Date(row.stamp).toLocaleString()+" · "+title(row.by)+" · "+(row.action.startsWith("test/")?row.action.split("/")[1]+" · ":"")+title(row.action)+" · "+title(row.role)+" · "+row.reason);
}
async function select(){
 clear();const entry=settings.platforms.find(x=>x.org===$("org").value);
 if(settings.synthetic)return request();
 if(client)await client.auth.signOut({scope:"local"});
 client=window.supabase.createClient(entry.auth,entry.publicKey,{auth:{persistSession:false,detectSessionInUrl:false,autoRefreshToken:false}});
 login();$("status").textContent="Sign in to verify your nomination.";
}
$("credentials").onsubmit=e=>{e.preventDefault();safe(async()=>{
 const data=Object.fromEntries(new FormData(e.target));e.target.reset();
 checked(await client.auth.signInWithPassword(data));
 factor=checked(await client.auth.mfa.listFactors()).totp[0]?.id;
 $("credentials").hidden=true;$("challenge").hidden=false;$("enrol").hidden=!!factor;$("logout").hidden=false;
 $("status").textContent="Authenticator required";
})};
$("enrol").onclick=()=>safe(async()=>{
 const f=checked(await client.auth.mfa.enroll({factorType:"totp",friendlyName:"Teaching setup "+Date.now()}));
 factor=f.id;$("qr").src=f.totp.qr_code;$("qr").hidden=false;$("enrol").hidden=true;
 $("status").textContent="Scan privately, then enter the code.";
});
$("factor").onsubmit=e=>{e.preventDefault();safe(async()=>{
 const code=e.target.otp.value;e.target.reset();if(!factor)throw Error();
 checked(await client.auth.mfa.challengeAndVerify({factorId:factor,code}));clear();await request();
})};
for(const x of settings.platforms)$("org").add(new Option(title(x.org),x.org));
for(const role of settings.roles)$("role").add(new Option(title(role),role));
$("mode").textContent=settings.synthetic?"Synthetic rehearsal":"Private setup";
$("persona").hidden=!settings.synthetic;$("role").value="director";
$("org").onchange=$("role").onchange=$("logout").onclick=()=>safe(select);
$("reload").onclick=()=>safe(()=>request());
await safe(select);
