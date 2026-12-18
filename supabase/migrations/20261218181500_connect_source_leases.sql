begin;
-- Credentials alone never grant a service. Use the Factory product key and external workspace together.
create function public.connect_authorised(p_tenant uuid,p_product text,p_external text,p_capability text)
returns boolean language sql stable set search_path=public,pg_temp as $$
 select exists(
   select 1 from public.tenant_services s
   join public.tenant_products p on p.tenant_id=s.tenant_id and p.status='active'
   join public.product_connections b on b.tenant_id=p.tenant_id and b.product_key=p.product_key
   where s.tenant_id=p_tenant and s.service_key='omniqora.connect'
    and (s.status='active' or (s.status='trial' and s.valid_until is not null))
    and s.valid_from<=now() and (s.valid_until is null or s.valid_until>now())
    and p.product_key=case p_product when 'unipathways' then 'unipathway'
      when 'motoresq' then 'all-road-aid' when 'epos' then 'dishbee' else p_product end
    and (p.product_key=p_product or b.metadata->>'connectProduct'=p_product)
    and b.external_tenant_id=p_external
    and b.status='connected' and b.last_verified_at is not null and b.last_verified_at<=now()
    and p_capability=any(b.capabilities)
 );
$$;
revoke all on function public.connect_authorised from public,anon,authenticated;
grant execute on function public.connect_authorised to service_role;

-- Authoritative count of reserved product sends. No monetary transactions.
create table public.connect_daily_usage(
 tenant_id uuid references public.tenants on delete cascade, product_key text,
 external_tenant_id text, usage_day date, attempts integer not null check(attempts>0),
 primary key(tenant_id,product_key,external_tenant_id,usage_day)
);
alter table public.connect_daily_usage enable row level security;
revoke all on public.connect_daily_usage from public,anon,authenticated;
grant all on public.connect_daily_usage to service_role;
create function public.connect_meter() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare ev public.communication_events%rowtype; ceiling integer;
begin
 if new.connect_event_id is null then return new; end if;
 select * into strict ev from public.communication_events where tenant_id=new.tenant_id and id=new.connect_event_id;
 if not public.connect_authorised(ev.tenant_id,ev.product_key,ev.external_tenant_id,'communication_event')
 then raise exception 'Inactive Connect product'; end if;
 select case when config->>'dailySendLimit' ~ '^[1-9][0-9]{0,5}$' then (config->>'dailySendLimit')::int end
 into ceiling from public.tenant_services where tenant_id=new.tenant_id and service_key='omniqora.connect';
 if ceiling is null then raise exception 'Missing daily allowance'; end if;
 insert into public.connect_daily_usage as d values(ev.tenant_id,ev.product_key,ev.external_tenant_id,(now() at time zone 'UTC')::date,1)
 on conflict(tenant_id,product_key,external_tenant_id,usage_day)
 do update set attempts=d.attempts+1 where d.attempts<ceiling;
 if not found then raise exception 'Daily allowance exhausted'; end if;
 return new;
end $$;
create trigger connect_meter before insert on public.messages for each row execute function public.connect_meter();

-- Lease identifiers are capabilities. They are never exposed through member queries.
create table public.connect_claims(
 event_id uuid primary key references public.communication_events on delete cascade,
 token uuid not null default gen_random_uuid(), consumer text not null,
 expires_at timestamptz not null
);
alter table public.connect_claims enable row level security;
revoke all on public.connect_claims from public, anon, authenticated;
grant all on public.connect_claims to service_role;

create function public.connect_consume(p_tenant uuid,p_product text,p_external text,p_scope text,
 p_consumer text,p_action text,p_event uuid,p_token uuid) returns jsonb
