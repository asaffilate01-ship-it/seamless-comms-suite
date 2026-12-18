begin;
-- A competing write may fail the unique index. The previous primary then survives.
create function public.connect_primary_guard() returns trigger language plpgsql
set search_path=public,pg_temp as $$
begin
 if tg_op='UPDATE' and
    (old.tenant_id,old.product_key,old.external_tenant_id,old.scope_kind,old.scope_id,old.phone_number_id)
    is distinct from
    (new.tenant_id,new.product_key,new.external_tenant_id,new.scope_kind,new.scope_id,new.phone_number_id)
 then raise exception 'Channel identity cannot be reassigned'; end if;
 if new.is_primary then
   update public.whatsapp_channels set is_primary=false
    where tenant_id=new.tenant_id and product_key=new.product_key
      and external_tenant_id is not distinct from new.external_tenant_id
      and scope_kind=new.scope_kind and scope_id is not distinct from new.scope_id
      and phone_number_id<>new.phone_number_id and is_primary;
 end if;
 return new;
end $$;
create trigger connect_primary_guard before insert or update on public.whatsapp_channels
for each row execute function public.connect_primary_guard();

-- Trusted inbound timestamps and sender-specific opt-outs cannot be asserted by an inbox client.
create table public.connect_permissions(
 channel_id uuid references public.whatsapp_channels on delete cascade,
 contact_id uuid references public.contacts on delete cascade,
 last_inbound timestamptz not null, stopped boolean not null default false, command_at timestamptz,
 primary key(channel_id,contact_id)
);
create table public.connect_template_grants(
 channel_id uuid references public.whatsapp_channels on delete cascade,
 contact_id uuid references public.contacts on delete cascade,
 template_name text, language text, purpose text not null, evidence_ref text not null,
 expires_at timestamptz not null, primary key(channel_id,contact_id,template_name,language)
);
create table public.connect_receipts(
 channel_id uuid references public.whatsapp_channels on delete cascade,
 provider_id text, delivery text not null, updated_at timestamptz not null default now(),
 primary key(channel_id,provider_id)
);
alter table public.messages add column connect_event_id uuid references public.communication_events on delete set null,
 add column connect_attempt uuid, add column connect_sender uuid;
create unique index connect_attempt_once on public.messages(connect_attempt) where connect_attempt is not null;
create unique index connect_event_once on public.messages(connect_event_id) where connect_event_id is not null;
create unique index connect_sender_receipt on public.messages(connect_sender,direction,wa_message_id)
 where connect_sender is not null and wa_message_id is not null;
-- Prevent a client from changing a recipient or forging a delivery record.
revoke insert,update,delete on public.messages,public.conversations from authenticated,anon;
revoke update on public.contacts from authenticated,anon;
grant update(display_name,locale,consent_marketing,updated_at) on public.contacts to authenticated;
alter table public.connect_permissions enable row level security;
alter table public.connect_template_grants enable row level security;
alter table public.connect_receipts enable row level security;
revoke all on public.connect_permissions,public.connect_template_grants,public.connect_receipts from public,anon,authenticated;
grant all on public.connect_permissions,public.connect_template_grants,public.connect_receipts to service_role;

create function public.connect_receive(p_channel uuid,p_tenant uuid,p_provider text,p_sender text,
 p_name text,p_kind text,p_body text,p_time timestamptz) returns void language plpgsql
set search_path=public,pg_temp as $$
declare
 ch public.whatsapp_channels%rowtype;
 cid uuid; thread uuid; cmd text; private_mode boolean; content text; received timestamptz;
