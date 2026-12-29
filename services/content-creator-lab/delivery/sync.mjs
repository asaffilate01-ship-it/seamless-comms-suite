// Restricted local process. Queries are fixed and identifiers are validated before interpolation.
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {institutions} from "../education/connector.mjs";
const exec=promisify(execFile);
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
const assert=x=>{if(!x)throw Error("Approval source unavailable")};
const hasLegacyMapping=org=>["skillfinch","unipathway","traindirekt"].includes(org);
const inboxSchema=org=>org==="aviation"?"oq_aviation_inbox":"oq_inbox";
export function queries(c,id,noQueue=false){
 const {org,tenant,studioTenant}=c, r=c.runs[id], x=r.exchange;
 assert(institutions.includes(org)&&[tenant,studioTenant,id,x?.course,r.registration,...Object.values(r.staff)].every(uuid));
 assert(Number.isSafeInteger(x.revision)&&x.revision>0);
 const schema=inboxSchema(org);
 assert(!noQueue||!hasLegacyMapping(org));
 const match="course='"+x.course+"' and revision="+x.revision;
 const enabled="u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and exists(select 1 from auth.mfa_factors f where f.user_id=u.id and f.status='verified')";
 return [
 `select json_build_object('central',json_agg(q)) from (
 select s.tenant_id,s.institution,v.course,v.revision,v.author,e.reviewer,e.event_id,
 e.reviewer<>v.author independent, true acknowledged, exists(select from course_studio.academic_clearance ac where ac.space=s.id and ac.course=v.course and ac.revision=v.revision) academic, exists(select from course_studio.interop_ready it where it.space=s.id and it.course=v.course and it.revision=v.revision) interop,
 encode(sha256(convert_to((v.staff->'learner')::text,'UTF8')),'hex') fingerprint
 from course_studio.spaces s
 join public.tenants t on t.id=s.tenant_id and t.status='active' and t.slug='itech-education'
 join public.tenant_products p on p.tenant_id=t.id and p.product_key=s.product_key and p.status='active'
 join course_studio.revisions v on v.space=s.id
 join course_studio.releases e using(space,course,revision)
 join course_studio.members m on m.space=s.id and m.permission='reviewer' and m.subject=e.reviewer
 join auth.users u on u.id=m.subject
 join course_studio.delivery d on d.space=s.id and d.enabled
 join course_studio.receipts a on a.event_id=e.event_id and a.recipient=d.subject
 where s.enabled and s.tenant_id='${studioTenant}' and s.institution='${org}' and v.course='${x.course}' and v.revision=${x.revision}
 and ${enabled} and not exists(select 1 from course_studio.revisions n where n.space=s.id and n.course=v.course and n.revision>v.revision)) q`,
 `select json_build_object('inbox',(select json_agg(q) from (
 select institution,course,revision,event_id,state,payload::text as "payloadText",
 ${noQueue?"null::uuid":`(select m.decision from ${schema}.identity_review m
  where m.source_course=i.course and m.source_revision=i.revision and m.withdrawn_at is null)`} as "mappingDecision",
 encode(sha256(convert_to(payload::text,'UTF8')),'hex') fingerprint
 from ${schema}.drafts i where institution='${org}' and ${match}
 ${noQueue?`and to_regclass('${schema}.identity_review') is null
 and exists(select 1 from pg_catalog.pg_trigger where tgrelid='${schema}.drafts'::regclass
    and tgname='protect_course_identity' and tgenabled in ('O','A'))
 and not exists(select 1 from ${schema}.drafts other where other.course<>i.course and other.payload=i.payload)`:` and not exists(select 1 from ${schema}.identity_review m
   where m.old_event=i.event_id or (m.source_course=i.course and m.source_revision=i.revision
    and (m.tenant is distinct from '${tenant}'::uuid or m.decision is null or m.withdrawn_at is not null or m.approved_at>now()
    or m.fingerprint<>encode(sha256(convert_to(i.payload::text,'UTF8')),'hex'))))
`}
 and exists(select 1 from ${schema}.binding where institution='${org}' and enabled)) q),
 'grants',(select json_agg(json_build_object('user_id',u.id,'role',g.item->>'role','org','${org}',
 'tenant',g.item->>'tenant','active',g.item->'active','mfa',true))
 from auth.users u cross join lateral (select u.raw_app_meta_data->'academic_delivery'->'${org}' item) g
 where u.id in ('${Object.values(r.staff).join("','")}') and ${enabled}))`
 ];
}
async function read(name,sql){
 assert(typeof name==="string"&&/^[a-zA-Z0-9_-]{1,64}$/.test(name));
 const {stdout}=await exec("psql",["-XAtqw","-v","ON_ERROR_STOP=1","-d","service="+name,"-c","begin read only; set local statement_timeout='4s'; "+sql+"; commit;"],{
 timeout:6000,maxBuffer:14000000,env:{PATH:process.env.PATH,HOME:process.env.HOME,PGSERVICEFILE:process.env.PGSERVICEFILE,PGPASSFILE:process.env.PGPASSFILE,PGCONNECT_TIMEOUT:"3"}});
 return JSON.parse(stdout);
}
// Refresh on demand. No stale file fallback, no browser-supplied approvals.
export async function refresh(c,id,db,readSource=read){
 const start=Date.now(),r=c.runs[id],{org,tenant,studioTenant,origin,service,sync}=c;
 // The seven original receivers without a conflicting draft do not need a
 // schema change. Never infer absence from a failed query or missing privileges.
 let reports;
 if(sync.mode==="views")reports=await readViews(c,id,readSource);
 else{
 assert(sync.mode===undefined);
 let noQueue=false;
 if(!hasLegacyMapping(org)){
   const meta=await readSource(sync.receiver,`select json_build_object('absent',to_regclass('${inboxSchema(org)}.identity_review') is null)`);
   assert(typeof meta.absent==="boolean");
   noQueue=meta.absent;
 }
 const [a,b]=queries(c,id,noQueue);
 reports=await Promise.all([readSource(sync.studio,a),readSource(sync.receiver,b)]);
 }
 const [{central},{inbox,grants}]=reports;
 assert(central?.length===1&&inbox?.length===1&&Array.isArray(grants));
 const {payloadText,...draft}=inbox[0];
 const local=db.prepare("select json_extract(state,'$.approval') approval from edu_run where org=? and tenant=? and run=?").get(org,tenant,id);
 return {org,tenant,studioTenant,origin,service,registration:r.registration,run:id,
  bindings:sync.bindings,grants,central,inbox:[draft],payloadText,
  reviewers:[{institution:org,tenant_id:studioTenant,subject:central[0].reviewer,mfa:true}],
  issued:new Date(start).toISOString(),expires:new Date(start+15000).toISOString(),revoked:false,
  local:JSON.parse(local?.approval??"null")};
}

