-- Metadata only. No credentials, raw comments or customer names in this queue.
create table public.social_profiles (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null,
 kit uuid not null references public.creative_brand_kits(id),
 channel text not null check(channel in ('Facebook','Instagram','YouTube','TikTok','X','LinkedIn')),
 remote text not null check(remote ~ '^[A-Za-z0-9_.-]{2,100}$'),
 added_by uuid not null, added_at timestamptz not null default now(), disabled_at timestamptz
);
create unique index social_kit_network on public.social_profiles(tenant_id,kit,channel) where disabled_at is null;
create unique index social_profile_network on public.social_profiles(tenant_id,channel,remote) where disabled_at is null;
create table public.social_threads (
 profile uuid references public.social_profiles(id), ref text check(ref ~ '^[A-Za-z0-9_-]{3,96}$'),
 topic text not null check(topic in ('thanks','hello','escalate')),
 received timestamptz not null default now(), closed_at timestamptz, closed_by uuid,
 primary key(profile,ref)
);
alter table public.creative_social_review add column profile uuid references public.social_profiles(id);
create table public.social_dispatches(
 review_id uuid primary key references public.creative_social_review(id), operator_id uuid not null,
 reserved_at timestamptz not null default now(), receipt text check(receipt ~ '^[a-zA-Z0-9_-]{2,160}$'),
 delivered_at timestamptz
);
alter table public.social_profiles enable row level security;
alter table public.social_threads enable row level security;
alter table public.social_dispatches enable row level security;
revoke all on public.social_profiles, public.social_threads, public.social_dispatches from public,anon,authenticated,service_role;

create function public.social_pin() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if tg_op='INSERT' then
  select id into new.profile from public.social_profiles where tenant_id=new.tenant_id and kit=new.kit
   and channel=new.channel and disabled_at is null for share;
 elsif new.state='returned' and exists(select from public.social_dispatches where review_id=new.id) then
  raise exception 'Already reserved. Reconcile the provider receipt.';
 elsif new.state='approved' and new.profile is not null and not exists(select from public.social_profiles where id=new.profile and disabled_at is null) then
  raise exception 'Account changed. Resubmit.';
 end if;
 return new;
end $$;
revoke all on function public.social_pin() from public,anon;
create trigger social_pin before insert or update on public.creative_social_review for each row execute function public.social_pin();

