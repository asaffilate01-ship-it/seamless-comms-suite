begin;
-- No direct device or editorial table access. Every transition is scoped in an RPC.
create table public.oq_displays (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null,
 label text not null check(length(trim(label)) between 1 and 70),
 audience text not null check(length(trim(audience)) between 1 and 70),
 code_hash bytea unique, expires timestamptz, credential bytea unique,
 last_seen timestamptz, revoked_at timestamptz, created_by uuid not null,
 created_at timestamptz not null default now(), unique(tenant_id,id)
);
create table public.oq_bulletins (
 id uuid primary key default gen_random_uuid(),tenant_id uuid not null,
 audience text not null check(length(trim(audience)) between 1 and 70),
 title text not null check(length(trim(title)) between 1 and 70),
 body text not null check(length(trim(body)) between 1 and 220),
 theme text not null check(theme in ('indigo','forest','ember')),
 priority boolean not null default false, starts timestamptz not null, ends timestamptz not null,
 author uuid not null, approved_by uuid, withdrawn_by uuid,
 asset_id uuid,asset_uri text,
 day_start time,day_end time,zone text not null default 'UTC',
 check((day_start is null and day_end is null) or (day_start is not null and day_end is not null and day_start<day_end)),
 origin text not null default 'operator', request_id uuid not null,
 created_at timestamptz not null default now(),approved_at timestamptz,withdrawn_at timestamptz,
 check(approved_by is distinct from author), check(ends>starts and ends<=starts+interval '90 days'),
 unique(tenant_id,request_id),unique(tenant_id,id)
);
create table public.oq_screen_receipts(
 tenant_id uuid not null, device uuid not null, bulletin uuid not null,
 last_render timestamptz not null default now(), primary key(tenant_id,device,bulletin),
 foreign key(tenant_id,device) references public.oq_displays(tenant_id,id),
 foreign key(tenant_id,bulletin) references public.oq_bulletins(tenant_id,id)
);
create index oq_bulletin_window on public.oq_bulletins(tenant_id,audience,ends) where withdrawn_by is null;
alter table public.oq_displays enable row level security;
alter table public.oq_bulletins enable row level security;
alter table public.oq_screen_receipts enable row level security;
revoke all on public.oq_displays,public.oq_bulletins,public.oq_screen_receipts from public,anon,authenticated;

-- Asset rights remain in Creative Studio. Only reviewed public files in this tenant's folder qualify.
create view public.oq_public_art with (security_invoker=true) as
 select id,tenant_id,uri,asset_type from public.creative_assets
 where channel='screens' and status='approved'
 and asset_type in ('image','video')
 and uri ~ ('^https://[a-z0-9]+[.]supabase[.]co/storage/v1/object/public/screens-public/'||tenant_id::text||'/[A-Za-z0-9_-]+[.](png|jpg|jpeg|webp|mp4|webm)$');
revoke all on public.oq_public_art from public,anon,authenticated;

