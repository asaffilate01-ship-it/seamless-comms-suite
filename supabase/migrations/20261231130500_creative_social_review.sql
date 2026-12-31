-- No publish privileges or delivery jobs. Store proof references, never inbox bodies.
create table public.creative_social_review (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null, kit uuid not null references public.creative_brand_kits(id),
 brief uuid not null references public.creative_briefs(id),
 author uuid not null, reviewer uuid, created_at timestamptz not null default now(),
 reviewed_at timestamptz, day date not null,
 channel text not null check(channel in ('Facebook','Instagram','TikTok','YouTube','X','LinkedIn')),
 kind text not null check(kind in ('post','reply')),
 thread_ref text not null default '' check(length(thread_ref)<=96),
 caption text not null check(length(trim(caption)) between 3 and 2200),
 cover text, video text, snapshot jsonb not null,
 state text not null default 'pending' check(state in ('pending','approved','returned')),
 reason text, check (reviewer is distinct from author),
 check (kind='reply' or (cover is not null and video is not null and cover ~ '^[a-f0-9]{64}$' and video ~ '^[a-f0-9]{64}$'))
);
create unique index creative_daily_post on public.creative_social_review(tenant_id,kit,day,channel)
 where kind='post' and state<>'returned';
create unique index creative_unique_reply on public.creative_social_review(tenant_id,kit,channel,thread_ref)
 where kind='reply' and state<>'returned';
create index creative_pending on public.creative_social_review(tenant_id,day,state);
alter table public.creative_social_review enable row level security;
revoke all on public.creative_social_review from public,anon,authenticated,service_role;

-- The current source must still be an approved kit and ready social brief.
create function public.social_source(_tenant uuid,_brief uuid) returns jsonb
language sql stable security invoker set search_path=public,pg_temp as $$
 select jsonb_build_object('kit',to_jsonb(k),'brief',to_jsonb(b))
 from public.creative_briefs b join public.creative_brand_kits k on k.id=b.brand_kit_id
 where b.id=_brief and b.tenant_id=_tenant and k.tenant_id=_tenant
 and b.product_key is not distinct from k.product_key
 and b.status='ready' and k.status='approved' and 'social'=any(b.channels)
$$;
revoke all on function public.social_source(uuid,uuid) from public,anon,authenticated;

