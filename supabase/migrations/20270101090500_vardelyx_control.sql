begin;
-- Internal costing only. Keep rates and their history out of officer views.
create table public.vx_cost_rates(
 tenant_id uuid not null, operation_id uuid not null, revision int not null,
 labour_pence int not null check(labour_pence between 0 and 1000000),
 client_pence int not null check(client_pence between 0 and 1000000),
 author uuid not null, recorded_at timestamptz not null default clock_timestamp(),
 primary key(tenant_id,operation_id,revision),
 foreign key(tenant_id,operation_id) references public.aegis_operations(tenant_id,id)
);
create table public.vx_transfers(
 tenant_id uuid not null, job_id uuid not null references public.vx_jobs(id),
 previous_id uuid not null, incoming_id uuid not null, supervisor uuid not null,
 reason text not null check(length(trim(reason)) between 4 and 300),
 recorded_at timestamptz not null default clock_timestamp(), id uuid primary key default gen_random_uuid()
);
alter table public.vx_cost_rates enable row level security;
alter table public.vx_transfers enable row level security;
revoke all on public.vx_cost_rates,public.vx_transfers from public,anon,authenticated;
grant select on public.vx_cost_rates,public.vx_transfers to authenticated;
create policy vx_rates_admin on public.vx_cost_rates for select to authenticated using(public.aegis_member_access(tenant_id,true));
create policy vx_transfers_admin on public.vx_transfers for select to authenticated using(public.aegis_member_access(tenant_id,true));

create function public.vx_price(t uuid,op uuid,expected int,labour int,client int) returns void
language plpgsql security definer set search_path='' as $$
declare rev int;
begin
 if not public.aegis_member_access(t,true) then raise exception 'Administrator required'; end if;
 perform 1 from public.vx_rota where tenant_id=t and operation_id=op for update;
 if not found then raise exception 'Invalid assignment'; end if;
 select coalesce(max(revision),0) into rev from public.vx_cost_rates where tenant_id=t and operation_id=op;
 if rev is distinct from expected then raise exception 'Rates changed. Refresh first'; end if;
 insert into public.vx_cost_rates(tenant_id,operation_id,revision,labour_pence,client_pence,author)
 values(t,op,rev+1,labour,client,auth.uid());
end $$;

create function public.vx_transfer(t uuid,j uuid,expected uuid,incoming uuid,note text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.aegis_member_access(t,true) then raise exception 'Administrator required'; end if;
 perform 1 from public.tenant_members where tenant_id=t and user_id=incoming and role::text in ('agent','owner','admin') for share;
 if not found or incoming=expected then raise exception 'Choose another eligible technician'; end if;
 update public.vx_jobs w set assignee=incoming where tenant_id=t and id=j and assignee=expected and stage='Open'
 and exists(select from public.aegis_operations o where o.id=w.site and o.tenant_id=t and o.status='active'
 and o.area not in ('close-protection','journey','investigations'));
 if not found then raise exception 'Refresh this open work order'; end if;
 insert into public.vx_transfers(tenant_id,job_id,previous_id,incoming_id,supervisor,reason)
 values(t,j,expected,incoming,auth.uid(),trim(note));
end $$;

-- Source adapter for Omniqora. The invoker's RLS applies and no coordinates, names,
-- rates or incident prose leave the source. Use only for the active tenant.
create function public.vx_control_snapshot(t uuid) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
begin
 if not public.aegis_member_access(t,true) then raise exception 'Administrator required'; end if;
 return jsonb_build_object(
  'snapshot',now(),
  'pendingReviews',(select count(*) from public.vx_patrol_receipts where tenant_id=t and result='review' and decision is null),
  'rejected24h',(select count(*) from public.vx_patrol_receipts where tenant_id=t and result='rejected' and received>=now()-interval '24 hours'),
  'pendingDevices',(select count(*) from public.vx_devices where tenant_id=t and approved is null and revoked is null),
  'overdue',(select count(*) from public.vx_jobs where tenant_id=t and stage<>'Done' and due<now()),
  'working',(select count(*) from public.vx_jobs where tenant_id=t and stage='Working'),
  'unclosed',(select count(*) from public.vx_rota r where r.tenant_id=t and r.ends<now()
    and exists(select from public.aegis_field_events f where f.operation_id=r.operation_id and f.actor=r.officer and f.kind='attendance_in')
    and not exists(select from public.aegis_field_events f where f.operation_id=r.operation_id and f.actor=r.officer and f.kind='attendance_out'))
 );
end $$;
revoke all on function public.vx_price,public.vx_transfer,public.vx_control_snapshot from public,anon;
grant execute on function public.vx_price,public.vx_transfer,public.vx_control_snapshot to authenticated;
commit;
