-- Only brand reviewers can manage registrations. Service jobs have no user-facing execution grant.
create schema growth_listings;
--> statement-breakpoint
revoke all on schema growth_listings from public,anon,authenticated;
--> statement-breakpoint
create table growth_listings.jobs(
 id uuid primary key default gen_random_uuid(),
 tenant uuid not null, brand uuid not null references public.growth_studio_brands(id) on delete cascade,
 revision integer not null, host text not null, profile jsonb not null, mailbox text not null,
 state text not null default 'draft' check(state in ('draft','approved','sending','submitted','verification','review','published','stopped','uncertain')),
 automatic boolean not null default false, version integer not null default 1, approved_by uuid, expires timestamptz, receipt text,
 watch_start timestamptz, watch_end timestamptz, notified timestamptz,
 unique(tenant,brand,host)
);
--> statement-breakpoint
create unique index growth_directory_domain on growth_listings.jobs(tenant,host,(profile->>'domain'));
--> statement-breakpoint
create table growth_listings.events(
 job uuid references growth_listings.jobs(id) on delete cascade, version int, actor uuid, action text not null,
 at_time timestamptz default clock_timestamp(),primary key(job,version)
);
-- Populated only by platform operators after verifying the business domain, recipient and API contract.
--> statement-breakpoint
create table growth_listings.permits(
 tenant uuid, brand uuid, domain text, host text, mailbox text, until_at timestamptz not null,
 primary key(tenant,brand,domain,host,mailbox)
);
--> statement-breakpoint
alter table growth_listings.jobs enable row level security;
--> statement-breakpoint
alter table growth_listings.events enable row level security;
--> statement-breakpoint
alter table growth_listings.permits enable row level security;
--> statement-breakpoint
revoke all on all tables in schema growth_listings from public,anon,authenticated,service_role;

