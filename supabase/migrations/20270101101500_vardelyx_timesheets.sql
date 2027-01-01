begin;
-- Attendance is independent of the size and ordering of the patrol/welfare log.
create view public.vx_attendance with (security_invoker=true) as
 select r.*, i.recorded_at as clock_in, o.recorded_at as clock_out
 from public.vx_rota r
 left join public.aegis_field_events i on i.tenant_id=r.tenant_id and i.operation_id=r.operation_id
   and i.actor=r.officer and i.kind='attendance_in'
 left join public.aegis_field_events o on o.tenant_id=r.tenant_id and o.operation_id=r.operation_id
   and o.actor=r.officer and o.kind='attendance_out';
revoke all on public.vx_attendance from public,anon,authenticated;
grant select on public.vx_attendance to authenticated;
create index vx_field_cursor on public.aegis_field_events(tenant_id,recorded_at desc,id desc);

-- One review per rate revision. A return requires a fresh revision, even at the same price.
create table public.vx_timesheets(
 tenant_id uuid not null, operation_id uuid not null, revision integer not null,
 id uuid primary key default gen_random_uuid(), site uuid not null, officer uuid not null,
 clock_in timestamptz not null, clock_out timestamptz not null,
 break_minutes integer not null check(break_minutes>=0),
 net_seconds integer not null check(net_seconds>0),
 labour_total bigint not null, client_total bigint not null,
 submitted_by uuid not null, submitted_at timestamptz not null default clock_timestamp(),
 decision text check(decision in ('approved','returned')), reviewer uuid, reason text, decided_at timestamptz,
 unique(tenant_id,operation_id,revision),
 foreign key(tenant_id,operation_id,revision) references public.vx_cost_rates,
 check((decision is null and reviewer is null and reason is null and decided_at is null) or
       (decision is not null and reviewer is not null and reviewer<>submitted_by and reviewer<>officer
        and reason is not null and length(trim(reason)) between 4 and 300 and decided_at is not null))
);
create unique index vx_one_current_sheet on public.vx_timesheets(tenant_id,operation_id)
 where decision is distinct from 'returned';
create table public.vx_export_batches(
 tenant_id uuid not null, id uuid not null, stream text not null check(stream in ('payroll','billing')),
 sheets uuid[] not null check(cardinality(sheets) between 1 and 100),
 prepared_by uuid not null, prepared_at timestamptz not null default clock_timestamp(),
 primary key(tenant_id,id)
);
create index vx_batch_history on public.vx_export_batches(tenant_id,prepared_at desc);
create table aegis_private.vx_export_lines(
 tenant_id uuid not null, batch uuid not null, stream text not null, sheet uuid not null references public.vx_timesheets(id),
 primary key(tenant_id,stream,sheet), foreign key(tenant_id,batch) references public.vx_export_batches
);
alter table aegis_private.vx_export_lines enable row level security;
revoke all on aegis_private.vx_export_lines from public,anon,authenticated;
alter table public.vx_timesheets enable row level security;
alter table public.vx_export_batches enable row level security;
revoke all on public.vx_timesheets,public.vx_export_batches from public,anon,authenticated;
grant select on public.vx_timesheets,public.vx_export_batches to authenticated;
create policy vx_sheet_admin on public.vx_timesheets for select to authenticated using(public.aegis_member_access(tenant_id,true));
create policy vx_batch_admin on public.vx_export_batches for select to authenticated using(public.aegis_member_access(tenant_id,true));

-- vx_price already serialises on the rota row. Preserve its API for older clients.
create function aegis_private.vx_price_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.vx_timesheets s where s.tenant_id=new.tenant_id and s.operation_id=new.operation_id
  and s.decision is distinct from 'returned') then raise exception 'Timesheet locked for review or approved'; end if;
 return new;
end $$;
revoke all on function aegis_private.vx_price_guard from public,anon,authenticated;
create trigger vx_price_guard before insert on public.vx_cost_rates for each row execute function aegis_private.vx_price_guard();

