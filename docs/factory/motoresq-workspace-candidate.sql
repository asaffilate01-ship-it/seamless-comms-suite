-- Forward-only candidate for a tracked migration. Rehearse first; apply once.
-- Owner decision of 25 December 2026: one dedicated MotoResQ workspace, prepared
-- but not live. Inserts exactly four rows: an organisation, a draft tenant, a
-- requested (not activated) all-road-aid assignment with launch_status draft, and
-- a disabled, unverified connection record with no credential and no capability.
-- No members, administrators, services, jobs, events, prices or provider access.
DO $motoresq$
DECLARE v_org uuid; v_tenant uuid; v_ref constant text := 'dcrdsarvdlqfcicgwymq';
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.product_catalogue WHERE product_key='all-road-aid') THEN
    RAISE EXCEPTION 'Product all-road-aid is missing. Stop and inspect.';
  END IF;
  IF EXISTS(SELECT 1 FROM public.organisations WHERE slug ~* 'moto-?resq' OR name ~* 'moto\s*resq')
     OR EXISTS(SELECT 1 FROM public.tenants WHERE slug ~* 'moto-?resq' OR name ~* 'moto\s*resq')
     OR EXISTS(SELECT 1 FROM public.tenant_products WHERE product_key='all-road-aid'
          OR external_tenant_id=v_ref OR base_url ~* 'motoresq')
     OR EXISTS(SELECT 1 FROM public.product_connections WHERE product_key='all-road-aid'
          OR external_tenant_id=v_ref OR base_url ~* 'motoresq' OR metadata->>'connectProduct'='motoresq') THEN
    RAISE EXCEPTION 'A MotoResQ workspace or reference already exists. Stop and inspect.';
  END IF;

  INSERT INTO public.organisations(name,slug,country_code,billing_currency)
    VALUES('MotoResQ','motoresq','GB','GBP') RETURNING id INTO v_org;
  INSERT INTO public.tenants(name,slug,organisation_id,country_code,currency,timezone,status)
    VALUES('MotoResQ','motoresq',v_org,'GB','GBP','Europe/London','draft') RETURNING id INTO v_tenant;
  INSERT INTO public.tenant_products(tenant_id,product_key,status,launch_status)
    VALUES(v_tenant,'all-road-aid','requested','draft');
  INSERT INTO public.product_connections(tenant_id,product_key,external_tenant_id,base_url,status,capabilities,metadata)
    VALUES(v_tenant,'all-road-aid',v_ref,'https://motoresq.co.uk','disabled','{}'::text[],
           jsonb_build_object('connectProduct','motoresq'));

  IF EXISTS(SELECT 1 FROM public.tenant_members WHERE tenant_id=v_tenant)
     OR EXISTS(SELECT 1 FROM public.organisation_members WHERE organisation_id=v_org)
     OR EXISTS(SELECT 1 FROM public.tenant_services WHERE tenant_id=v_tenant)
     OR EXISTS(SELECT 1 FROM public.provisioning_jobs WHERE tenant_id=v_tenant)
     OR EXISTS(SELECT 1 FROM public.platform_events WHERE tenant_id=v_tenant)
     OR EXISTS(SELECT 1 FROM public.tenant_products WHERE tenant_id=v_tenant AND (activated_at IS NOT NULL OR status<>'requested' OR launch_status<>'draft'))
     OR EXISTS(SELECT 1 FROM public.product_connections WHERE tenant_id=v_tenant AND (status<>'disabled' OR last_verified_at IS NOT NULL
          OR credential_hash IS NOT NULL OR credential_suffix IS NOT NULL OR credential_expires_at IS NOT NULL OR cardinality(capabilities)<>0)) THEN
    RAISE EXCEPTION 'MotoResQ workspace is not inert';
  END IF;
END $motoresq$;