begin
 select * into strict ch from public.whatsapp_channels
 where id=p_channel and tenant_id=p_tenant and inbound_enabled for share;
 if p_time is null or p_time>now()+interval '5 minutes' or nullif(p_provider,'') is null then
   raise exception 'Invalid provider envelope';
 end if;
 received:=least(now(),p_time);
 perform pg_advisory_xact_lock(hashtextextended(p_channel::text||':'||p_sender,0));
 if exists(select 1 from public.messages m join public.conversations c on c.id=m.conversation_id
   where m.tenant_id=p_tenant and c.channel_id=p_channel and m.direction='inbound' and m.wa_message_id=p_provider)
 then return; end if;
 private_mode:=ch.product_key='nafsi';
 if p_kind='text' and upper(trim(p_body)) in ('START','STOP','HELP') then cmd:=upper(trim(p_body)); end if;
 content:=case when not private_mode then p_body when cmd is null then '[redacted-unsupported-message]'
   else '[normalized-command:'||cmd||']' end;
 insert into public.contacts(tenant_id,wa_id,display_name)
 values(p_tenant,p_sender,case when not private_mode then p_name end)
 on conflict(tenant_id,wa_id) do update set updated_at=now() returning id into cid;
 insert into public.connect_permissions(channel_id,contact_id,last_inbound,stopped,command_at)
 values(p_channel,cid,received,coalesce(cmd='STOP',false),case when cmd in ('STOP','START') then received end)
 on conflict(channel_id,contact_id) do update set last_inbound=greatest(connect_permissions.last_inbound,received),
   stopped=case when excluded.command_at>coalesce(connect_permissions.command_at,'-infinity')
    or (excluded.command_at=connect_permissions.command_at and excluded.stopped)
    then excluded.stopped else connect_permissions.stopped end,
   command_at=greatest(connect_permissions.command_at,excluded.command_at);
 if cmd='STOP' then
   delete from public.connect_template_grants where channel_id=p_channel and contact_id=cid;
 end if;
 if private_mode and cmd in ('START','STOP') then
   update public.contacts set consent_marketing=(cmd='START') where id=cid and exists(
     select 1 from public.connect_permissions where channel_id=p_channel and contact_id=cid
     and command_at=received and stopped=(cmd='STOP'));
 end if;
 select id into thread from public.conversations where tenant_id=p_tenant and channel_id=p_channel
   and contact_id=cid and status='open' order by created_at desc limit 1 for update;
 if thread is null then
   insert into public.conversations(tenant_id,contact_id,channel_id,last_inbound_at,last_message_at)
    values(p_tenant,cid,p_channel,received,received) returning id into thread;
 else
   update public.conversations set last_inbound_at=greatest(last_inbound_at,received),
    last_message_at=greatest(last_message_at,received) where id=thread;
 end if;
 insert into public.messages(tenant_id,conversation_id,direction,msg_type,body,wa_message_id,status,connect_sender,created_at)
 values(p_tenant,thread,'inbound',p_kind,content,p_provider,'received',p_channel,received);
 if ch.ai_enabled and ch.external_tenant_id is not null and (not private_mode or cmd is not null)
    and not exists(select 1 from public.conversations where id=thread and assignee is not null) then
   insert into public.communication_events(tenant_id,product_key,external_tenant_id,scope_id,source_event_id,
     event_type,direction,recipient,message,metadata)
   values(p_tenant,ch.product_key,ch.external_tenant_id,coalesce(ch.scope_id,ch.external_tenant_id),p_provider,
     case when private_mode then 'command.received' else 'whatsapp.inbound' end,'connect_to_source',
     case when private_mode then jsonb_build_object('contactRef','wa-contact:'||cid)
       else jsonb_build_object('phone',p_sender,'name',p_name) end,
     case when private_mode then jsonb_build_object('kind','command','command',cmd)
       else jsonb_build_object('kind','inbound','type',p_kind,'body',content) end,
     jsonb_build_object('channelId',p_channel,'waMessageId',p_provider)||
       case when private_mode then '{}'::jsonb else jsonb_build_object('conversationId',thread) end);
 end if;
end $$;

create function public.connect_reserve(p_tenant uuid,p_channel uuid,p_thread uuid,p_to text,p_actor uuid,
 p_event uuid,p_attempt uuid,p_body text,p_template text,p_language text) returns uuid
