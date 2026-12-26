-- Lovable Drizzle installation only. Other Supabase installations use the two dated migrations.
-- The Drizzle runner owns the transaction. Conflicting objects must halt installation.
DO $preflight$
BEGIN
  IF to_regprocedure('public.connect_authorised(uuid,text,text,text)') IS NULL THEN
    RAISE EXCEPTION 'Missing Connect authority. Reconcile the project first.';
  END IF;
  IF to_regclass('public.connect_service_journal') IS NOT NULL
    OR to_regclass('public.whatsapp_pilot_state') IS NOT NULL
    OR EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='connect_service_append') THEN
    RAISE EXCEPTION 'Existing WhatsApp storage. Reconcile migration history before proceeding.';
  END IF;
END $preflight$;
--> statement-breakpoint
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
--> statement-breakpoint
create index connect_service_recent on public.connect_service_journal(tenant_id,product,recorded_at desc);
--> statement-breakpoint
create index connect_service_quota on public.connect_service_journal(tenant_id,binding_id,recorded_at);
--> statement-breakpoint
alter table public.connect_service_journal enable row level security;
--> statement-breakpoint
revoke all on public.connect_service_journal from public,anon,authenticated,service_role;
--> statement-breakpoint
grant select on public.connect_service_journal to service_role;
--> statement-breakpoint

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
--> statement-breakpoint
revoke all on function public.connect_service_append from public,anon,authenticated;
--> statement-breakpoint
grant execute on function public.connect_service_append to service_role;
--> statement-breakpoint
-- Private rehearsal records only. No client grants or channel activation.
create table public.whatsapp_pilot_state (
 tenant_id uuid primary key references public.tenants(id),
 revision integer not null check (revision > 0),
 state jsonb not null check (jsonb_typeof(state)='object' and octet_length(state::text) < 262144),
 changed_by uuid not null
);
--> statement-breakpoint
alter table public.whatsapp_pilot_state enable row level security;
--> statement-breakpoint
revoke all on public.whatsapp_pilot_state from public, anon, authenticated, service_role;
--> statement-breakpoint
grant select,insert,update on public.whatsapp_pilot_state to service_role;