// Restricted readers only see one pre-bound report, never the source tables.
export function reader(org,id,side){
 assert(institutions.includes(org)&&uuid(id)&&["studio","receiver"].includes(side));
 const name="oq_"+org+"_"+side,view=name+".run_"+id.replaceAll("-","");
 return {name,view,sql:`select evidence from ${view} where current_user='${name}' and current_setting('transaction_read_only')='on'`};
}

// Run separately under the appropriate database owner when commissioning.
// No login credentials are generated. A role may own multiple run grants.
export function viewDDL(c,id,side,noQueue=false){
 const {name,view}=reader(c.org,id,side);
 const sql=queries(c,id,noQueue)[side==="studio"?0:1];
 return `create view ${view} (evidence) with (security_barrier=true) as ${sql};
 revoke all on ${view} from public;
 grant select on ${view} to ${name};`;
}
export function roleDDL(org,id,side){
 const {name}=reader(org,id,side);
 return `create role ${name} nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
 create schema ${name};
 revoke all on schema ${name} from public;
 grant usage on schema ${name} to ${name};`;
}
export async function readViews(c,id,send=read){
 const reports=await Promise.all(["studio","receiver"].map(async side=>{
   const {name,sql}=reader(c.org,id,side);
   assert(c.sync[side]===name);
   return send(name,sql);
 }));
 const [{central},{inbox,grants}]=reports;
 assert([central,inbox,grants].every(a=>a===null||Array.isArray(a)));
 return reports;
}
