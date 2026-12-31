begin;
-- Same product key, identity and operation IDs as the Omniqora control room.
create table public.vx_rota(
 tenant_id uuid not null, operation_id uuid primary key, officer uuid not null,
 starts timestamptz not null, ends timestamptz not null,
 service text not null check(service in ('Guarding','Mobile patrol','Dog patrol','Close protection','CCTV','Door supervision','Key holding','Cash and valuables in transit','Vehicle immobilisation (NI)','Facilities')),
 venue text not null check(venue in ('School','Shopping centre','Commercial building','Government building','Residential','Event','Other')),
 check(ends>starts and ends<=starts+interval '24 hours' and isfinite(starts) and isfinite(ends)),
 foreign key(tenant_id,operation_id) references public.aegis_operations(tenant_id,id),
 foreign key(tenant_id,officer) references public.tenant_members(tenant_id,user_id)
);
create index vx_times on public.vx_rota(tenant_id,officer,starts);
create table public.vx_points(
 tenant_id uuid not null, checkpoint_id uuid primary key,
 lat double precision not null check(lat between -90 and 90),
 lon double precision not null check(lon between -180 and 180),
 radius int not null check(radius between 10 and 300),
 method text not null check(method in ('QR','NFC','GPS')),
 digest bytea unique, check((method='GPS' and digest is null) or (method<>'GPS' and digest is not null and length(digest)=32)),
 foreign key(tenant_id,checkpoint_id) references public.aegis_checkpoints(tenant_id,id)
);
create table public.vx_fixes(
 tenant_id uuid not null, operation_id uuid not null, officer uuid not null, request_id uuid not null,
 checkpoint_id uuid, method text not null, distance_m int, accuracy double precision not null,
 lat double precision not null,lon double precision not null, sampled timestamptz not null, logged timestamptz default clock_timestamp(),
 primary key(tenant_id,officer,request_id),
 foreign key(tenant_id,operation_id) references public.aegis_operations(tenant_id,id),
 foreign key(tenant_id,checkpoint_id) references public.aegis_checkpoints(tenant_id,id)
);
create index vx_recent on public.vx_fixes(tenant_id,operation_id,logged desc);
create table public.vx_jobs(
 tenant_id uuid not null, id uuid primary key default gen_random_uuid(), site uuid not null,
 assignee uuid not null, title text not null check(length(trim(title)) between 1 and 200),
 category text not null check(category in ('Maintenance','Cleaning','Security','Parking','Reception','Space','Asset service')),
 priority text not null check(priority in ('emergency','urgent','normal','low')),
 frequency int check(frequency between 1 and 3650), due timestamptz not null,
 stage text not null default 'Open' check(stage in ('Open','Working','Done')),
 evidence text, finished timestamptz, creator uuid not null default auth.uid(),
 foreign key(tenant_id,site) references public.aegis_operations(tenant_id,id),
 foreign key(tenant_id,assignee) references public.tenant_members(tenant_id,user_id)
);
alter table public.vx_rota enable row level security;
alter table public.vx_points enable row level security;
alter table public.vx_fixes enable row level security;
alter table public.vx_jobs enable row level security;
revoke all on public.vx_rota,public.vx_points,public.vx_fixes,public.vx_jobs from public,anon,authenticated;
grant select on public.vx_rota,public.vx_fixes,public.vx_jobs to authenticated;
grant select(tenant_id,checkpoint_id,method,radius) on public.vx_points to authenticated;
create policy vx_rota_read on public.vx_rota for select to authenticated using(
 exists(select 1 from public.aegis_operations o where o.id=operation_id and (o.assigned_user_id=auth.uid() or public.aegis_member_access(o.tenant_id,true))));
create policy vx_fix_read on public.vx_fixes for select to authenticated using(
 (officer=auth.uid() or public.aegis_member_access(tenant_id,true)) and exists(select 1 from public.aegis_operations o where o.id=operation_id));
create policy vx_point_read on public.vx_points for select to authenticated using(
 exists(select 1 from public.aegis_checkpoints c where c.id=checkpoint_id));
create policy vx_job_read on public.vx_jobs for select to authenticated using(
 public.aegis_member_access(tenant_id,true) or (public.aegis_member_access(tenant_id) and assignee=auth.uid()
 and exists(select 1 from public.tenant_members m where m.tenant_id=vx_jobs.tenant_id and m.user_id=auth.uid() and m.role::text='agent')));

create table public.vx_reviews(
 operation_id uuid primary key references public.vx_rota(operation_id),
 reviewer uuid not null default auth.uid(), reviewed timestamptz not null default now(),
 reference text not null check(length(trim(reference)) between 4 and 120),
 valid_until timestamptz not null check(isfinite(valid_until))
);
alter table public.vx_reviews enable row level security;
revoke all on public.vx_reviews from public,anon,authenticated;
grant select on public.vx_reviews to authenticated;
create policy vx_review_read on public.vx_reviews for select to authenticated using(
 exists(select 1 from public.vx_rota r where r.operation_id=vx_reviews.operation_id and public.aegis_member_access(r.tenant_id,true)));