--> statement-breakpoint
create function public.growth_directory(_tenant uuid,_brand uuid,_revision int,_op text,_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); a jsonb; j growth_listings.jobs; h text; m text; p jsonb; dest text;
begin
 a:=public.growth_studio_access(_tenant,'omniqora');
 if uid is null or (a->>'allowed')::boolean is not true or (a->>'canReview')::boolean is not true
 or not exists(select 1 from public.growth_studio_brands where id=_brand and tenant_id=_tenant
 and product_key='omniqora' and revision=_revision) then raise exception 'Access or revision changed'; end if;
 if _op='owner' then return to_jsonb(exists(select from public.tenant_members where tenant_id=_tenant and user_id=uid and role::text='owner'));end if;
 if _op='list' then
 return coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'host',q.host,'state',q.state,
 'watchEnd',q.watch_end,'notified',q.notified,'automatic',q.automatic,'connected',exists(select 1 from growth_listings.permits m1
 where (m1.tenant,m1.brand,m1.host,m1.domain,m1.mailbox)=(q.tenant,q.brand,q.host,q.profile->>'domain',q.mailbox)
 and m1.until_at>clock_timestamp()),'profile',q.profile,'mailbox',q.mailbox,'version',q.version,'expires',q.expires,'receipt',q.receipt,
 'stale',q.revision<>_revision,'history',(select jsonb_agg(jsonb_build_object('action',e.action,'at',e.at_time) order by e.version)
 from growth_listings.events e where e.job=q.id)) order by q.host)
 from growth_listings.jobs q where q.tenant=_tenant and q.brand=_brand),'[]'::jsonb);
 end if;
 -- Validate each destination in this transaction. A duplicate or invalid field rolls back the batch.
 if _op='batch' then
   if jsonb_typeof(_data->'hosts') is distinct from 'array' or jsonb_array_length(_data->'hosts') not between 2 and 20
   then raise exception 'Select two to twenty destinations';end if;
   for h in select value from jsonb_array_elements_text(_data->'hosts') loop
     perform public.growth_directory(_tenant,_brand,_revision,'draft',(_data-'hosts')||jsonb_build_object('host',h));
   end loop;
   return jsonb_build_object('drafts',jsonb_array_length(_data->'hosts'));
 end if;
 if _op='draft' then
 h:=lower(btrim(_data->>'host')); m:=lower(btrim(_data->>'mailbox')); p:=_data->'profile';
 if _data-array['host','mailbox','profile']::text[]<>'{}'::jsonb or h is null or h!~'^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,24}$'
 or length(h)>180 or h like 'www.%' or jsonb_typeof(p) is distinct from 'object'
 or not (p ?& array['name','domain','phone','whatsapp','town','category','description'])
 or p-array['name','domain','phone','whatsapp','town','category','description']::text[] <> '{}'::jsonb
 or exists(select from jsonb_each(p) where jsonb_typeof(value)<>'string')
 or exists(select from jsonb_each_text(p) where value ~ '[[:cntrl:]]' or length(value)>case when key='description' then 650 else 120 end)
 or length(trim(p->>'name'))<2 or length(trim(p->>'category'))<2 or length(trim(p->>'description'))<30
 or (p->>'domain')!~'^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,24}$'
 or p->>'domain' like 'www.%' or p->>'phone' !~ '^\+?[0-9]{7,15}$' or p->>'whatsapp' !~ '^(\+?[0-9]{7,15})?$'
 or p->>'town' !~ '^[[:alpha:] .''-]{2,75}$'
 or (p->>'name'||' '||(p->>'town')||' '||(p->>'description')||' '||(p->>'category')) ~* '(@|\m[0-9]+[ ]+[[:alpha:] .''-]+[ ]+(street|road|avenue|lane|drive|close|place|st|rd)\M|[A-Z]{1,2}[0-9][A-Z0-9]? *[0-9][A-Z]{2}\M|\m(password|passcode|token|secret)\M)'
 or m is null or m !~ '^[a-z0-9_.+-]{1,64}@[a-z0-9.-]+$' or split_part(m,'@',2)<>p->>'domain'
 then raise exception 'Check listing fields'; end if;
 insert into growth_listings.jobs(tenant,brand,revision,host,profile,mailbox) values(_tenant,_brand,_revision,h,p,m) returning * into j;
 else
 select * into strict j from growth_listings.jobs where tenant=_tenant and brand=_brand and id=(_data->>'id')::uuid for update;
 if j.version is distinct from (_data->>'version')::int then raise exception 'Refresh listing'; end if;
 if _op='stop' and j.state not in ('published','stopped') then dest:='stopped';
 elsif j.revision<>_revision then raise exception 'Stale brand';
 elsif _op in ('watch','revoke') and j.state in ('approved','submitted','verification','review')
 and not j.automatic and j.mailbox='marketing@'||(j.profile->>'domain') and _data->'confirmed'='true'::jsonb then
 update growth_listings.jobs set watch_start=case when _op='watch' then clock_timestamp() end,
 watch_end=case when _op='watch' then clock_timestamp()+interval '24 hours' end,
 notified=null,version=version+1 where id=j.id returning * into j;
 insert into growth_listings.events(job,version,actor,action) values(j.id,j.version,uid,_op);
 return jsonb_build_object('id',j.id,'state',j.state);
 elsif _op='approve' and j.state='draft' and _data->'confirmed'='true'::jsonb then
 if _data->'automatic'='true'::jsonb and not exists(select from growth_listings.permits permit
 where (permit.tenant,permit.brand,permit.host,permit.domain,permit.mailbox)=(j.tenant,j.brand,j.host,j.profile->>'domain',j.mailbox)
 and permit.until_at>clock_timestamp()) then raise exception 'Connection unavailable';end if;
 dest:='approved';
 elsif _op='reported' and j.state in ('approved','uncertain','verification','submitted') and _data->'confirmed'='true'::jsonb
 then dest:='review';
 elsif _op='live' and j.state='review' and _data->'confirmed'='true'::jsonb
 and length(_data->>'url')<=400 and _data->>'url' ~ '^https://[a-z0-9.-]+/[A-Za-z0-9_./-]+$'
 and _data->>'url' not like '%..%'
 and (split_part(_data->>'url','/',3)=j.host or right(split_part(_data->>'url','/',3),length(j.host)+1)='.'||j.host) then dest:='published';
 else raise exception 'Action unavailable';end if;
 update growth_listings.jobs set state=dest,version=version+1,
 automatic=case when dest='approved' then coalesce(_data->'automatic'='true'::jsonb,false) else automatic end,
 approved_by=case when dest='approved' then uid else approved_by end,
 expires=case when dest='approved' then clock_timestamp()+interval '24 hours' else null end,
 watch_end=case when dest in ('stopped','published') then null else watch_end end,
 receipt=case when dest='published' then _data->>'url' else receipt end where id=j.id returning * into j;
 end if;
 insert into growth_listings.events(job,version,actor,action) values(j.id,j.version,uid,_op);
 return jsonb_build_object('id',j.id,'state',j.state);
