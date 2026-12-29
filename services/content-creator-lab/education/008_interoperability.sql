-- Central DB after 007. No historical approval is backfilled.
begin;
set local lock_timeout='3s';
create table course_studio.interop_receipt(
 space uuid,course uuid,revision integer,
 profile text check(profile in ('scorm12','scorm2004','xapi','cmi5','qti','lrs')),
 artifact text not null check(artifact ~ '^[a-f0-9]{64}$'),
 package_hash text not null check(package_hash ~ '^[a-f0-9]{64}$'),
 evidence text not null check(evidence ~ '^[a-f0-9]{64}$'),
 inspector uuid not null, expires timestamptz not null check(isfinite(expires)),
 primary key(space,course,revision,profile),
 foreign key(space,course,revision) references course_studio.academic_plan
);
alter table course_studio.interop_receipt enable row level security;
revoke all on course_studio.interop_receipt from public,anon,authenticated,service_role;
create trigger immutable_interop before update or delete on course_studio.interop_receipt
 for each row execute function course_studio.freeze_academic();
create view course_studio.interop_ready with (security_barrier=true) as
 select p.space,p.course,p.revision from course_studio.academic_plan p
 join course_studio.interop_receipt i using(space,course,revision)
 join course_studio.members m on m.space=i.space and m.subject=i.inspector and m.permission='reviewer'
 where i.inspector=p.moderator and p.package_hash=i.package_hash
 and p.expires>statement_timestamp() and i.expires>statement_timestamp()
 group by p.space,p.course,p.revision having count(*)=6 and count(distinct i.artifact)=6;
revoke all on course_studio.interop_ready from public,anon,authenticated,service_role;
create or replace function course_studio.cleared(s uuid,c uuid,v int) returns boolean
 language sql stable security definer set search_path='' as $$
 select exists(select from course_studio.academic_clearance a join course_studio.interop_ready i using(space,course,revision)
 where a.space=s and a.course=c and a.revision=v)
$$;
create function course_studio.require_interop() returns trigger language plpgsql set search_path='' as $$
begin
 if not exists(select from course_studio.interop_ready where space=new.space and course=new.course and revision=new.revision)
 then raise insufficient_privilege; end if;
 return new;
end $$;
create trigger require_interoperability before insert on course_studio.releases for each row execute function course_studio.require_interop();
alter function public.omni_course_v1(uuid,uuid,text,jsonb) rename to omni_course_pre_interop;
alter function public.omni_course_pre_interop(uuid,uuid,text,jsonb) set schema course_studio;
revoke all on function course_studio.omni_course_pre_interop(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
create function public.omni_course_v1(p_space uuid,p_subject uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare out_data jsonb; ready boolean; translated text;
begin
 translated:=case p_action when 'interop_pending' then 'moderated_pending' when 'interop_ack' then 'moderated_ack'
 when 'interop_approve' then 'moderated_approve' when 'interop_live' then 'live'
 else p_action end;
 if p_action not in ('interop_pending','interop_ack','interop_approve','interop_live','list','save','read','review','review_step')
 then raise insufficient_privilege;end if;
 out_data:=course_studio.omni_course_pre_interop(p_space,p_subject,translated,p_data);
 if p_action='review' then
  select exists(select from course_studio.interop_ready where space=p_space and course=(p_data->>'id')::uuid and revision=(p_data->>'revision')::int) into ready;
  out_data:=out_data||jsonb_build_object('interop',ready);
 end if;
 return out_data;
end $$;
revoke all on function public.omni_course_v1(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.omni_course_v1(uuid,uuid,text,jsonb) to service_role;
commit;

