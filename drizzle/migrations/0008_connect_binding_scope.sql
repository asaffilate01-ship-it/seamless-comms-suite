-- Preserve the existing Dishbee hierarchy. MealDeck requires its own explicit
-- connectProduct metadata, bridge credential, scope and external workspace.
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF to_regclass('public.sales_sequence_actions') IS NULL OR EXISTS(SELECT FROM public.product_connections)
 THEN RAISE EXCEPTION 'Reconcile Connect bindings before 0008'; END IF;
END $$;
create or replace function public.connect_authorised(p_tenant uuid,p_product text,p_external text,p_capability text)
returns boolean language sql stable set search_path=public,pg_temp as $$
 select exists(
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
 );
$$;
revoke all on function public.connect_authorised from public,anon,authenticated;
grant execute on function public.connect_authorised to service_role;
