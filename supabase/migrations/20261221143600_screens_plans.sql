begin;
-- Trusted platform provisioning only. No self-service commercial grants.
create table public.oq_screen_plans(
 tenant_id uuid primary key references public.tenants(id) on delete cascade,
 edition text not null check(edition in ('pilot','starter','business','professional','enterprise','franchise','white_label','addon')),
 capacity integer not null check(capacity between 1 and 10000),
 valid_until timestamptz not null, enabled boolean not null default false,
 reseller_ref text, subscription_ref text unique, customer_ref text, price_ref text,
 synced_at timestamptz,
 check((subscription_ref is null and customer_ref is null and price_ref is null)
 or (subscription_ref is not null and customer_ref is not null and price_ref is not null and edition<>'pilot'))
);
alter table public.oq_screen_plans enable row level security;
revoke all on public.oq_screen_plans from public,anon,authenticated;
grant select,insert,update on public.oq_screen_plans to service_role;

alter function public.oq_screens(uuid,text,jsonb) rename to oq_screen_editor_internal;
alter function public.oq_player(text,text,uuid) rename to oq_screen_device_internal;
revoke all on function public.oq_screen_editor_internal(uuid,text,jsonb), public.oq_screen_device_internal(text,text,uuid) from public,anon,authenticated;

create function public.oq_screens(t uuid,action text,p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare plan public.oq_screen_plans; allowed boolean; result jsonb;
begin
 if not exists(select 1 from public.tenant_members where tenant_id=t and user_id=auth.uid() and role::text in ('owner','admin','agent')) then raise exception 'Screen access denied'; end if;
 if action='register' then
   select * into plan from public.oq_screen_plans where tenant_id=t for update;
 else
   select * into plan from public.oq_screen_plans where tenant_id=t;
 end if;
 allowed:=coalesce(plan.enabled and plan.valid_until>now(),false);
 if action not in ('read','withdraw','revoke') and not allowed then raise exception 'Screens edition inactive'; end if;
 if action='register' and (select count(*) from public.oq_displays where tenant_id=t and revoked_at is null and (credential is not null or expires>now()))>=plan.capacity then
   raise exception 'Screen limit reached';
 end if;
 result:=public.oq_screen_editor_internal(t,action,p);
 if action='read' then
   return result||jsonb_build_object('plan',jsonb_build_object('edition',plan.edition,'active',allowed,'capacity',plan.capacity,'until',plan.valid_until));
 end if;
 return result;
end $$;

create function public.oq_player(secret text,code text default null,rendered uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare plan public.oq_screen_plans; result jsonb; brand text;
begin
 if secret is null or secret !~ '^[a-f0-9]{64}$' or (code is not null and length(code)>16) then return '{"denied":true}'::jsonb; end if;
 select p.* into plan from public.oq_displays d join public.oq_screen_plans p on p.tenant_id=d.tenant_id
 where d.revoked_at is null and ((code is null and d.credential=sha256(convert_to(secret,'UTF8')))
 or (code is not null and d.code_hash=sha256(convert_to(upper(trim(code)),'UTF8')) and d.expires>now()));
 if not found then return '{"denied":true}'::jsonb; end if;
 if not plan.enabled or plan.valid_until<=now() then
   if code is not null then return '{"denied":true}'::jsonb; end if;
   return jsonb_build_object('generatedAt',now(),'items','[]'::jsonb,'paused',true);
 end if;
 result:=public.oq_screen_device_internal(secret,code,rendered);
 if result ? 'denied' then return result; end if;
 if plan.edition in ('franchise','white_label') then
   select left(brand_name,40) into brand from public.tenant_branding where tenant_id=plan.tenant_id;
 end if;
 return result||jsonb_build_object('brand',brand,'until',plan.valid_until);
end $$;
revoke all on function public.oq_screens(uuid,text,jsonb),public.oq_player(text,text,uuid) from public,anon,authenticated;
grant execute on function public.oq_screens(uuid,text,jsonb) to authenticated;
grant execute on function public.oq_player(text,text,uuid) to anon,authenticated;
commit;
