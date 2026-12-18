begin;
-- Only owners and admins have implicit all-number access. Membership removal cascades.
create table public.connect_staff_access(
 tenant_id uuid not null, user_id uuid not null, channel_id uuid not null references public.whatsapp_channels on delete cascade,
 primary key(tenant_id,user_id,channel_id),
 foreign key(tenant_id,user_id) references public.tenant_members(tenant_id,user_id) on delete cascade
);
alter table public.connect_staff_access enable row level security;
revoke all on public.connect_staff_access from public,anon,authenticated;
grant select on public.connect_staff_access to authenticated;
grant all on public.connect_staff_access to service_role;
create policy connect_access_admin on public.connect_staff_access for select to authenticated
 using(public.has_tenant_role(tenant_id,auth.uid(),array['owner','admin']::public.app_role[]));

create function public.connect_can_read(p_tenant uuid,p_channel uuid,p_actor uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select public.has_tenant_role(p_tenant,p_actor,array['owner','admin']::public.app_role[])
 or exists(select 1 from public.connect_staff_access a join public.whatsapp_channels w
  on w.id=a.channel_id and w.tenant_id=a.tenant_id
  where a.tenant_id=p_tenant and a.user_id=p_actor and a.channel_id=p_channel);
$$;
revoke all on function public.connect_can_read from public,anon;
grant execute on function public.connect_can_read to authenticated,service_role;

create function public.connect_set_access(p_tenant uuid,p_channel uuid,p_actor uuid,p_grant boolean)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null or not public.has_tenant_role(p_tenant,auth.uid(),array['owner','admin']::public.app_role[])
   or not exists(select 1 from public.whatsapp_channels where id=p_channel and tenant_id=p_tenant)
   or not public.is_tenant_member(p_tenant,p_actor) then raise exception 'Access denied'; end if;
 if p_grant then
   insert into public.connect_staff_access values(p_tenant,p_actor,p_channel) on conflict do nothing;
 else
   delete from public.connect_staff_access where tenant_id=p_tenant and user_id=p_actor and channel_id=p_channel;
 end if;
 insert into public.audit_log(tenant_id,actor,action,entity,entity_id,payload) values(p_tenant,auth.uid(),
   case when p_grant then 'sender.grant' else 'sender.revoke' end,'channel',p_channel::text,jsonb_build_object('member',p_actor));
end $$;
revoke all on function public.connect_set_access from public,anon;
grant execute on function public.connect_set_access to authenticated;

create policy connect_thread_boundary on public.conversations as restrictive for select to authenticated
 using(public.connect_can_read(tenant_id,channel_id,auth.uid()));
create policy connect_message_boundary on public.messages as restrictive for select to authenticated
 using(exists(select 1 from public.conversations c where c.id=messages.conversation_id and c.tenant_id=messages.tenant_id));
create policy connect_case_boundary on public.cases as restrictive for all to authenticated
 using(conversation_id is null or exists(select 1 from public.conversations c where c.id=cases.conversation_id and c.tenant_id=cases.tenant_id));
create policy connect_event_boundary on public.communication_events as restrictive for select to authenticated
 using(public.has_tenant_role(tenant_id,auth.uid(),array['owner','admin']::public.app_role[]));
-- Keep unrelated CRM contacts visible under the existing CRM policies.
create function public.connect_contact_visible(p_tenant uuid,p_contact uuid) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select public.is_tenant_member(p_tenant,auth.uid()) and (
  not exists(select 1 from public.conversations where tenant_id=p_tenant and contact_id=p_contact)
  or exists(select 1 from public.conversations where tenant_id=p_tenant and contact_id=p_contact
            and public.connect_can_read(p_tenant,channel_id,auth.uid())));
$$;
revoke all on function public.connect_contact_visible from public,anon;
grant execute on function public.connect_contact_visible to authenticated;
create policy connect_contact_boundary on public.contacts as restrictive for all to authenticated
 using(public.connect_contact_visible(tenant_id,id));

-- Enforce the same rule for service-role sends and security-definer assignment writes.
create function public.connect_staff_guard() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if tg_table_name='messages' then
   if new.sent_by is not null and new.direction='outbound' and not public.connect_can_read(new.tenant_id,new.connect_sender,new.sent_by)
   then raise exception 'Sender access required'; end if;
 elsif new.assignee is not null and not public.connect_can_read(new.tenant_id,new.channel_id,new.assignee)
 then raise exception 'Sender access required'; end if;
 return new;
end $$;
create trigger connect_staff_send before insert on public.messages for each row execute function public.connect_staff_guard();
create trigger connect_staff_claim before update of assignee on public.conversations for each row execute function public.connect_staff_guard();
create policy connect_twilio_boundary on public.reception_sessions as restrictive for select to authenticated
 using(provider<>'twilio' or public.has_tenant_role(tenant_id,auth.uid(),array['owner','admin']::public.app_role[]));

-- Revocation keeps the conversation in human hands until a supervisor releases it.
create or replace function public.connect_claim(p_thread uuid,p_tenant uuid,p_release boolean) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare supervisor boolean;
begin
 supervisor:=public.has_tenant_role(p_tenant,auth.uid(),array['owner','admin']::public.app_role[]);
 if auth.uid() is null or not public.has_tenant_role(p_tenant,auth.uid(),array['owner','admin','agent']::public.app_role[])
 then raise exception 'Membership required'; end if;
 update public.conversations set assignee=case when not p_release then auth.uid() end
  where tenant_id=p_tenant and id=p_thread and status='open' and public.connect_can_read(p_tenant,channel_id,auth.uid())
    and ((p_release and assignee=auth.uid()) or (not p_release and (assignee is null or (supervisor and assignee<>auth.uid()))));
 if not found then raise exception 'Assignment changed'; end if;
 insert into public.audit_log(tenant_id,actor,action,entity,entity_id)
 values(p_tenant,auth.uid(),case when p_release then 'thread.release' else 'thread.claim' end,'conversation',p_thread::text);
end $$;
commit;
