begin;
-- Requires pgcrypto at enrolment/sync. Never install extensions on behalf of a tenant.
create table public.vx_devices(
 tenant_id uuid not null references public.tenants(id), officer uuid not null references auth.users(id),
 device_id uuid primary key default gen_random_uuid(), enrolled timestamptz not null default clock_timestamp(),
 approved timestamptz, approved_by uuid, revoked timestamptz, revoked_by uuid,
 unique(tenant_id,officer,device_id)
);
create table aegis_private.vx_keys(
 device_id uuid primary key references public.vx_devices, secret bytea not null check(length(secret)=32)
);
create table aegis_private.vx_passes(
 tenant_id uuid not null, checkpoint_id uuid not null, digest bytea primary key,
 issued timestamptz not null default clock_timestamp(), issuer uuid not null, spent uuid,
 foreign key(tenant_id,checkpoint_id) references public.aegis_checkpoints(tenant_id,id)
);
create index vx_pass_lookup on aegis_private.vx_passes(tenant_id,checkpoint_id);
alter table public.vx_points add column one_use boolean not null default false;
grant select(one_use) on public.vx_points to authenticated;

-- Receipts are separate from live fixes. No bearer tag or invalid coordinates are retained.
create table public.vx_patrol_receipts(
 tenant_id uuid not null, officer uuid not null, device_id uuid not null,
 operation_id uuid not null, checkpoint_id uuid not null, request_id uuid not null,
 fingerprint bytea not null, sampled timestamptz not null, received timestamptz not null,
 method text not null, one_use boolean not null, accuracy float8, distance_m int,
 lat float8, lon float8, result text not null check(result in ('matched','review','rejected')),
 reason text not null, decision text check(decision in ('confirmed','disputed')),
 reviewer uuid, decided timestamptz, review_note text,
 primary key(tenant_id,officer,request_id),
 foreign key(tenant_id,officer,device_id) references public.vx_devices(tenant_id,officer,device_id),
 foreign key(tenant_id,operation_id) references public.aegis_operations(tenant_id,id),
 foreign key(tenant_id,checkpoint_id) references public.aegis_checkpoints(tenant_id,id)
);
create index vx_receipt_recent on public.vx_patrol_receipts(tenant_id,received desc);
create index vx_receipt_sample on public.vx_patrol_receipts(operation_id,checkpoint_id,sampled);
alter table public.vx_devices enable row level security;
alter table public.vx_patrol_receipts enable row level security;
alter table aegis_private.vx_keys enable row level security;
alter table aegis_private.vx_passes enable row level security;
revoke all on public.vx_devices,public.vx_patrol_receipts,aegis_private.vx_keys,aegis_private.vx_passes from public,anon,authenticated;
grant select on public.vx_devices,public.vx_patrol_receipts to authenticated;
create policy vx_device_read on public.vx_devices for select to authenticated using (
 public.aegis_member_access(tenant_id,true) or (officer=auth.uid() and public.aegis_member_access(tenant_id)
 and exists(select 1 from public.tenant_members m where m.tenant_id=vx_devices.tenant_id and m.user_id=auth.uid() and m.role::text='agent')));
create policy vx_receipt_read on public.vx_patrol_receipts for select to authenticated using (
 exists(select 1 from public.aegis_operations o where o.id=operation_id and o.tenant_id=vx_patrol_receipts.tenant_id)
 and (public.aegis_member_access(tenant_id,true) or (officer=auth.uid() and exists(
 select 1 from public.tenant_members m where m.tenant_id=vx_patrol_receipts.tenant_id and m.user_id=auth.uid() and m.role::text='agent'))));

