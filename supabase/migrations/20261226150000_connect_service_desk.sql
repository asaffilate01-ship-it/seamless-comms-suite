begin;
-- No customer text, telephone, location, link, private credential or payment provider payload.
create table public.connect_service_journal (
 tenant_id uuid not null, product text not null check(product in ('mealdeck','epos','motoresq','unipathways','fastremit')),
 external_id text not null, scope_id text not null, binding_id text not null,
 sender_hash text not null, session_id uuid not null, revision int not null check(revision>0),
 event_id uuid not null, digest text not null, kind text not null,
 snapshot jsonb not null, recorded_at timestamptz not null default clock_timestamp(),
 primary key(tenant_id,binding_id,sender_hash,session_id,revision),
 unique(tenant_id,binding_id,event_id)
);
create index connect_service_recent on public.connect_service_journal(tenant_id,product,recorded_at desc);
create index connect_service_quota on public.connect_service_journal(tenant_id,binding_id,recorded_at);
alter table public.connect_service_journal enable row level security;
revoke all on public.connect_service_journal from public,anon,authenticated,service_role;
grant select on public.connect_service_journal to service_role;

create function public.connect_service_append(p_tenant uuid,p_product text,p_external text,p_scope text,p_binding text,
 p_sender text,p_session uuid,p_revision int,p_event uuid,p_digest text,p_kind text,p_snapshot jsonb,p_limit int)
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare v integer; prior public.connect_service_journal%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text||':'||p_binding,0));
 if not coalesce(public.connect_authorised(p_tenant,p_product,p_external,'whatsapp.service'),false)
  or not coalesce(public.connect_authorised(p_tenant,p_product,p_external,'communication_event'),false)
  or p_limit is null or p_limit not between 1 and 1000 or p_sender !~ '^[a-f0-9]{64}$'
  or p_digest !~ '^[a-f0-9]{64}$' or p_kind not in ('enquiry','quote','confirm','status','stop','human')
  or p_snapshot->>'stage' is null or pg_column_size(p_snapshot)>2048
 then raise exception 'Service denied'; end if;
 select * into prior from public.connect_service_journal where tenant_id=p_tenant and binding_id=p_binding and event_id=p_event;
 if found then
  if prior.digest<>p_digest then raise exception 'Conflicting event'; end if;
  return -prior.revision;
 end if;
 select coalesce(max(revision),0) into v from public.connect_service_journal
 where tenant_id=p_tenant and binding_id=p_binding and sender_hash=p_sender and session_id=p_session;
 if v<>p_revision then raise exception 'Stale session'; end if;
 if p_kind not in ('stop','human') and (select count(*) from public.connect_service_journal where tenant_id=p_tenant
  and binding_id=p_binding and recorded_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')>=p_limit
 then raise exception 'Quota exhausted';end if;
 insert into public.connect_service_journal(tenant_id,product,external_id,scope_id,binding_id,sender_hash,session_id,revision,event_id,digest,kind,snapshot)
 values(p_tenant,p_product,p_external,p_scope,p_binding,p_sender,p_session,v+1,p_event,p_digest,p_kind,p_snapshot);
 return v+1;
end $$;
revoke all on function public.connect_service_append from public,anon,authenticated;
grant execute on function public.connect_service_append to service_role;
commit;
