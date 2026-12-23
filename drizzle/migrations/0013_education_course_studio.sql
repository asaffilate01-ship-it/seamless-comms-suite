-- Apply once in Omniqora after review. No demo bindings, public grants or data seeds.
create schema course_studio;
revoke all on schema course_studio from public,anon,authenticated;
create table course_studio.spaces (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.tenants(id),
 institution text not null check (institution in ('unipathway','skillfinch','aldermere','traindirekt','quantminster','stemcoach','aviation','dispatchdeck')),
 product_key text not null,
 foreign key(tenant_id,product_key) references public.tenant_products(tenant_id,product_key),
 enabled boolean not null default false,
 unique(tenant_id,institution)
);
create table course_studio.members (
 space uuid references course_studio.spaces(id), subject uuid not null,
 permission text not null check(permission in ('author','reviewer','connector')),
 primary key(space,subject)
);
create table course_studio.revisions (
 space uuid references course_studio.spaces(id), course uuid not null,
 revision integer not null check(revision>0), author uuid not null,
 staff jsonb not null check(jsonb_typeof(staff)='object' and octet_length(staff::text)<=12000000),
 created_at timestamptz not null default now(),primary key(space,course,revision)
);
create table course_studio.releases (
 event_id uuid primary key default gen_random_uuid(), space uuid not null, course uuid not null,
 revision integer not null, reviewer uuid not null, reviewed_at timestamptz not null default now(),
 unique(space,course,revision), foreign key(space,course,revision) references course_studio.revisions
);
create table course_studio.receipts (
 event_id uuid references course_studio.releases(event_id), recipient uuid not null,
 received_at timestamptz not null default now(), primary key(event_id,recipient)
);
alter table course_studio.spaces enable row level security;
alter table course_studio.members enable row level security;
alter table course_studio.revisions enable row level security;
alter table course_studio.releases enable row level security;
alter table course_studio.receipts enable row level security;
revoke all on all tables in schema course_studio from public,anon,authenticated;
-- Calls are restricted to an Omniqora backend with a separately authenticated principal.
create function public.omni_course_v1(p_space uuid,p_subject uuid,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 perm text; org text; current_row course_studio.revisions%rowtype;
 cid uuid; rev integer; eid uuid; result jsonb;
begin
 select m.permission,s.institution into perm,org from course_studio.members m
 join course_studio.spaces s on s.id=m.space join public.tenants t on t.id=s.tenant_id
 join public.tenant_products p on p.tenant_id=s.tenant_id and p.product_key=s.product_key
 where s.id=p_space and s.institution=p_data->>'institution' and p.status='active' and m.subject=p_subject and s.enabled and t.status='active'
 and t.slug <> 'demo-beauty-muenchen' for share of m,s,t,p;
 if perm is null then raise exception 'No course access' using errcode='42501';end if;
 if p_action='list' and perm in ('author','reviewer') then
  select coalesce(jsonb_agg(jsonb_build_object('id',course,'revision',revision,'title',staff->>'title') order by created_at desc),'[]') into result
  from (select distinct on(course) * from course_studio.revisions where space=p_space and (author=p_subject or perm='reviewer') order by course,revision desc) q;
  return result;
 end if;
 if p_action='pending' and perm='connector' then
  select coalesce(jsonb_agg(jsonb_build_object('id',event_id,'course',course,'revision',revision,'institution',org,'content',payload) order by reviewed_at,event_id),'[]') into result
  from (select e.*, r.staff->'learner' as payload from course_studio.releases e
    join course_studio.revisions r using(space,course,revision)
    where e.space=p_space and not exists(select 1 from course_studio.receipts a where a.event_id=e.event_id and a.recipient=p_subject)
    and not exists(select 1 from course_studio.releases newer where newer.space=e.space and newer.course=e.course and newer.revision>e.revision)
    order by e.reviewed_at,e.event_id limit 1) q;
  return result;
 end if;
 if p_action='ack' and perm='connector' then
  select event_id into eid from course_studio.releases where space=p_space and event_id=(p_data->>'event')::uuid;
  if eid is null then raise exception 'Unknown event';end if;
  insert into course_studio.receipts(event_id,recipient) values(eid,p_subject) on conflict do nothing;
  return jsonb_build_object('id',eid);
 end if;
 cid:=(p_data->>'id')::uuid;
 rev:=(p_data->>'revision')::integer;
 if cid is null or rev is null then raise exception 'Expected course and revision';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_space::text||cid::text,0));
 select * into current_row from course_studio.revisions where space=p_space and course=cid order by revision desc limit 1;
 if perm='connector' or (perm='author' and current_row.author is not null and current_row.author<>p_subject) then raise exception 'No course access' using errcode='42501';end if;
 if p_action='read' and current_row.revision is not null then return jsonb_build_object('revision',current_row.revision,'draft',current_row.staff->'draft');end if;
 if coalesce(current_row.revision,0)<>rev then raise exception 'Stale revision' using errcode='40001';end if;
 if p_action='save' and perm='author' then
  if (p_data->'draft'->>'code') is distinct from (org||'-01') or jsonb_typeof(p_data->'learner') is distinct from 'object' then raise exception 'Wrong institution or payload';end if;
  insert into course_studio.revisions(space,course,revision,author,staff) values(p_space,cid,rev+1,p_subject,jsonb_build_object('title',p_data->'draft'->>'title','draft',p_data->'draft','learner',p_data->'learner'));
  return jsonb_build_object('id',cid,'revision',rev+1);
 end if;
 if p_action='approve' and perm='reviewer' and current_row.author<>p_subject then
  insert into course_studio.releases(space,course,revision,reviewer) values(p_space,cid,rev,p_subject) on conflict do nothing;
  select event_id into eid from course_studio.releases where space=p_space and course=cid and revision=rev;
  return jsonb_build_object('id',eid);
 end if;
 raise exception 'Operation denied' using errcode='42501';
end $$;
revoke all on function public.omni_course_v1(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.omni_course_v1(uuid,uuid,text,jsonb) to service_role;

-- iTech Education: separate organisation and tenant, omniqora product only, eight private course spaces.
with o as (
 insert into public.organisations(name,slug,country_code,billing_currency)
 values('iTech Education','itech-education','GB','GBP') returning id
), t as (
 insert into public.tenants(name,slug,organisation_id,country_code,currency,timezone,status)
 select 'iTech Education','itech-education',o.id,'GB','GBP','Europe/London','active' from o returning id
), p as (
 insert into public.tenant_products(tenant_id,product_key,status,launch_status,activated_at)
 select t.id,'omniqora','active','draft',now() from t returning tenant_id,product_key
)
insert into course_studio.spaces(tenant_id,institution,product_key,enabled)
select p.tenant_id,i.institution,p.product_key,true from p
cross join (values('unipathway'),('skillfinch'),('aldermere'),('traindirekt'),('quantminster'),('stemcoach'),('aviation'),('dispatchdeck')) i(institution);
create function public.omni_course_space_v1(p_institution text) returns uuid
language sql stable security definer set search_path='' as $$
 select s.id from course_studio.spaces s
 join public.tenants t on t.id=s.tenant_id
 join public.tenant_products p on p.tenant_id=s.tenant_id and p.product_key=s.product_key
 where s.institution=p_institution and s.enabled and s.product_key='omniqora'
 and p.status='active' and t.status='active' and t.slug='itech-education'
$$;
revoke all on function public.omni_course_space_v1(text) from public,anon,authenticated;
grant execute on function public.omni_course_space_v1(text) to service_role;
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