create function public.social_desk(_tenant uuid,_day date,_action text,_payload jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 actor uuid:=auth.uid(); member_role text; src jsonb; item jsonb;
 kind_ text; body text; entry public.creative_social_review;
 kit_id uuid; brief_id uuid; decision text; code text;
 today date:=(now() at time zone 'Europe/London')::date;
begin
 select role::text into member_role from public.tenant_members where tenant_id=_tenant and user_id=actor;
 if actor is null or coalesce(member_role,'') not in ('owner','admin','agent')
 or public.has_tenant_entitlement(_tenant,'omniqora.creative') is not true then
 raise insufficient_privilege; end if;
 if _day is null or _day not between today-30 and today+31 then raise exception 'Choose a date in range'; end if;
 if _action='submit' then
  if _day<today or jsonb_typeof(_payload->'items') is distinct from 'array'
    or jsonb_array_length(_payload->'items') not between 1 and 6 then raise exception 'Check schedule'; end if;
  brief_id:=(_payload->>'brief')::uuid;
  src:=public.social_source(_tenant,brief_id);
  if src is null then raise exception 'Use a ready social brief and approved kit'; end if;
  kit_id:=(src#>>'{kit,id}')::uuid;
  kind_:=_payload->>'kind';
  if kind_='reply' and (coalesce(_payload->>'ref','') !~ '^[a-zA-Z0-9_-]{3,96}$' or jsonb_array_length(_payload->'items')<>1) then raise exception 'One opaque comment reference required'; end if;
  for item in select value from jsonb_array_elements(_payload->'items') loop
   body:=trim(item->>'caption');
   if (item->>'channel'='X' and length(body)>280)
    or body ~* '(guaranteed|risk.free|100%|password|one.time.code|bank details|[[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,}|[0-9]{7,})'
    or body ~ '[[:cntrl:]]' and replace(body,chr(10),'') ~ '[[:cntrl:]]'
    or exists(select from jsonb_array_elements_text(coalesce(nullif(src#>'{kit,banned_terms}','null'),'[]')) t where trim(t)<>'' and strpos(lower(body),lower(trim(t)))>0)
    or exists(select from jsonb_array_elements_text(coalesce(nullif(src#>'{kit,required_disclaimers}','null'),'[]')) t where strpos(body,trim(t))=0)
    then raise exception 'Check copy, brand rules and disclosure'; end if;
   if kind_='reply' and body ~* '(https?://|www[.]|refund|compensation|legal advice|payment|diagnos|investigation|liability|credit card|send me|phone number|address)' then raise exception 'Escalate sensitive reply'; end if;
   insert into public.creative_social_review(tenant_id,kit,brief,author,day,channel,kind,thread_ref,caption,cover,video,snapshot)
    values(_tenant,kit_id,brief_id,actor,_day,item->>'channel',kind_,case when kind_='reply' then _payload->>'ref' else '' end,body,
    case when kind_='post' then _payload->>'cover' end,case when kind_='post' then _payload->>'video' end,src);
  end loop;
 elsif _action in ('approve','return') then
  if member_role not in ('owner','admin') then raise insufficient_privilege; end if;
  if jsonb_typeof(_payload->'ids') is distinct from 'array' or jsonb_array_length(_payload->'ids') not between 1 and 6 then raise exception 'Select review items'; end if;
  for code in select value from jsonb_array_elements_text(_payload->'ids') order by value loop
   select * into strict entry from public.creative_social_review where id=code::uuid and tenant_id=_tenant and day=_day for update;
   if entry.author=actor or entry.state<>'pending' then raise insufficient_privilege; end if;
   if _action='approve' then
    if _day<today or entry.snapshot is distinct from public.social_source(_tenant,entry.brief)
     or (_payload->>'rightsChecked') is distinct from 'true'
     or (entry.kind='post' and (entry.cover is distinct from _payload->>'cover' or entry.video is distinct from _payload->>'video'))
     or (entry.kind='reply' and jsonb_array_length(_payload->'ids')<>1)
     then raise exception 'Recheck source, media or rights'; end if;
    decision:='approved';
   else
    if length(trim(coalesce(_payload->>'reason','')))<3 then raise exception 'Add feedback'; end if;
    decision:='returned';
   end if;
   update public.creative_social_review set state=decision,reviewer=actor,reviewed_at=now(),
   reason=case when decision='returned' then left(_payload->>'reason',300) end where id=entry.id;
  end loop;
 elsif _action='withdraw' then
  update public.creative_social_review set state='returned',reason='Withdrawn for revision'
  where tenant_id=_tenant and day=_day and id=(_payload->>'id')::uuid and state<>'returned'
    and (author=actor or member_role in ('owner','admin'));
  if not found then raise insufficient_privilege; end if;
 elsif _action is distinct from 'list' then raise exception 'Unknown action'; end if;
 return jsonb_build_object('reviewer',member_role in ('owner','admin'),
 'alerts',coalesce((select jsonb_agg(d order by d.day) from
   (select day,count(*) as waiting from public.creative_social_review where tenant_id=_tenant
    and state='pending' and author<>actor and member_role in ('owner','admin') and day between today-30 and today+31 group by day)d),'[]'),
 'items',coalesce((select jsonb_agg((to_jsonb(r)-'snapshot'-'author'-'reviewer')||
   jsonb_build_object('mine',r.author=actor,'brand',r.snapshot#>>'{kit,name}',
   'stale',r.snapshot is distinct from public.social_source(_tenant,r.brief)) order by created_at desc,channel)
   from public.creative_social_review r where tenant_id=_tenant and day=_day),'[]'));
end $$;
revoke all on function public.social_desk(uuid,date,text,jsonb) from public,anon;
grant execute on function public.social_desk(uuid,date,text,jsonb) to authenticated;