language plpgsql set search_path=public,pg_temp as $$
declare ch public.whatsapp_channels%rowtype; c public.conversations%rowtype; mid uuid;
begin
 select * into strict ch from public.whatsapp_channels where tenant_id=p_tenant and id=p_channel
   and outbound_enabled and status='configured' for share;
 perform pg_advisory_xact_lock(hashtextextended(p_channel::text||':'||p_to,0));
 select * into strict c from public.conversations where tenant_id=p_tenant and id=p_thread
   and channel_id=p_channel and status='open' for update;
 if not exists(select 1 from public.contacts where id=c.contact_id and tenant_id=p_tenant and wa_id=p_to)
   or p_attempt is null then raise exception 'Invalid sender binding'; end if;
 if p_actor is not null then
   if p_event is not null or p_template is not null or not public.has_tenant_role(p_tenant,p_actor,
      array['owner','admin','agent']::public.app_role[]) or (c.assignee is not null and c.assignee<>p_actor)
   then raise exception 'Invalid agent'; end if;
 else
   if c.assignee is not null or not exists(select 1 from public.communication_events where id=p_event
    and direction='source_to_connect' and tenant_id=p_tenant and product_key=ch.product_key
    and external_tenant_id=ch.external_tenant_id and scope_id=coalesce(ch.scope_id,ch.external_tenant_id)
    and status='queued') then raise exception 'Invalid event'; end if;
 end if;
 if exists(select 1 from public.connect_permissions where channel_id=p_channel and contact_id=c.contact_id and stopped)
   then raise exception 'Opted out'; end if;
 if p_template is null then
   if not exists(select 1 from public.connect_permissions where channel_id=p_channel and contact_id=c.contact_id
     and last_inbound>now()-interval '24 hours' and last_inbound<=now()) then raise exception 'Window closed'; end if;
 elsif not exists(select 1 from public.connect_template_grants where channel_id=p_channel and contact_id=c.contact_id
   and template_name=p_template and language=p_language and expires_at>now() and length(trim(evidence_ref))>0
   and length(trim(purpose))>0) then raise exception 'Template or permission missing'; end if;
 insert into public.messages(tenant_id,conversation_id,direction,msg_type,body,status,sent_by,connect_event_id,connect_attempt,connect_sender)
 values(p_tenant,p_thread,'outbound',case when p_template is null then 'text' else 'template' end,
   p_body,'processing',p_actor,p_event,p_attempt,p_channel) returning id into mid;
 update public.communication_events set status='processing',attempts=attempts+1, updated_at=now() where id=p_event;
 update public.conversations set last_message_at=now() where id=p_thread;
 return mid;
end $$;

-- A receipt can arrive before the HTTP response. Serialize both paths on the same key.
create function public.connect_receipt(p_tenant uuid,p_channel uuid,p_provider text,p_status text,p_message uuid default null)
returns text language plpgsql set search_path=public,pg_temp as $$
declare effective text; eid uuid;
begin
 if p_status not in ('accepted','sent','delivered','read','failed') or nullif(p_provider,'') is null
   or not exists(select 1 from public.whatsapp_channels where tenant_id=p_tenant and id=p_channel)
 then raise exception 'Invalid receipt'; end if;
 insert into public.connect_receipts(channel_id,provider_id,delivery) values(p_channel,p_provider,p_status)
 on conflict(channel_id,provider_id) do update set updated_at=now(),
 delivery=case when array_position(array['accepted','sent','failed','delivered','read'],excluded.delivery)>
    array_position(array['accepted','sent','failed','delivered','read'],connect_receipts.delivery)
   then excluded.delivery else connect_receipts.delivery end returning delivery into effective;
 update public.messages m set status=effective,wa_message_id=p_provider where m.tenant_id=p_tenant and m.direction='outbound'
   and (m.connect_sender=p_channel or (m.connect_sender is null and exists(
    select 1 from public.conversations where id=m.conversation_id and channel_id=p_channel and tenant_id=p_tenant)))
   and ((p_message is null and m.wa_message_id=p_provider)
    or (m.id=p_message and (m.wa_message_id is null or m.wa_message_id=p_provider)))
 returning m.connect_event_id into eid;
 if p_message is not null and not found then raise exception 'Message binding mismatch'; end if;
 update public.communication_events set status=case when effective in ('delivered','read') then 'delivered'
    when effective='failed' then 'failed' else 'processing' end,
    metadata=metadata||jsonb_build_object('waMessageId',p_provider,'delivery',effective),
    updated_at=now() where id=eid and tenant_id=p_tenant;
 return effective;
end $$;

create function public.connect_claim(p_thread uuid,p_tenant uuid,p_release boolean) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null or not public.has_tenant_role(p_tenant,auth.uid(),array['owner','admin','agent']::public.app_role[])
 then raise exception 'Membership required'; end if;
 update public.conversations set assignee=case when not p_release then auth.uid() end
  where tenant_id=p_tenant and id=p_thread and status='open'
    and ((p_release and assignee=auth.uid()) or (not p_release and assignee is null));
 if not found then raise exception 'Assignment changed'; end if;
 insert into public.audit_log(tenant_id,actor,action,entity,entity_id)
 values(p_tenant,auth.uid(),case when p_release then 'thread.release' else 'thread.claim' end,'conversation',p_thread::text);
end $$;
revoke all on function public.connect_claim from public,anon;
grant execute on function public.connect_claim to authenticated;
revoke all on function public.connect_receive,public.connect_reserve,public.connect_receipt from public,anon,authenticated;
grant execute on function public.connect_receive,public.connect_reserve,public.connect_receipt to service_role;
commit;
