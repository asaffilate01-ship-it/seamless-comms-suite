-- Research only. No recipients, contact permissions or send jobs.
create table public.growth_searches (
 id uuid primary key default gen_random_uuid(),
 tenant uuid not null, brand uuid not null references public.growth_studio_brands(id) on delete cascade,
 campaign uuid not null references public.growth_studio_campaigns(id) on delete cascade,
 brand_rev int not null, campaign_rev int not null,
 site text not null check(site ~ '^https://[a-z0-9.-]{3,200}$'),
 segment text not null check(segment in ('hospitality','garages','fleet','venues','suppliers','custom')),
 sic text not null check(sic ~ '^[0-9]{5}$'),
 area text not null check(length(trim(area)) between 2 and 80),
 source text not null check(source='CH' or (source='FSA' and segment='hospitality')),
 state text not null default 'draft' check(state in ('draft','active','paused','complete')),
 author uuid not null, reviewer uuid, created timestamptz not null default now(),
 approved timestamptz, due timestamptz default now(), ticket uuid,
 page int not null default 0, fault text, last_run timestamptz
);
create index growth_search_due on public.growth_searches(due) where state='active';
create index growth_search_scope on public.growth_searches(tenant,brand,campaign);
create table public.growth_candidates (
 search_id uuid references public.growth_searches on delete cascade,
 ref text check(ref ~ '^[A-Z0-9]{1,16}$'), company text not null check(length(company) between 1 and 200),
 reason text not null check(length(reason) between 1 and 320),
 score int not null check(score between 0 and 100),
 stage text not null default 'new' check(stage in ('new','shortlist','dismiss')),
 found timestamptz not null default now(), primary key(search_id,ref)
);
create table public.growth_research_log (
 search_id uuid references public.growth_searches on delete cascade,
 actor uuid, action text not null, ref text, at_time timestamptz default now()
);
alter table public.growth_searches enable row level security;
alter table public.growth_candidates enable row level security;
alter table public.growth_research_log enable row level security;
revoke all on public.growth_searches, public.growth_candidates, public.growth_research_log
 from public, anon, authenticated, service_role;