create function public.vx_enrol(t uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare d uuid; k bytea; ext name;
begin
 select n.nspname into ext from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='pgcrypto';
 if not found then raise exception 'pgcrypto required'; end if;
 execute format('select %I.gen_random_bytes(32)',ext) into k;
 perform 1 from public.tenant_members where tenant_id=t and user_id=auth.uid() and role::text in ('owner','admin','agent') for update;
 if not found or not public.aegis_member_access(t) then raise exception 'Officer required'; end if;
 if (select count(*) from public.vx_devices where tenant_id=t and officer=auth.uid() and revoked is null)>=5 then
  raise exception 'Revoke unused devices first';
 end if;
 insert into public.vx_devices(tenant_id,officer) values(t,auth.uid()) returning device_id into d;
 insert into aegis_private.vx_keys values(d,k);
 return jsonb_build_object('device',d,'secret',encode(k,'base64'));
end $$;

create function public.vx_device_action(t uuid,d uuid,action text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.aegis_member_access(t,true) then raise exception 'Administrator required'; end if;
 if action='approve' then
  update public.vx_devices set approved=clock_timestamp(),approved_by=auth.uid()
   where tenant_id=t and device_id=d and officer<>auth.uid() and approved is null and revoked is null;
 elsif action='revoke' then
  update public.vx_devices set revoked=clock_timestamp(),revoked_by=auth.uid()
   where tenant_id=t and device_id=d and revoked is null;
 else raise exception 'Unknown device action'; end if;
 if not found then raise exception 'Check device state and independent approval'; end if;
 if action='revoke' then delete from aegis_private.vx_keys where device_id=d; end if;
end $$;

-- Conversion permanently retires this point's printed tag. Other points remain unchanged.
create function public.vx_issue_pass(t uuid,cp uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare token uuid:=gen_random_uuid();
begin
 if not public.aegis_member_access(t,true) then raise exception 'Administrator required'; end if;
 update public.vx_points p set one_use=true,digest=sha256(uuid_send(gen_random_uuid()))
 from public.aegis_checkpoints c where p.tenant_id=t and p.checkpoint_id=cp and p.method in ('QR','NFC')
 and c.id=cp and c.tenant_id=t and c.status='active';
 if not found then raise exception 'Active QR or NFC point required'; end if;
 insert into aegis_private.vx_passes(tenant_id,checkpoint_id,digest,issuer)
 values(t,cp,sha256(convert_to(token::text,'UTF8')),auth.uid());
 return token;
end $$;

-- Legacy clients cannot downgrade an enrolled officer or a converted checkpoint.
create function aegis_private.vx_require_device() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.checkpoint_id is not null and (
 exists(select from public.vx_devices where tenant_id=new.tenant_id and officer=new.officer)
 or exists(select from public.vx_points where checkpoint_id=new.checkpoint_id and one_use)
 or exists(select from public.vx_patrol_receipts where tenant_id=new.tenant_id and officer=new.officer and request_id=new.request_id))
 then raise exception 'Use signed patrol submission'; end if;
 return new;
end $$;
revoke all on function aegis_private.vx_require_device() from public,anon,authenticated;
create trigger vx_require_device before insert on public.vx_fixes for each row execute function aegis_private.vx_require_device();

create function public.vx_submit(payload text,mac text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 j jsonb; t uuid; u uuid:=auth.uid(); d uuid; op uuid; cp uuid; req uuid;
 device public.vx_devices; prev public.vx_patrol_receipts; point public.vx_points;
 secret_key bytea; expected bytea; ext name; fp bytea; site uuid; slot public.vx_rota; stage text;
 stamp timestamptz; arrived timestamptz; started timestamptz; finished timestamptz;
 x float8; y float8; acc float8; metres float8; token bytea; live boolean;
 verdict text:='rejected'; why text; single_pass boolean:=false;
begin
 if (octet_length(payload) between 100 and 1600 and mac ~ '^[0-9a-f]{64}$') is not true then raise exception 'Invalid envelope'; end if;
 j:=payload::jsonb; t:=(j->>'t')::uuid; d:=(j->>'device')::uuid;
 if u is null or (j->>'user')::uuid is distinct from u or j->>'v' is distinct from '1'
 or not public.aegis_member_access(t) then raise exception 'Officer required'; end if;
 perform 1 from public.tenant_members m join public.tenant_products p using(tenant_id)
 where m.tenant_id=t and m.user_id=u and m.role::text in ('owner','admin','agent')
 and p.product_key='aegis-command' and p.status='active' for share of m,p;
 if not found then raise exception 'Officer required'; end if;
 select * into device from public.vx_devices where tenant_id=t and officer=u and device_id=d
 and approved is not null and revoked is null for share;
 if not found then raise exception 'Approved device required'; end if;
 select secret into strict secret_key from aegis_private.vx_keys where device_id=d;
 select n.nspname into strict ext from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='pgcrypto';
 execute format('select %I.hmac($1,$2,''sha256'')',ext) into expected using convert_to(payload,'UTF8'),secret_key;
 if sha256(expected) is distinct from sha256(decode(mac,'hex')) then raise exception 'Invalid device proof'; end if;
 fp:=sha256(convert_to(payload,'UTF8'));
 op:=(j->>'op')::uuid; cp:=(j->>'cp')::uuid; req:=(j->>'req')::uuid;
 if req is null then raise exception 'Request ID required'; end if;
 select * into slot from public.vx_rota where operation_id=op and tenant_id=t and officer=u for update;
 if not found then raise exception 'Assignment required'; end if;
 select parent_id,status into site,stage from public.aegis_operations where tenant_id=t and id=op and assigned_user_id=u
 and (area not in ('close-protection','journey','investigations') or public.aegis_member_access(t,true));
 if not found then raise exception 'Assignment required'; end if;
 select * into prev from public.vx_patrol_receipts where tenant_id=t and officer=u and request_id=req;
 if found then
  if prev.fingerprint<>fp then raise exception 'Request already used'; end if;
  return jsonb_build_object('req',req,'result',prev.result,'reason',prev.reason,'fingerprint',encode(fp,'hex'));
 end if;
 if exists(select from public.vx_fixes where tenant_id=t and officer=u and request_id=req)
 or exists(select from public.aegis_field_events where tenant_id=t and actor=u and request_id=req)
 then raise exception 'Request already used'; end if;

 select p.* into point
 from public.vx_points p join public.aegis_checkpoints c on c.id=p.checkpoint_id
 join public.aegis_operations s on s.id=c.site_id
 where p.tenant_id=t and c.site_id=site and p.checkpoint_id=cp for share of p,c,s;
 if not found then raise exception 'Assigned checkpoint required'; end if;
 select c.status='active' and s.status='active' into live from public.aegis_checkpoints c join public.aegis_operations s on s.id=c.site_id where c.id=cp;
 select min(recorded_at) filter(where kind='attendance_in'),min(recorded_at) filter(where kind='attendance_out')
 into started,finished from public.aegis_field_events where tenant_id=t and operation_id=op and actor=u;
 arrived:=clock_timestamp();
 if (j->>'stamp' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$') is not true then raise exception 'Invalid timestamp'; end if;
 stamp:=(j->>'stamp')::timestamptz;
 x:=(j->>'x')::float8; y:=(j->>'y')::float8; acc:=(j->>'acc')::float8;
 token:=sha256(convert_to(j->>'tag','UTF8'));
 if not live or stage not in ('active','completed') then why:='inactive';
 elsif started is null or stamp<started or stamp<slot.starts or stamp>=slot.ends or stamp<device.approved
 or stamp>=finished then why:='outside_attendance';
 elsif stamp>arrived+interval '5 seconds' or stamp<arrived-interval '24 hours' then why:='clock_window';
 elsif (x between -90 and 90 and y between -180 and 180 and acc>0 and acc<=50) is not true then why:='accuracy';
 elsif point.method is distinct from j->>'method' or (not point.one_use and point.digest is distinct from token) then why:='tag_mismatch';
 elsif exists(select from public.vx_patrol_receipts where operation_id=op and checkpoint_id=cp and result<>'rejected'
  and sampled between stamp-interval '3 seconds' and stamp+interval '3 seconds')
 or exists(select from public.vx_fixes where operation_id=op and checkpoint_id=cp
  and sampled between stamp-interval '3 seconds' and stamp+interval '3 seconds') then why:='repeat_scan';
 else
  metres:=12742000*asin(sqrt(least(1.0,sin(radians(x-point.lat)/2)^2+cos(radians(x))*cos(radians(point.lat))*sin(radians(y-point.lon)/2)^2)));
  if metres+acc>point.radius then why:='perimeter';
  elsif point.one_use then
   update aegis_private.vx_passes set spent=req where tenant_id=t and checkpoint_id=cp and digest=token
    and spent is null and stamp>=issued and stamp<issued+interval '10 minutes';
   single_pass:=found;
   if not single_pass then why:='invalid_or_spent_pass'; end if;
  end if;
  if why is null then
   if finished is not null or stage<>'active' or arrived>=slot.ends then verdict:='review'; why:='shift_closed';
   elsif stamp<arrived-interval '45 seconds' or j->>'offline' is distinct from 'false' then verdict:='review'; why:='delayed';
   else
    verdict:='matched'; why:='within_window';
    insert into public.aegis_field_events(tenant_id,operation_id,checkpoint_id,kind,note,request_id)
    values(t,op,cp,'checkpoint_observation','Vardelyx • device proof • '||point.method||' • GPS perimeter matched',req);
   end if;
  end if;
 end if;
 if verdict='rejected' then x:=null; y:=null; acc:=null; metres:=null; end if;
 insert into public.vx_patrol_receipts(tenant_id,officer,device_id,operation_id,checkpoint_id,request_id,fingerprint,sampled,received,
 method,one_use,accuracy,distance_m,lat,lon,result,reason)
 values(t,u,d,op,cp,req,fp,stamp,arrived,point.method,point.one_use,acc,round(metres),x,y,verdict,why);
 return jsonb_build_object('req',req,'result',verdict,'reason',why,'fingerprint',encode(fp,'hex'));
end $$;

create function public.vx_decide(t uuid,u uuid,req uuid,outcome text,note text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.aegis_member_access(t,true) or auth.uid()=u or (length(trim(note)) between 4 and 300
 and outcome in ('confirmed','disputed')) is not true then raise exception 'Independent administrator and reason required'; end if;
 update public.vx_patrol_receipts set decision=outcome,reviewer=auth.uid(),decided=clock_timestamp(),review_note=trim(note)
 where tenant_id=t and officer=u and request_id=req and result='review' and decision is null;
 if not found then raise exception 'Refresh review queue'; end if;
end $$;

revoke all on function public.vx_enrol,public.vx_device_action,public.vx_issue_pass,public.vx_submit,public.vx_decide from public,anon;
grant execute on function public.vx_enrol,public.vx_device_action,public.vx_issue_pass,public.vx_submit,public.vx_decide to authenticated;
commit;
