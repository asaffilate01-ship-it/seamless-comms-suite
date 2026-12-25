-- Scoped rollback for tracked entry 0034 (motoresq-workspace). Written before it
-- was applied, from the hosted state read at 21:46 UTC on 25 December 2026, when
-- no MotoResQ organisation, tenant, assignment or connection existed. Run inside
-- one transaction. It removes only the four rows 0034 inserts, refuses once the
-- workspace holds anything else or has been verified, activated or given a
-- credential, and does not touch the ledger.
DO $$
DECLARE v_org uuid; v_tenant uuid; r record; n bigint;
BEGIN
  SELECT t.id,t.organisation_id INTO STRICT v_tenant,v_org FROM public.tenants t
    JOIN public.organisations o ON o.id=t.organisation_id WHERE t.slug='motoresq' AND o.slug='motoresq' AND t.status='draft';
  IF (SELECT count(*) FROM public.tenants WHERE organisation_id=v_org)<>1
     OR (SELECT count(*) FROM public.tenant_products WHERE tenant_id=v_tenant AND product_key='all-road-aid' AND status='requested' AND launch_status='draft' AND activated_at IS NULL)<>1
     OR (SELECT count(*) FROM public.tenant_products WHERE tenant_id=v_tenant)<>1
     OR (SELECT count(*) FROM public.product_connections WHERE tenant_id=v_tenant AND status='disabled' AND last_verified_at IS NULL AND credential_hash IS NULL)<>1
     OR (SELECT count(*) FROM public.product_connections WHERE tenant_id=v_tenant)<>1 THEN
    RAISE EXCEPTION 'MotoResQ workspace is in use; rollback refused';
  END IF;
  FOR r IN SELECT c.conrelid::regclass::text rel, a.attname col, c.confrelid::regclass::text target
             FROM pg_catalog.pg_constraint c JOIN pg_catalog.pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
            WHERE c.contype='f' AND c.confrelid IN ('public.tenants'::regclass,'public.organisations'::regclass)
              AND c.conrelid NOT IN ('public.tenants'::regclass,'public.tenant_products'::regclass,'public.product_connections'::regclass)
  LOOP
    EXECUTE format('SELECT count(*) FROM %s WHERE %I=$1', r.rel, r.col)
      INTO n USING CASE WHEN r.target IN ('tenants','public.tenants') THEN v_tenant ELSE v_org END;
    IF n>0 THEN RAISE EXCEPTION 'MotoResQ workspace is in use (%); rollback refused', r.rel; END IF;
  END LOOP;
  DELETE FROM public.product_connections WHERE tenant_id=v_tenant;
  DELETE FROM public.tenant_products WHERE tenant_id=v_tenant;
  DELETE FROM public.tenants WHERE id=v_tenant;
  DELETE FROM public.organisations WHERE id=v_org;
END $$;
