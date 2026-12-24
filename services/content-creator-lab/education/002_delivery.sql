-- Private per-space delivery credentials. Provision only after destination verification.
create table course_studio.delivery (
 space uuid primary key references course_studio.spaces(id),
 subject uuid not null,
 token text not null unique check (token ~ '^[0-9a-f]{64}$'),
 enabled boolean not null default false,
 foreign key(space,subject) references course_studio.members(space,subject)
);
alter table course_studio.delivery enable row level security;
revoke all on course_studio.delivery from public,anon,authenticated,service_role;
create function public.omni_delivery_v1(p_space uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('subject',d.subject,'token',d.token,'institution',s.institution)
 from course_studio.delivery d join course_studio.members m using(space,subject)
 join course_studio.spaces s on s.id=d.space
 where d.enabled and m.permission='connector' and d.space=p_space and s.enabled
 and public.omni_course_space_v1(s.institution)=p_space
$$;
revoke all on function public.omni_delivery_v1(uuid) from public,anon,authenticated;
grant execute on function public.omni_delivery_v1(uuid) to service_role;
