-- Central course studio only. Apply after 001–004. No live grants, approvals or example data.
begin;
set local lock_timeout='3s';
create table course_studio.academic_plan(
 space uuid,course uuid,revision integer,
 staff_hash text not null check(staff_hash ~ '^[0-9a-f]{64}$'),
 source_hash text not null check(source_hash ~ '^[0-9a-f]{64}$'),
 package_hash text not null check(package_hash ~ '^[0-9a-f]{64}$'),
 solver uuid not null, moderator uuid not null, approver uuid not null,
 expires timestamptz not null, tasks jsonb not null check(jsonb_typeof(tasks)='object'),
 primary key(space,course,revision),foreign key(space,course,revision) references course_studio.revisions,
 check(solver<>moderator and solver<>approver and moderator<>approver)
);
create table course_studio.academic_log(
 space uuid, course uuid, revision integer, task text not null, step text not null,
 actor uuid not null, evidence text not null, citation text not null, recorded timestamptz not null default clock_timestamp(),
 primary key(space,course,revision,task,step),foreign key(space,course,revision) references course_studio.academic_plan,
 check(step in ('blind','compare','accept','reject','revoke','approve'))
);
alter table course_studio.academic_plan enable row level security;
alter table course_studio.academic_log enable row level security;
revoke all on course_studio.academic_plan,course_studio.academic_log from public,anon,authenticated,service_role;
create function course_studio.freeze_academic() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'Use a fresh revision or append a withdrawal';end $$;
create trigger immutable_plan before update or delete on course_studio.academic_plan for each row execute function course_studio.freeze_academic();
create trigger immutable_decision before update or delete on course_studio.academic_log for each row execute function course_studio.freeze_academic();

-- Only a trusted operator can provision the blueprint. Every taught class must have an outcome.
create function course_studio.check_plan() returns trigger language plpgsql set search_path='' as $$
declare r course_studio.revisions%rowtype; total int;
begin
 select * into strict r from course_studio.revisions where space=new.space and course=new.course and revision=new.revision;
 total:=jsonb_array_length(r.staff->'learner'->'classes');
 if coalesce(total,0)<1 or r.author in(new.solver,new.moderator,new.approver) or
 new.staff_hash<>encode(sha256(convert_to(r.staff::text,'UTF8')),'hex') or
 not isfinite(new.expires) or new.expires<=now() or
 exists(select from jsonb_each(new.tasks) t where t.key!~'^[a-z0-9][a-z0-9._()-]{0,119}$' or t.key='edition'
 or coalesce(t.value->>'kind','') not in ('outcome','assessment','delivery','access','rights')
 or coalesce(length(trim(t.value->>'prompt')),0)<8 or coalesce(length(trim(t.value->>'reference')),0)<8
 or coalesce(length(trim(t.value->>'model')),0)<8
 or (t.value->>'kind'='outcome' and coalesce((t.value->>'lesson')::integer,0) not between 1 and total))
 or (select count(distinct value->>'kind') from jsonb_each(new.tasks))<>5
 or exists(select from generate_series(1,total) n where not exists(select from jsonb_each(new.tasks)
   where value->>'kind'='outcome' and value->>'lesson'=n::text))
 then raise exception 'Incomplete blueprint or conflicting assignment';end if;
 return new;
end $$;
create trigger trusted_plan before insert on course_studio.academic_plan for each row execute function course_studio.check_plan();

create view course_studio.academic_clearance with (security_barrier=true) as
select p.space,p.course,p.revision from course_studio.academic_plan p join course_studio.revisions r using(space,course,revision)
 join course_studio.releases e using(space,course,revision)
 where p.expires>statement_timestamp()
 and e.reviewer=p.approver and r.author not in(p.approver,p.solver,p.moderator)
 and p.staff_hash=encode(sha256(convert_to(r.staff::text,'UTF8')),'hex')
 and not exists(select from course_studio.revisions x where x.space=p.space and x.course=p.course and x.revision>p.revision)
 and (select count(*) from course_studio.members m where m.space=p.space and m.subject in(p.solver,p.moderator,p.approver) and m.permission='reviewer')=3
 and exists(select from course_studio.academic_log a where a.space=p.space and a.course=p.course and a.revision=p.revision and a.step='approve' and a.actor=p.approver)
 and not exists(select from course_studio.academic_log a where a.space=p.space and a.course=p.course and a.revision=p.revision and a.step in('reject','revoke'));
