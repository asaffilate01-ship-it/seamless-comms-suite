begin;
-- The challenge never grants authority. Only the server verifier may write a verdict.
create table aegis_private.vx_challenges(
 device_id uuid primary key references public.vx_devices,
 nonce uuid not null unique default gen_random_uuid(),
 issued timestamptz not null default clock_timestamp()
);
create table aegis_private.vx_apple_keys(
 device_id uuid primary key references public.vx_devices,
 key_id text not null unique, pem text not null, counter bigint not null check(counter>=0)
);
create table aegis_private.vx_verifications(
 device_id uuid not null references public.vx_devices,
 verified timestamptz not null, provider text not null check(provider in ('play-strong','apple-production')),
 primary key(device_id,verified)
);
alter table aegis_private.vx_challenges enable row level security;
alter table aegis_private.vx_apple_keys enable row level security;
alter table aegis_private.vx_verifications enable row level security;
revoke all on aegis_private.vx_challenges,aegis_private.vx_apple_keys,aegis_private.vx_verifications from public,anon,authenticated;
alter table public.vx_devices add column integrity_provider text, add column integrity_at timestamptz;
alter table public.vx_patrol_receipts add column integrity_provider text, add column integrity_at timestamptz;
-- This is a recent registration check, never a claim of trusted coordinates.
create function aegis_private.vx_attach_integrity() returns trigger language plpgsql security definer set search_path='' as $$
begin
 select provider,verified into new.integrity_provider,new.integrity_at
 from aegis_private.vx_verifications
 where device_id=new.device_id and verified<=new.sampled and verified>new.sampled-interval '12 hours'
 order by verified desc limit 1;
 return new;
end $$;
revoke all on function aegis_private.vx_attach_integrity from public,anon,authenticated;
create trigger vx_integrity_receipt before insert on public.vx_patrol_receipts for each row execute function aegis_private.vx_attach_integrity();

create function public.vx_challenge(t uuid,d uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare challenge uuid;
begin
 if not public.aegis_member_access(t) or not exists(
 select 1 from public.vx_devices v join public.tenant_members m on m.tenant_id=t and m.user_id=v.officer
 where v.tenant_id=t and v.device_id=d and v.officer=auth.uid() and v.revoked is null
 and m.role::text in ('admin','owner','agent')) then raise exception 'Device unavailable'; end if;
 insert into aegis_private.vx_challenges(device_id) values(d)
 on conflict(device_id) do update set nonce=excluded.nonce,issued=excluded.issued returning nonce into challenge;
 return jsonb_build_object('nonce',challenge,'keyId',(select key_id from aegis_private.vx_apple_keys where device_id=d));
end $$;

create function public.vx_integrity_context(t uuid,u uuid,d uuid,n uuid,proof text) returns jsonb language plpgsql security definer set search_path='' as $$
declare k bytea; schema_name name; answer bytea; ios aegis_private.vx_apple_keys;
begin
 select s.secret into k from public.vx_devices v join aegis_private.vx_keys s using(device_id)
 join aegis_private.vx_challenges c using(device_id)
 join public.tenant_members m on m.user_id=v.officer and m.tenant_id=v.tenant_id
 join public.tenant_products p on p.tenant_id=v.tenant_id and p.product_key='aegis-command'
 where v.tenant_id=t and v.officer=u and v.device_id=d and v.revoked is null
 and p.status='active' and m.role::text in ('owner','admin','agent')
 and c.nonce=n and c.issued>clock_timestamp()-interval '2 minutes'
 for share of v,m,p;
 if not found or (proof ~ '^[0-9a-f]{64}$') is not true then raise exception 'Invalid challenge'; end if;
 select ns.nspname into strict schema_name from pg_extension e join pg_namespace ns on ns.oid=e.extnamespace where e.extname='pgcrypto';
 execute format('select %I.hmac($1,$2,''sha256'')',schema_name) into answer
 using convert_to('vx-integrity-v1|'||t||'|'||u||'|'||d||'|'||n,'UTF8'),k;
 if sha256(answer) is distinct from sha256(decode(proof,'hex')) then raise exception 'Invalid device proof'; end if;
 select * into ios from aegis_private.vx_apple_keys where device_id=d;
 return jsonb_build_object('keyId',ios.key_id,'pem',ios.pem,'counter',ios.counter);
end $$;

create function public.vx_integrity_finish(t uuid,u uuid,d uuid,n uuid,proof text,kind text,kid text,pub text,seq bigint)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare prior jsonb; checked timestamptz;
begin
 perform 1 from public.vx_devices where device_id=d and tenant_id=t and officer=u and revoked is null
 and (integrity_provider is null or integrity_provider=kind) for update;
 if not found then raise exception 'Device unavailable'; end if;
 prior:=public.vx_integrity_context(t,u,d,n,proof);
 delete from aegis_private.vx_challenges where device_id=d and nonce=n and issued>clock_timestamp()-interval '2 minutes';
 if not found then raise exception 'Expired challenge'; end if;
 if kind='apple-production' then
  if prior->>'keyId' is null then
   if seq is distinct from 0 or length(pub)>1024 then raise exception 'Invalid registration'; end if;
   insert into aegis_private.vx_apple_keys values(d,kid,pub,0);
  else
   update aegis_private.vx_apple_keys set counter=seq where device_id=d and key_id=kid and counter<seq;
   if not found then raise exception 'Invalid assertion counter'; end if;
  end if;
 end if;
 checked:=clock_timestamp();
 insert into aegis_private.vx_verifications values(d,checked,kind);
 update public.vx_devices set integrity_provider=kind,integrity_at=checked where device_id=d;
 return checked;
end $$;
revoke all on function public.vx_challenge,public.vx_integrity_context,public.vx_integrity_finish from public,anon,authenticated;
grant execute on function public.vx_challenge to authenticated;
grant execute on function public.vx_integrity_context,public.vx_integrity_finish to service_role;
commit;