create function public.oq_screens(t uuid,action text,p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); r text; k text; target uuid; a text:=trim(p->>'audience');
begin
 select role::text into r from public.tenant_members where user_id=u and tenant_id=t;
 if u is null or r is null or r not in ('owner','admin','agent') then raise exception 'Screen access denied'; end if;
 if action='read' then
 return jsonb_build_object('role',r,'user',u,
 'art',coalesce((select jsonb_agg(jsonb_build_object('id',id,'uri',uri,'kind',asset_type)) from public.oq_public_art where tenant_id=t),'[]'::jsonb),
 'history',coalesce((select jsonb_agg(to_jsonb(h)) from (select b.title,b.audience,b.ends,b.withdrawn_at,
 (select count(*) from public.oq_screen_receipts where tenant_id=t and bulletin=b.id) as renders
 from public.oq_bulletins b where tenant_id=t and (withdrawn_at is not null or ends<=now()) order by coalesce(withdrawn_at,ends) desc limit 50) h),'[]'::jsonb),
 'devices',coalesce((select jsonb_agg(jsonb_build_object('id',id,'label',label,'audience',audience,
 'paired',credential is not null,'expires',expires,'seen',last_seen) order by created_at desc)
 from public.oq_displays where tenant_id=t and revoked_at is null),'[]'::jsonb),
 'posts',coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at desc) from
 (select b.id,b.title,b.body,b.audience,b.starts,b.ends,b.priority,b.theme,b.asset_uri as media,b.day_start,b.day_end,b.zone,b.origin,b.author,b.approved_by,b.created_at,
 (select count(*) from public.oq_screen_receipts where bulletin=b.id and tenant_id=t) as renders,
 (select max(last_render) from public.oq_screen_receipts where bulletin=b.id and tenant_id=t) as latest
 from public.oq_bulletins b where b.tenant_id=t and b.withdrawn_by is null and b.ends>now()
 order by b.created_at desc) s),'[]'::jsonb));
 elsif action='draft' then
 if not exists(select 1 from public.oq_displays where tenant_id=t and audience=a and revoked_at is null) then raise exception 'Choose an existing audience'; end if;
 if (p->>'ends')::timestamptz<=now() then raise exception 'Choose a future expiry'; end if;
 if coalesce((p->>'priority')::boolean,false) and r not in ('owner','admin') then raise exception 'Priority requires an administrator'; end if;
 if nullif(p->>'asset','') is not null and not exists(select 1 from public.oq_public_art where tenant_id=t and id=(p->>'asset')::uuid) then raise exception 'Image or video unavailable'; end if;
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=coalesce(p->>'zone','UTC')) then raise exception 'Invalid time zone'; end if;
 insert into public.oq_bulletins(tenant_id,audience,title,body,theme,priority,starts,ends,author,request_id,asset_id,asset_uri,day_start,day_end,zone)
 values(t,a,trim(p->>'title'),trim(p->>'body'),p->>'theme',coalesce((p->>'priority')::boolean,false),
 (p->>'starts')::timestamptz,(p->>'ends')::timestamptz,u,(p->>'request')::uuid,
 nullif(p->>'asset','')::uuid,(select uri from public.oq_public_art where tenant_id=t and id=nullif(p->>'asset','')::uuid),
 nullif(p->>'day_start','')::time,nullif(p->>'day_end','')::time,coalesce(p->>'zone','UTC'))
 on conflict(tenant_id,request_id) do nothing;
 return jsonb_build_object('saved',found);
 end if;
 if r not in ('owner','admin') then raise exception 'Screen administrator required'; end if;
 target:=(p->>'id')::uuid;
 if action='register' then
 k:=upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
 insert into public.oq_displays(tenant_id,label,audience,code_hash,expires,created_by)
 values(t,trim(p->>'label'),a,sha256(convert_to(k,'UTF8')),now()+interval '10 minutes',u);
 return jsonb_build_object('code',k);
 elsif action='revoke' then
 update public.oq_displays set revoked_at=now(),credential=null,code_hash=null where tenant_id=t and id=target and revoked_at is null;
 elsif action='approve' then
 update public.oq_bulletins set approved_by=u,approved_at=now() where tenant_id=t and id=target and author<>u and approved_by is null and withdrawn_by is null and ends>now();
 elsif action='withdraw' then
 update public.oq_bulletins set withdrawn_by=u,withdrawn_at=now() where tenant_id=t and id=target and withdrawn_by is null;
 else raise exception 'Unknown action';
 end if;
 if not found then raise exception 'Unavailable or already decided. A second administrator must approve.'; end if;
 return '{"ok":true}'::jsonb;
end $$;

create function public.oq_player(secret text, code text default null, rendered uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare d public.oq_displays; items jsonb;
begin
 if secret is null or secret !~ '^[a-f0-9]{64}$' then raise exception 'Invalid device'; end if;
 if code is not null then
 update public.oq_displays set credential=sha256(convert_to(secret,'UTF8')),code_hash=null,last_seen=now()
 where code_hash=sha256(convert_to(upper(trim(code)),'UTF8')) and expires>now() and revoked_at is null and credential is null returning * into d;
 else
 update public.oq_displays set last_seen=now() where credential=sha256(convert_to(secret,'UTF8')) and revoked_at is null returning * into d;
 end if;
 if d.id is null then return '{"denied":true}'::jsonb; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'body',body,'theme',theme,'media',asset_uri,'priority',priority,'starts',starts,'ends',case when day_end is null then ends else least(ends,(((now() at time zone zone)::date+day_end) at time zone zone)) end) order by priority desc,created_at desc,id),'[]'::jsonb) into items
 from public.oq_bulletins where tenant_id=d.tenant_id and audience=d.audience and approved_by is not null and withdrawn_by is null and starts<=now() and ends>now()
 and (day_start is null or ((now() at time zone zone)::time>=day_start and (now() at time zone zone)::time<day_end))
 and (asset_id is null or exists(select 1 from public.oq_public_art art where art.tenant_id=d.tenant_id and art.id=asset_id and art.uri=asset_uri));
 if rendered is not null and items @> jsonb_build_array(jsonb_build_object('id',rendered)) then
 insert into public.oq_screen_receipts(tenant_id,device,bulletin) values(d.tenant_id,d.id,rendered)
 on conflict(tenant_id,device,bulletin) do update set last_render=now();
 end if;
 return jsonb_build_object('items',items,'generatedAt',now());
end $$;
revoke all on function public.oq_screens(uuid,text,jsonb), public.oq_player(text,text,uuid) from public,anon,authenticated;
grant execute on function public.oq_screens(uuid,text,jsonb) to authenticated;
grant execute on function public.oq_player(text,text,uuid) to anon,authenticated;
commit;
