-- Separately reviewed change after 0035. Do not include in the 0035 installer.
-- No binding, role, capability, account or route is created here.
do $policy$
declare
  baseline text := $baseline$select exists(
   select 1 from public.tenant_services s
   join public.tenants t on t.id=s.tenant_id and t.status='active'
   join public.tenant_products p on p.tenant_id=s.tenant_id and p.status='active'
   join public.product_connections b on b.tenant_id=p.tenant_id and b.product_key=p.product_key
   where s.tenant_id=p_tenant and s.service_key='omniqora.connect'
    and (s.status='active' or (s.status='trial' and s.valid_until is not null))
    and s.valid_from<=now() and (s.valid_until is null or s.valid_until>now())
    and p.product_key=case p_product when 'unipathways' then 'unipathway'
      when 'motoresq' then 'all-road-aid' when 'epos' then 'dishbee' when 'mealdeck' then 'dishbee' else p_product end
    and coalesce(b.metadata->>'connectProduct',p.product_key)=p_product
    and p.external_tenant_id=p_external and b.external_tenant_id=p_external
    and (b.credential_expires_at is null or b.credential_expires_at>now())
    and (p_product not in ('lawquo','formationgenie','mealdeck') or p_capability='communication_event')
    and b.status='connected' and b.last_verified_at is not null and b.last_verified_at<=now()
    and p_capability=any(b.capabilities)
 );$baseline$;
  target regprocedure := 'public.connect_authorised(uuid,text,text,text)'::regprocedure;
  original text;
begin
  if to_regclass('public.connect_service_journal') is null or
     to_regprocedure('public.connect_service_append(uuid,text,text,text,text,text,uuid,integer,uuid,text,text,jsonb,integer)') is null
  then raise exception 'Install and verify 0035 first'; end if;
  select pg_get_functiondef(oid) into original from pg_proc
    where oid=target and not prosecdef and prolang=(select oid from pg_language where lanname='sql')
    and btrim(prosrc, E' \t\r\n')=baseline;
  if original is null then raise exception 'Review Connect predicate drift'; end if;
  execute replace(original, $old$or p_capability='communication_event')$old$,
    $new$or p_capability='communication_event'
      or (p_product='mealdeck' and p_capability='whatsapp.service'
          and 'communication_event'=any(b.capabilities)
          and b.metadata->'mealDeckWhatsAppReviewed'='true'::jsonb))$new$);
end $policy$;