create function public.growth_research(_tenant uuid,_brand uuid,_campaign uuid,_action text,_data jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
 a jsonb; b int; c int; s public.growth_searches; actor uuid := auth.uid();
begin
 a := public.growth_studio_access(_tenant,'omniqora');
 if actor is null or (a->>'allowed')::boolean is not true then raise insufficient_privilege; end if;
 select br.revision,ca.revision into strict b,c from public.growth_studio_brands br
 join public.growth_studio_campaigns ca on ca.brand_id=br.id and ca.tenant_id=br.tenant_id
 where br.tenant_id=_tenant and br.product_key='omniqora' and ca.product_key='omniqora'
 and br.id=_brand and ca.id=_campaign for share;
 if _action is distinct from 'list' then
   if (a->>'canReview')::boolean is not true then raise insufficient_privilege; end if;
   if (_data->>'brandRev')::int is distinct from b or (_data->>'campaignRev')::int is distinct from c
     then raise exception 'Refresh campaign'; end if;
   if _action='draft' then
     perform pg_advisory_xact_lock(hashtext(_campaign::text));
     if exists(select from public.growth_searches where tenant=_tenant and campaign=_campaign
       and brand_rev=b and campaign_rev=c and site=_data->>'site' and segment=_data->>'segment'
       and lower(area)=lower(trim(_data->>'area')) and source=_data->>'source'
       and (source='FSA' or sic=_data->>'sic') and state<>'complete') then
       _action := 'list';
     else
     insert into public.growth_searches(tenant,brand,campaign,brand_rev,campaign_rev,site,segment,sic,area,source,author)
     values(_tenant,_brand,_campaign,b,c,_data->>'site',_data->>'segment',_data->>'sic',trim(_data->>'area'),_data->>'source',actor)
     returning * into s;
     end if;
   else
     select * into strict s from public.growth_searches where tenant=_tenant and brand=_brand
       and campaign=_campaign and id=(_data->>'id')::uuid for update;
     if _action='approve' and s.state in ('draft','paused') and s.brand_rev=b and s.campaign_rev=c then
       update public.growth_searches set state='active',reviewer=actor,approved=now(),due=now(),fault=null where id=s.id;
     elsif _action='pause' and s.state='active' then
       update public.growth_searches set state='paused',ticket=null where id=s.id;
     elsif _action in ('shortlist','dismiss','new') then
       update public.growth_candidates set stage=_action where search_id=s.id and ref=_data->>'ref';
       if not found then raise exception 'Unknown result'; end if;
     else raise exception 'Invalid or outdated decision'; end if;
   end if;
   if s.id is not null then
     insert into public.growth_research_log values(s.id,actor,_action,left(_data->>'ref',16),now());
   end if;
 end if;
 return coalesce((select jsonb_agg(to_jsonb(p)-'ticket' || jsonb_build_object(
   'stale',p.brand_rev<>b or p.campaign_rev<>c,
   'results',coalesce((select jsonb_agg(r order by score desc,ref) from public.growth_candidates r where r.search_id=p.id),'[]'::jsonb))
   order by p.created desc)
   from public.growth_searches p where p.tenant=_tenant and p.brand=_brand and p.campaign=_campaign),'[]'::jsonb);
end $$;
revoke all on function public.growth_research(uuid,uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.growth_research(uuid,uuid,uuid,text,jsonb) to authenticated;

-- A bounded queue. Recheck current campaign and reviewer on both claim and completion.
create function public.growth_research_worker(_tenant uuid,_ticket uuid,_batch jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare s public.growth_searches; token uuid := gen_random_uuid(); outcome text;
begin
 select p.* into s from public.growth_searches p
 join public.growth_studio_brands b on b.id=p.brand and b.revision=p.brand_rev and b.tenant_id=p.tenant
 join public.growth_studio_campaigns c on c.id=p.campaign and c.revision=p.campaign_rev and c.brand_id=b.id
 join public.tenant_members m on m.tenant_id=p.tenant and m.user_id=p.reviewer and m.role::text in ('owner','admin')
 where p.tenant=_tenant and p.state='active' and
 case when _ticket is null then p.due<=now() else p.ticket=_ticket and p.due>now() end
 order by p.due limit 1 for update of p skip locked;
 if not found then return null; end if;
 if _ticket is null then
   update public.growth_searches set ticket=token,due=now()+interval '5 minutes' where id=s.id;
   return jsonb_build_object('ticket',token,'source',s.source,'area',s.area,'sic',s.sic,'page',s.page);
 end if;
 if _batch->>'fault' in ('configuration','provider') then
   outcome := _batch->>'fault';
   update public.growth_searches set ticket=null,fault=outcome,due=now()+interval '1 hour' where id=s.id;
 else
   if jsonb_typeof(_batch->'rows') is distinct from 'array' or jsonb_array_length(_batch->'rows')>25
     then raise exception 'Invalid batch'; end if;
   insert into public.growth_candidates(search_id,ref,company,reason,score)
     select s.id,ref,company,reason,score from jsonb_to_recordset(_batch->'rows')
       as x(ref text,company text,reason text,score int) on conflict do nothing;
   outcome := case when _batch->>'more'='true' and s.page<9 then 'active' else 'complete' end;
   update public.growth_searches set ticket=null,state=outcome,page=page+1,fault=null,
     last_run=now(),due=now()+interval '15 minutes' where id=s.id;
 end if;
 insert into public.growth_research_log values(s.id,null,outcome,null,now());
 return to_jsonb(outcome);
end $$;
revoke all on function public.growth_research_worker(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.growth_research_worker(uuid,uuid,jsonb) to service_role;