end $$;
--> statement-breakpoint
revoke all on function public.growth_directory(uuid,uuid,int,text,jsonb) from public,anon;
--> statement-breakpoint
grant execute on function public.growth_directory(uuid,uuid,int,text,jsonb) to authenticated;

-- Only the trusted gateway can claim or acknowledge submissions. There is no arbitrary URL or mailbox reader.
--> statement-breakpoint
create function public.growth_directory_gateway(_tenant uuid,_host text,_op text,_job uuid default null,_version int default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j growth_listings.jobs; dest text;
begin
 select q.* into j from growth_listings.jobs q
 join growth_listings.permits p on (p.tenant,p.brand,p.host,p.domain,p.mailbox)=(q.tenant,q.brand,q.host,q.profile->>'domain',q.mailbox)
 join public.growth_studio_brands b on b.id=q.brand and b.tenant_id=q.tenant and b.product_key='omniqora' and b.revision=q.revision
 where q.automatic and q.tenant=_tenant and q.host=_host and p.until_at>clock_timestamp() and q.expires>clock_timestamp()
 and exists(select 1 from public.tenant_members where tenant_id=q.tenant and user_id=q.approved_by and role::text in ('owner','admin'))
 and (case when _op='claim' then q.state='approved' else q.id=_job and q.version=_version end)
 order by q.id limit 1 for update of q skip locked;
 if not found then return null;end if;
 dest:=case when _op='claim' then 'sending'
 when j.state='sending' and _op in ('uncertain','submitted','verification','review') then _op
 when j.state in ('submitted','verification') and _op='review' then 'review'
 when j.state='submitted' and _op='verification' then 'verification' end;
 if dest is null then return null;end if;
 update growth_listings.jobs set state=dest,version=version+1,
 expires=case when dest in ('review','uncertain') then null else expires end where id=j.id returning * into j;
 insert into growth_listings.events(job,version,action) values(j.id,j.version,'gateway.'||_op);
 return jsonb_build_object('id',j.id,'version',j.version,'state',dest)||
 case when _op='claim' then jsonb_build_object('profile',j.profile,'mailbox',j.mailbox,'expires',j.expires) else '{}'::jsonb end;
end $$;
--> statement-breakpoint
revoke all on function public.growth_directory_gateway(uuid,text,text,uuid,int) from public,anon,authenticated;
--> statement-breakpoint
grant execute on function public.growth_directory_gateway(uuid,text,text,uuid,int) to service_role;

-- One notification per consent window. Never attach a subject, body or verification link.
--> statement-breakpoint
create function public.growth_directory_notice(_tenant uuid,_brand uuid,_host text,_mailbox text,_received timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare j growth_listings.jobs;
begin
 update growth_listings.jobs q set notified=clock_timestamp(),version=q.version+1
 where (q.tenant,q.brand,q.host,q.mailbox)=(_tenant,_brand,_host,_mailbox)
 and q.notified is null and q.watch_end>clock_timestamp() and _received between q.watch_start and clock_timestamp()
 and q.state in ('approved','submitted','verification','review') and not q.automatic
 and exists(select from public.growth_studio_brands b where b.id=q.brand and b.tenant_id=q.tenant and b.revision=q.revision and b.product_key='omniqora')
 and exists(select from public.tenant_members where tenant_id=q.tenant and user_id=q.approved_by and role::text in ('owner','admin'))
 returning * into j;
 if not found then return false;end if;
 insert into growth_listings.events(job,version,action) values(j.id,j.version,'notification');
 return true;
end $$;
--> statement-breakpoint
revoke all on function public.growth_directory_notice(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
--> statement-breakpoint
grant execute on function public.growth_directory_notice(uuid,uuid,text,text,timestamptz) to service_role;