create function public.vx_schedule(t uuid,s uuid,u uuid,a timestamptz,b timestamptz,duty text,place text,label text,req uuid,review_ref text,expiry timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare parent public.aegis_operations; op uuid; prior public.vx_rota;
begin
 if not public.aegis_member_access(t,true) then raise exception 'Administrator required'; end if;
 perform 1 from public.tenant_members where tenant_id=t and user_id=u and role::text in ('owner','admin','agent') for update;
 if not found then raise exception 'Active officer required'; end if;
 select * into parent from public.aegis_operations where tenant_id=t and id=s and kind='site' and status='active' for share;
 if not found or parent.area in ('journey','investigations') or (parent.area='close-protection') is distinct from (duty='Close protection') then raise exception 'Select a compatible active site'; end if;
 if duty='Close protection' and not exists(select 1 from public.tenant_members where tenant_id=t and user_id=u and role::text in ('owner','admin')) then raise exception 'Protected assignments require an administrator'; end if;
 select r.* into prior from public.vx_rota r join public.aegis_operations o on r.operation_id=o.id where o.tenant_id=t and o.created_by=auth.uid() and o.request_id=req and o.parent_id=s and o.title=label;
 if found and (prior.officer,prior.starts,prior.ends,prior.service,prior.venue)=(u,a,b,duty,place) and exists(select 1 from public.vx_reviews where operation_id=prior.operation_id and reference=review_ref and valid_until=expiry) then return prior.operation_id; end if;
 if exists(select 1 from public.vx_rota r join public.aegis_operations o on o.id=r.operation_id where r.tenant_id=t and officer=u and starts<b and ends>a and o.status not in ('cancelled','completed')) then raise exception 'Officer already booked'; end if;
 insert into public.aegis_operations(tenant_id,kind,area,title,status,parent_id,assigned_user_id,request_id)
 values(t,'engagement',parent.area,label,'draft',s,u,req) returning id into op;
 if expiry<b then raise exception 'Eligibility review must cover the entire shift'; end if;
 insert into public.vx_rota values(t,op,u,a,b,duty,place);
 insert into public.vx_reviews(operation_id,reference,valid_until) values(op,review_ref,expiry);
 update public.aegis_operations set status='scheduled',revision=2 where id=op;
 return op;
end $$;

create function public.vx_register(t uuid,s uuid,label text,x float8,y float8,r int,m text,tag uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare cp uuid;
begin
 if not public.aegis_member_access(t,true) or not exists(select 1 from public.aegis_operations where tenant_id=t and id=s and kind='site' and status='active') then raise exception 'Active site administrator required'; end if;
 insert into public.aegis_checkpoints(tenant_id,site_id,label) values(t,s,label) returning id into cp;
 insert into public.vx_points values(t,cp,x,y,r,m,sha256(convert_to(tag::text,'UTF8')));
 return cp;
end $$;

-- Serialise attendance and proof submission even when the legacy field API is used.
create function aegis_private.vx_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare slot public.vx_rota;
begin
 select * into slot from public.vx_rota where operation_id=new.operation_id for update;
 if found then
  if auth.uid() is distinct from slot.officer or (new.kind='attendance_in' and not (now()>=slot.starts and now()<slot.ends)) then raise exception 'Assigned officer and scheduled time required'; end if;
 end if;
 return new;
end $$;
revoke all on function aegis_private.vx_guard() from public,anon,authenticated;
create trigger aa_vx_guard before insert on public.aegis_field_events for each row execute function aegis_private.vx_guard();

create function public.vx_record(t uuid,op uuid,cp uuid,tag uuid,x float8,y float8,acc float8,stamp timestamptz,req uuid)
returns text language plpgsql security definer set search_path='' as $$
declare p public.vx_points; site uuid; metres float8; mode text:='Position'; actor_id uuid:=auth.uid(); oldfix public.vx_fixes;
begin
 if not public.aegis_member_access(t) or not exists(select 1 from public.tenant_members where tenant_id=t and user_id=actor_id and role::text in ('owner','admin','agent')) then raise exception 'Officer required'; end if;
 select o.parent_id into site from public.vx_rota r join public.aegis_operations o on o.id=r.operation_id
 where r.tenant_id=t and r.operation_id=op and o.status='active' and o.assigned_user_id=actor_id and r.officer=actor_id and now()>=r.starts and now()<r.ends
 and (o.area not in ('close-protection','journey','investigations') or public.aegis_member_access(t,true)) for update of r;
 if not found or not exists(select 1 from public.aegis_field_events where operation_id=op and actor=actor_id and kind='attendance_in')
 or exists(select 1 from public.aegis_field_events where operation_id=op and actor=actor_id and kind='attendance_out') then raise exception 'Open scheduled shift required'; end if;
 select * into oldfix from public.vx_fixes where tenant_id=t and officer=actor_id and request_id=req;
 if found then
  if (oldfix.operation_id,oldfix.checkpoint_id,oldfix.sampled,oldfix.lat,oldfix.lon,oldfix.accuracy) is distinct from (op,cp,stamp,x,y,acc) then raise exception 'Request already used'; end if;
  return oldfix.method;
 end if;
 if (x between -90 and 90 and y between -180 and 180 and acc>0 and acc<=50 and stamp between clock_timestamp()-interval '45 seconds' and clock_timestamp()+interval '5 seconds') is not true then raise exception 'Fresh location with accuracy within 50 m required'; end if;
 if exists(select 1 from public.vx_fixes where operation_id=op and (sampled>=stamp or logged>clock_timestamp()-interval '3 seconds')) then raise exception 'Wait for a new location sample'; end if;
 if cp is not null then
  select v.* into p from public.vx_points v join public.aegis_checkpoints c on c.id=v.checkpoint_id where v.tenant_id=t and c.id=cp and c.site_id=site and c.status='active' for share of c;
  if not found or p.digest is distinct from sha256(convert_to(tag::text,'UTF8')) then raise exception 'Checkpoint or tag mismatch'; end if;
  metres:=12742000*asin(sqrt(least(1.0,sin(radians(x-p.lat)/2)^2+cos(radians(x))*cos(radians(p.lat))*sin(radians(y-p.lon)/2)^2)));
  if metres+acc>p.radius then raise exception 'Location uncertainty outside perimeter'; end if;
  mode:=p.method;
  insert into public.aegis_field_events(tenant_id,operation_id,checkpoint_id,kind,note,request_id)
  values(t,op,cp,'checkpoint_observation','Vardelyx • '||mode||' • GPS perimeter matched',req);
 end if;
 insert into public.vx_fixes(tenant_id,operation_id,officer,request_id,checkpoint_id,method,distance_m,accuracy,lat,lon,sampled)
 values(t,op,actor_id,req,cp,mode,round(metres),acc,x,y,stamp);
 return mode;
end $$;
create function public.vx_job(t uuid,s uuid,u uuid,label text,cat text,urgency text,days int,req uuid)
returns uuid language plpgsql security definer set search_path='' as $$
begin
 if not public.aegis_member_access(t,true) or not exists(select 1 from public.aegis_operations where tenant_id=t and id=s and kind='site' and status='active' and area not in ('close-protection','journey','investigations')) or not exists(select 1 from public.tenant_members where tenant_id=t and user_id=u and role::text in ('owner','admin','agent')) then raise exception 'Standard active site, administrator and technician required'; end if;
 insert into public.vx_jobs(tenant_id,id,site,assignee,title,category,priority,frequency,due)
 values(t,req,s,u,label,cat,urgency,days,now()+make_interval(hours=>case urgency when 'emergency' then 4 when 'urgent' then 24 when 'normal' then 72 else 168 end));
 return req;
end $$;
create function public.vx_progress(t uuid,j uuid,expected text,note text)
returns text language plpgsql security definer set search_path='' as $$
declare job public.vx_jobs;
begin
 select * into job from public.vx_jobs where tenant_id=t and id=j and stage=expected for update;
 if not found or not public.aegis_member_access(t) or not (public.aegis_member_access(t,true) or (job.assignee=auth.uid() and exists(select 1 from public.tenant_members where tenant_id=t and user_id=auth.uid() and role::text='agent'))) then raise exception 'Check permissions and refresh work order'; end if;
 if expected='Open' then update public.vx_jobs set stage='Working' where id=j; return 'Working'; end if;
 if expected<>'Working' or coalesce(length(trim(note)),0) not between 1 and 2000 then raise exception 'Completion evidence required'; end if;
 update public.vx_jobs set stage='Done',finished=now(),evidence=note where id=j;
 if job.frequency is not null then
 insert into public.vx_jobs(tenant_id,site,assignee,title,category,priority,frequency,due) values(t,job.site,job.assignee,job.title,job.category,job.priority,job.frequency,now()+make_interval(days=>job.frequency));
 end if;
 return 'Done';
end $$;

create function aegis_private.vx_lock_assignment() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.vx_rota where operation_id=old.id for update;
 if found then
 if new.assigned_user_id is distinct from old.assigned_user_id then raise exception 'Cancel and rebook rostered shifts'; end if;
 if new.status in ('completed','cancelled') and exists(select 1 from public.aegis_field_events where operation_id=old.id and kind='attendance_in')
 and not exists(select 1 from public.aegis_field_events where operation_id=old.id and kind='attendance_out') then raise exception 'Officer still on duty'; end if;
 end if;
 return new;
end $$;
revoke all on function aegis_private.vx_lock_assignment() from public,anon,authenticated;
create trigger vx_lock_assignment before update on public.aegis_operations for each row execute function aegis_private.vx_lock_assignment();
revoke all on function public.vx_schedule,public.vx_register,public.vx_record,public.vx_job,public.vx_progress from public,anon;
grant execute on function public.vx_schedule,public.vx_register,public.vx_record,public.vx_job,public.vx_progress to authenticated;
commit;