create function public.vx_prepare_sheet(t uuid,op uuid,expected integer,unpaid integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare a public.vx_attendance; rate public.vx_cost_rates; prior public.vx_timesheets;
 seconds integer; sheet uuid; parent uuid;
begin
 if not public.aegis_member_access(t,true) then raise exception 'Administrator required'; end if;
 perform 1 from public.vx_rota where tenant_id=t and operation_id=op for update;
 if not found then raise exception 'Unknown shift'; end if;
 select * into rate from public.vx_cost_rates where tenant_id=t and operation_id=op order by revision desc limit 1;
 if not found or rate.revision is distinct from expected then raise exception 'Refresh rates'; end if;
 select * into prior from public.vx_timesheets where tenant_id=t and operation_id=op and revision=expected;
 if found then
  if prior.submitted_by=auth.uid() and prior.break_minutes=unpaid and prior.decision is null then return prior.id; end if;
  raise exception 'Review already exists. Refresh first';
 end if;
 select parent_id into parent from public.aegis_operations where tenant_id=t and id=op and status='completed';
 select * into a from public.vx_attendance where tenant_id=t and operation_id=op;
 if parent is null or a.clock_in is null or a.clock_out is null or a.clock_out<=a.clock_in
  or a.clock_out-a.clock_in>interval '24 hours' then raise exception 'Check completed attendance'; end if;
 if unpaid is null or unpaid not between 0 and 1439 then raise exception 'Invalid unpaid minutes'; end if;
 seconds:=floor(extract(epoch from a.clock_out-a.clock_in))::integer-unpaid*60;
 if seconds<=0 then raise exception 'Check unpaid minutes against shift duration'; end if;
 insert into public.vx_timesheets(tenant_id,operation_id,revision,site,officer,clock_in,clock_out,break_minutes,
  net_seconds,labour_total,client_total,submitted_by)
 values(t,op,expected,parent,a.officer,a.clock_in,a.clock_out,unpaid,seconds,
  round(rate.labour_pence::numeric*seconds/3600),round(rate.client_pence::numeric*seconds/3600),auth.uid())
 returning id into sheet;
 return sheet;
end $$;

create function public.vx_review_sheet(t uuid,sheet uuid,outcome text,note text)
returns void language plpgsql security definer set search_path='' as $$
declare s public.vx_timesheets;
begin
 if not public.aegis_member_access(t,true) then raise exception 'Administrator required'; end if;
 if outcome is null or outcome not in ('approved','returned') or note is null or length(trim(note)) not between 4 and 300
  then raise exception 'Decision and reason required'; end if;
 select * into s from public.vx_timesheets where tenant_id=t and id=sheet for update;
 if not found then raise exception 'Refresh review'; end if;
 if auth.uid() in (s.submitted_by,s.officer) or exists(select from public.vx_cost_rates r
  where r.tenant_id=t and r.operation_id=s.operation_id and r.revision=s.revision and r.author=auth.uid())
  then raise exception 'Independent reviewer required'; end if;
 if s.decision is not null then
  if s.decision=outcome and s.reason=trim(note) and s.reviewer=auth.uid() then return; end if;
  raise exception 'Review already decided';
 end if;
 update public.vx_timesheets set decision=outcome,reviewer=auth.uid(),reason=trim(note),decided_at=clock_timestamp()
  where id=sheet and tenant_id=t;
end $$;

-- Lock the selected immutable approvals in a consistent order before testing overlap.
create function public.vx_batch(t uuid,req uuid,kind text,ids uuid[]) returns uuid
language plpgsql security definer set search_path='' as $$
declare selected uuid[]; previous public.vx_export_batches; n int;
begin
 if not public.aegis_member_access(t,true) then raise exception 'Administrator required'; end if;
 if req is null or kind is null or kind not in ('payroll','billing') or ids is null
  or cardinality(ids) not between 1 and 100 then raise exception 'Choose 1 to 100 approved timesheets'; end if;
 select array_agg(distinct x order by x) into selected from unnest(ids) x where x is not null;
 if cardinality(selected) is distinct from cardinality(ids) then raise exception 'Duplicate or missing sheet'; end if;
 perform 1 from public.vx_timesheets where tenant_id=t and id=any(selected) and decision='approved' order by id for update;
 get diagnostics n=row_count;
 if n<>cardinality(selected) then raise exception 'Approved timesheets required'; end if;
 select * into previous from public.vx_export_batches where tenant_id=t and id=req;
 if found then
  if previous.sheets=selected and previous.stream=kind and previous.prepared_by=auth.uid() then return req; end if;
  raise exception 'Batch identity conflict';
 end if;
 if exists(select from aegis_private.vx_export_lines where tenant_id=t and stream=kind and sheet=any(selected))
  then raise exception 'Already included. Reload batch history'; end if;
 insert into public.vx_export_batches(tenant_id,id,stream,sheets,prepared_by) values(t,req,kind,selected,auth.uid());
 insert into aegis_private.vx_export_lines select t,req,kind,x from unnest(selected) x;
 return req;
end $$;
revoke all on function public.vx_prepare_sheet,public.vx_review_sheet,public.vx_batch from public,anon;
grant execute on function public.vx_prepare_sheet,public.vx_review_sheet,public.vx_batch to authenticated;
create function public.vx_field_page(t uuid,stamp timestamptz default null,cursor_id uuid default null)
returns table(id uuid,actor uuid,kind text,recorded_at timestamptz) language sql stable security invoker set search_path='' as $$
 select e.id,e.actor,e.kind,e.recorded_at from public.aegis_field_events e
 where e.tenant_id=t and ((stamp is null and cursor_id is null) or (e.recorded_at,e.id)<(stamp,cursor_id))
 order by e.recorded_at desc,e.id desc limit 51
$$;
revoke all on function public.vx_field_page from public,anon;
grant execute on function public.vx_field_page to authenticated;
create view public.vx_current_rates with (security_invoker=true) as
 select distinct on (r.tenant_id,r.operation_id) r.*,s.id as review_id,s.decision
 from public.vx_cost_rates r left join public.vx_timesheets s using(tenant_id,operation_id,revision)
 order by r.tenant_id,r.operation_id,r.revision desc;
revoke all on public.vx_current_rates from public,anon,authenticated;
grant select on public.vx_current_rates to authenticated;
commit;