create function public.social_ops(_tenant uuid,_action text,_input jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 actor uuid:=auth.uid(); role_name text; p public.social_profiles; r public.creative_social_review;
 thread_row public.social_threads; e jsonb; stats jsonb;
begin
 select role::text into role_name from public.tenant_members where tenant_id=_tenant and user_id=actor;
 if actor is null or coalesce(role_name,'') not in ('agent','owner','admin')
 or public.has_tenant_entitlement(_tenant,'omniqora.creative') is not true then raise insufficient_privilege; end if;
 if _action in ('register','disable','reserve','receipt') and role_name not in ('owner','admin') then raise insufficient_privilege; end if;
 if _action='register' then
  if not exists(select from public.creative_brand_kits where tenant_id=_tenant and id=(_input->>'kit')::uuid and status='approved')
    then raise insufficient_privilege; end if;
  insert into public.social_profiles(tenant_id,kit,channel,remote,added_by)
  values(_tenant,(_input->>'kit')::uuid,_input->>'channel',_input->>'remote',actor);
 elsif _action in ('disable','ingest','close') then
  select * into strict p from public.social_profiles where tenant_id=_tenant and id=(_input->>'profile')::uuid and disabled_at is null for update;
  if _action='disable' then
   update public.social_profiles set disabled_at=now() where id=p.id;
  elsif _action='close' then
   update public.social_threads set closed_at=now(),closed_by=actor where profile=p.id and ref=_input->>'ref' and closed_at is null;
  else
   if jsonb_typeof(_input->'events') is distinct from 'array' or jsonb_array_length(_input->'events')>100 then raise exception 'Invalid import'; end if;
   for e in select value from jsonb_array_elements(_input->'events') loop
    insert into public.social_threads(profile,ref,topic) values(p.id,e->>'ref',e->>'topic')
     on conflict(profile,ref) do update set topic='escalate' where social_threads.topic<>excluded.topic;
   end loop;
  end if;
 elsif _action='reserve' then
  select * into strict r from public.creative_social_review where id=(_input->>'id')::uuid and tenant_id=_tenant
    and state='approved' and reviewer=actor and day=(now() at time zone 'Europe/London')::date for update;
  select * into strict p from public.social_profiles where id=r.profile and tenant_id=_tenant and disabled_at is null
   and remote=_input->>'remote' and channel=_input->>'channel' for share;
  if r.snapshot is distinct from public.social_source(_tenant,r.brief)
    or r.caption is distinct from _input->>'caption' or r.kind is distinct from _input->>'kind'
    or (r.kind='post' and (r.cover is distinct from _input->>'cover' or r.video is distinct from _input->>'video'))
    then raise exception 'Review changed'; end if;
  if r.kind='reply' then
   select * into strict thread_row from public.social_threads where profile=p.id and ref=r.thread_ref
    and ref=_input->>'ref' and closed_at is null and topic<>'escalate' and topic=_input->>'topic' for update;
  end if;
  insert into public.social_dispatches(review_id,operator_id) values(r.id,actor);
  return jsonb_build_object('reserved',r.id);
 elsif _action='receipt' then
  update public.social_dispatches d set receipt=_input->>'receipt',delivered_at=now()
    from public.creative_social_review u where u.id=d.review_id and u.tenant_id=_tenant
     and d.review_id=(_input->>'id')::uuid and d.operator_id=actor and d.receipt is null and _input->>'receipt' is not null
     returning u.* into r;
  if not found then raise insufficient_privilege; end if;
  if r.kind='reply' then update public.social_threads set closed_at=now(),closed_by=actor where profile=r.profile and ref=r.thread_ref; end if;
  return jsonb_build_object('recorded',r.id);
 elsif _action is distinct from 'list' then raise exception 'Unknown operation'; end if;
 -- Reuse only exact copy approved on three distinct occasions under unchanged kit rules.
 select coalesce(jsonb_agg(z),'[]') into stats from (
  select distinct on (u.profile,t.topic) u.profile,t.topic,u.caption,count(*) as uses
  from public.creative_social_review u join public.social_threads t on t.profile=u.profile and t.ref=u.thread_ref
  join public.creative_brand_kits k on k.id=u.kit and k.tenant_id=u.tenant_id
  where u.tenant_id=_tenant and u.kind='reply' and u.state='approved' and t.topic<>'escalate'
    and u.snapshot->'kit'=to_jsonb(k) and u.reviewed_at>now()-interval '90 days'
    and ((t.topic='thanks' and u.caption='Thank you for taking the time to share that with us.') or (t.topic='hello' and u.caption='Hello! How can we help? Please keep personal details out of public comments.'))
  group by u.profile,t.topic,u.caption having count(distinct u.thread_ref)>=3 order by u.profile,t.topic,count(*) desc
 )z;
 return jsonb_build_object('suggestions',stats,'admin',role_name in ('owner','admin'),
 'profiles',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'kit',a.kit,'channel',a.channel,'remote',a.remote))
    from public.social_profiles a where tenant_id=_tenant and disabled_at is null),'[]'),
 'threads',coalesce((select jsonb_agg(z) from (select t.profile,t.ref,t.topic,t.received,
   (select state from public.creative_social_review u where u.tenant_id=_tenant and u.profile=t.profile and u.kind='reply'
     and u.thread_ref=t.ref and u.state<>'returned' limit 1) as state
   from public.social_threads t join public.social_profiles a on a.id=t.profile
   where a.tenant_id=_tenant and a.disabled_at is null and t.closed_at is null
   order by (t.topic='escalate') desc,t.received desc limit 200)z),'[]'),
 'dispatches',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'receipt',d.receipt)) from public.social_dispatches d
 join public.creative_social_review u on u.id=d.review_id where u.tenant_id=_tenant and u.day>=current_date-30),'[]'));
end $$;
revoke all on function public.social_ops(uuid,text,jsonb) from public,anon;
grant execute on function public.social_ops(uuid,text,jsonb) to authenticated;