language plpgsql set search_path=public,pg_temp as $$
declare e public.communication_events%rowtype; lease public.connect_claims%rowtype;
begin
 if not public.connect_authorised(p_tenant,p_product,p_external,'connect.inbox') or p_product='nafsi' or p_action not in ('claim','ack','retry') or nullif(p_consumer,'') is null
 then raise exception 'Unsupported worker'; end if;
 if p_action='claim' then
   select ev.* into e from public.communication_events ev
    join public.whatsapp_channels ch on ch.id::text=ev.metadata->>'channelId'
     and ch.tenant_id=ev.tenant_id and ch.product_key=ev.product_key
     and ch.external_tenant_id=ev.external_tenant_id and coalesce(ch.scope_id,ch.external_tenant_id)=ev.scope_id
     and ch.ai_enabled and ch.inbound_enabled
    join public.conversations t on t.id::text=ev.metadata->>'conversationId' and t.channel_id=ch.id
     and t.tenant_id=ev.tenant_id and t.assignee is null and t.status='open'
    join public.connect_permissions cp on cp.channel_id=ch.id and cp.contact_id=t.contact_id and not cp.stopped
    left join public.connect_claims l on l.event_id=ev.id
    where ev.tenant_id=p_tenant and ev.product_key=p_product and ev.external_tenant_id=p_external
     and ev.scope_id=p_scope and ev.direction='connect_to_source' and ev.event_type='whatsapp.inbound'
     and ev.available_at<=now() and ev.created_at>now()-interval '24 hours'
     and (ev.status='queued' or (ev.status='processing' and l.expires_at<=now()))
    order by ev.created_at,ev.id limit 1 for update of ev,t skip locked;
   if not found then return null; end if;
   if e.attempts>=5 then
     update public.communication_events set status='failed',last_error='Lease attempts exhausted',updated_at=now() where id=e.id;
     delete from public.connect_claims where event_id=e.id;
     return null;
   end if;
   insert into public.connect_claims(event_id,consumer,expires_at)
    values(e.id,p_consumer,now()+interval '90 seconds')
    on conflict(event_id) do update set token=gen_random_uuid(),consumer=p_consumer,expires_at=excluded.expires_at
    returning * into lease;
   update public.communication_events set status='processing',claimed_at=now(),attempts=attempts+1,
    updated_at=now() where id=e.id;
   return jsonb_build_object('id',e.id,'lease',lease.token,'expiresAt',lease.expires_at,
    'conversation',e.metadata->>'conversationId','type',e.message->>'type','body',e.message->>'body');
 end if;
 select ev.* into e from public.communication_events ev join public.connect_claims l on ev.id=l.event_id
  where ev.id=p_event and ev.tenant_id=p_tenant and ev.product_key=p_product and ev.external_tenant_id=p_external
   and ev.scope_id=p_scope and ev.direction='connect_to_source' and ev.event_type='whatsapp.inbound'
   and ev.status='processing' and l.token=p_token and l.consumer=p_consumer and l.expires_at>now()
  for update of ev,l;
 if not found then raise exception 'Lease unavailable'; end if;
 delete from public.connect_claims where event_id=e.id;
 update public.communication_events set status=case when p_action='ack' then 'delivered'
   when attempts>=5 then 'failed' else 'queued' end,
   available_at=now()+interval '15 seconds'*power(2,attempts-1),
   last_error=case when p_action='retry' then 'Consumer requested retry' end,
   updated_at=now() where id=e.id returning * into e;
 return jsonb_build_object('id',e.id,'status',e.status);
end $$;
revoke all on function public.connect_consume from public,anon,authenticated;
grant execute on function public.connect_consume to service_role;

-- Aggregates expose no recipient, transcript, credential, or attempt identifier.
create function public.connect_usage(p_tenant uuid) returns table(
 product text,scope text,source text,activity text,state text,units bigint,oldest timestamptz)
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null or not public.has_tenant_role(p_tenant,auth.uid(),array['owner','admin']::public.app_role[])
 then raise exception 'Workspace administrator required'; end if;
 return query
 select ch.product_key,coalesce(ch.scope_id,ch.external_tenant_id), 'Meta'::text,m.direction,m.status,count(*),min(m.created_at)
 from public.messages m join public.whatsapp_channels ch on m.connect_sender=ch.id and m.tenant_id=ch.tenant_id
 where m.tenant_id=p_tenant and m.created_at>=now()-interval '30 days' group by 1,2,3,4,5
 union all
 select r.product_key,r.location_id::text,'Twilio'::text,r.channel,r.status,count(*),min(r.started_at)
 from public.reception_sessions r where r.tenant_id=p_tenant and r.provider='twilio'
 and r.started_at>=now()-interval '30 days' group by 1,2,3,4,5
 union all
 select e.product_key,e.scope_id,'Connect'::text,e.direction,e.status,count(*),min(e.created_at)
 from public.communication_events e where e.tenant_id=p_tenant and e.created_at>=now()-interval '30 days'
 group by 1,2,3,4,5 order by 1,2,3,4,5;
end $$;
revoke all on function public.connect_usage from public,anon;
grant execute on function public.connect_usage to authenticated;
commit;