revoke all on course_studio.academic_clearance from public,anon,authenticated,service_role;
create function course_studio.cleared(s uuid,c uuid,v int) returns boolean language sql stable security definer set search_path='' as $$
select exists(select from course_studio.academic_clearance where space=s and course=c and revision=v)
$$;
revoke all on function course_studio.cleared(uuid,uuid,int) from public,anon,authenticated,service_role;
alter function public.omni_course_v1(uuid,uuid,text,jsonb) set schema course_studio;
revoke all on function course_studio.omni_course_v1(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
create function public.omni_course_v1(p_space uuid,p_subject uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 s uuid:=p_space; c uuid; v int; plan course_studio.academic_plan%rowtype; member text; res jsonb;
 item text:=p_data->>'task'; op text:=p_data->>'step'; aid text; pending int; blind int; evidence text; citation text;
begin
 select m.permission into member from course_studio.members m join course_studio.spaces sp on sp.id=m.space
 join public.tenants t on t.id=sp.tenant_id join public.tenant_products x on x.tenant_id=t.id and x.product_key=sp.product_key
 where m.space=s and m.subject=p_subject and sp.enabled and sp.institution=p_data->>'institution'
 and t.status='active' and x.status='active' and t.slug<>'demo-beauty-muenchen' for share of m,sp,t,x;
 if member is null then raise insufficient_privilege;end if;
 if p_action in ('save','list') then return course_studio.omni_course_v1(s,p_subject,p_action,p_data);end if;
 if p_action in ('pending','moderated_pending') and member='connector' then
  select jsonb_build_array(jsonb_build_object('id',e.event_id,'course',e.course,'revision',e.revision,
   'institution',p_data->>'institution','content',r.staff->'learner')) into res
   from course_studio.releases e join course_studio.revisions r using(space,course,revision)
   where e.space=s and not exists(select from course_studio.receipts a where a.event_id=e.event_id and a.recipient=p_subject)
   and course_studio.cleared(e.space,e.course,e.revision) order by e.reviewed_at,e.event_id limit 1;
  return coalesce(res,'[]');
 end if;
 if p_action in ('ack','moderated_ack') and member='connector' then
  select course,revision into c,v from course_studio.releases where event_id=(p_data->>'event')::uuid and space=s;
  perform pg_advisory_xact_lock(hashtextextended(s::text||c::text,0));
  if not course_studio.cleared(s,c,v) then raise insufficient_privilege;end if;
  return course_studio.omni_course_v1(s,p_subject,'ack',p_data);
 end if;
 if member='connector' then raise insufficient_privilege;end if;
 c:=(p_data->>'id')::uuid;v:=(p_data->>'revision')::int;
 perform pg_advisory_xact_lock(hashtextextended(s::text||c::text,0));
 res:=course_studio.omni_course_v1(s,p_subject,'read',p_data);
 if (res->>'revision')::int is distinct from v then raise serialization_failure;end if;
 select * into plan from course_studio.academic_plan where space=s and course=c and revision=v;
 if not found then
  if p_action='read' and member='author' then return res;end if;
  if p_action='review' then return '{"status":"unmapped","tasks":[]}'::jsonb;end if;
  raise insufficient_privilege;
 end if;
 aid:=case when member='author' then 'author' when p_subject=plan.solver then 'solver'
 when p_subject=plan.moderator then 'moderator' when p_subject=plan.approver then 'approver' end;
 if aid is null then raise insufficient_privilege;end if;
 select count(*) filter(where step='blind'),count(*) filter(where step='accept') into blind,pending
 from course_studio.academic_log where space=s and course=c and revision=v;
 pending:=(select count(*) from jsonb_object_keys(plan.tasks))-pending;
 if p_action='live' and course_studio.cleared(s,c,v) then return res;end if;
 if p_action='read' then
  if aid='solver' and blind<(select count(*) from jsonb_object_keys(plan.tasks)) then raise insufficient_privilege;end if;
  return res;
 end if;
 if p_action='review' then
  return jsonb_build_object('role',aid,'remaining',pending,'source',plan.source_hash,'package',plan.package_hash,'expires',plan.expires,
   'status',case when exists(select from course_studio.academic_log where space=s and course=c and revision=v and step in('reject','revoke')) then 'held'
    when plan.expires<=now() then 'expired' when course_studio.cleared(s,c,v) then 'approved' when pending=0 then 'awaiting approval' else 'review' end,
   'tasks',(select jsonb_agg(jsonb_build_object('id',key,'kind',value->>'kind','prompt',value->>'prompt','reference',value->>'reference',
    'model',case when aid in('moderator','approver') or (aid='solver' and blind=(select count(*) from jsonb_object_keys(plan.tasks))) then value->>'model' end,
    'history',coalesce((select jsonb_agg(jsonb_build_object('step',step,'evidence',evidence0,'citation',citation0,'at',recorded) order by recorded)
     from (select l.step,l.evidence evidence0,l.citation citation0,l.recorded from course_studio.academic_log l where l.space=s and l.course=c and l.revision=v and l.task=t.key) h),'[]')) order by key)
    from jsonb_each(plan.tasks) t));
 end if;
 if member<>'reviewer' or plan.expires<=now() or exists(select from course_studio.academic_log where space=s and course=c and revision=v and step in('reject','revoke')) then raise insufficient_privilege;end if;
 if p_action='moderated_approve' and aid='approver' and pending=0 then
  if (select count(*) from course_studio.members where space=s and subject in(plan.solver,plan.moderator,plan.approver) and permission='reviewer')<>3 then raise insufficient_privilege;end if;
  if plan.staff_hash<>(select encode(sha256(convert_to(staff::text,'UTF8')),'hex') from course_studio.revisions where space=s and course=c and revision=v) then raise insufficient_privilege;end if;
  insert into course_studio.academic_log values(s,c,v,'edition','approve',p_subject,plan.package_hash,plan.source_hash) on conflict do nothing;
  return course_studio.omni_course_v1(s,p_subject,'approve',p_data);
 end if;
 if p_action is distinct from 'review_step' then raise insufficient_privilege;end if;
 evidence:=trim(p_data->>'evidence');citation:=trim(p_data->>'citation');
 if coalesce(length(evidence),0) not between 8 and 4000 or coalesce(length(citation),0) not between 8 and 600 then raise insufficient_privilege;end if;
 if op='revoke' and aid='approver' and exists(select from course_studio.releases where space=s and course=c and revision=v) then item:='edition';
 elsif not coalesce(plan.tasks ? item,false) or exists(select from course_studio.releases where space=s and course=c and revision=v) then raise insufficient_privilege;
 elsif op='blind' and aid='solver' then null;
 elsif op='compare' and aid='solver' and blind=(select count(*) from jsonb_object_keys(plan.tasks)) then null;
 elsif op='accept' and aid='moderator' and exists(select from course_studio.academic_log where space=s and course=c and revision=v and task=item and step='compare') then null;
 elsif op='reject' and aid in ('solver','moderator','approver') then null;
 else raise insufficient_privilege;end if;
 insert into course_studio.academic_log values(s,c,v,item,op,p_subject,evidence,citation) on conflict do nothing;
 if not found and not exists(select from course_studio.academic_log l where l.space=s and l.course=c and l.revision=v and l.task=item and l.step=op and l.actor=p_subject and l.evidence=trim(p_data->>'evidence') and l.citation=trim(p_data->>'citation')) then raise serialization_failure;end if;
 return jsonb_build_object('saved',true);
end $$;
revoke all on function public.omni_course_v1(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.omni_course_v1(uuid,uuid,text,jsonb) to service_role;
commit;
