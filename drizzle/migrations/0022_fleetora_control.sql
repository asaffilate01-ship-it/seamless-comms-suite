-- Forward-only candidate for a tracked migration. Rehearse first; apply once.
-- Restores the seven Fleetora control-plane functions the Tenant Factory calls,
-- with the four empty tables and the readiness report they need, from the
-- reviewed sources named below. This installs definitions only: nothing is
-- called and no row is written. Function bodies are the reviewed text with
-- CREATE instead of CREATE OR REPLACE / IF NOT EXISTS, so any pre-existing
-- object stops the run, except for the differences listed here, each of which
-- is narrower than the source:
--   * The readiness report reads dispatch exceptions only when that table
--     exists. While it is absent the report says so and neither cutover is eligible.
--   * Cutover approvals carry plain account ids instead of references into the
--     managed accounts table, so nothing is attached to sign-in data.
--   * Signed-in users get read access only on every table. Requests and reviews
--     go through the functions; the browser cannot write these tables directly.
--   * The trigger that marked a landlord active when a tenant was bound is not
--     restored. Nothing here activates anything on its own.
-- Not restored: the catalogue and blueprint rows of the first source (they
-- would overwrite existing product identities), the dispatch and operations
-- functions, and the replacement of get_tenant_product_readiness, which stays as it is.
DO $$
BEGIN
  IF to_regclass('public.landlord_instances') IS NOT NULL
     OR to_regclass('public.landlord_instance_tenants') IS NOT NULL
     OR to_regclass('public.routing_shadow_evaluations') IS NOT NULL
     OR to_regclass('public.fleetora_cutover_approvals') IS NOT NULL
     OR EXISTS(SELECT 1 FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN (
       'get_fleetora_migration_readiness','get_fleetora_operator_state','platform_create_landlord_instance',
       'platform_bind_fleetora_tenant','platform_request_fleetora_cutover','platform_review_fleetora_cutover',
       'platform_set_fleetora_migration_mode','platform_set_fleetora_feature_authority',
       'activate_fleetora_landlord_from_binding')) THEN
    RAISE EXCEPTION 'Check Fleetora control hosted baseline';
  END IF;
  IF to_regprocedure('public.is_platform_admin(uuid)') IS NULL
     OR to_regprocedure('public.is_tenant_member(uuid,uuid)') IS NULL
     OR to_regprocedure('public.is_organisation_member(uuid,uuid)') IS NULL
     OR to_regprocedure('public.can_write(uuid,uuid)') IS NULL
     OR to_regprocedure('public.get_tenant_product_readiness(uuid,text)') IS NULL
     OR to_regprocedure('public.platform_apply_blueprint(uuid,text)') IS NULL
     OR to_regprocedure('public.platform_set_tenant_product_runtime(uuid,text,text,text,jsonb)') IS NULL
     OR to_regprocedure('public.platform_link_product(uuid,text,text,text,text[])') IS NULL
     OR to_regprocedure('public.platform_upsert_tenant_brand(uuid,text,text,text,boolean,text,jsonb)') IS NULL
     OR to_regprocedure('public.platform_set_branding(uuid,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Fleetora control prerequisites missing';
  END IF;
END $$;

-- Sources 20261004100000_fleetora_saas_factory_activation.sql (first three tables) and 20261004120000_fleetora_pilot_cutover_v4.sql (cutover approvals).
CREATE TABLE public.landlord_instances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instance_key text NOT NULL UNIQUE CHECK(instance_key ~ '^[a-z0-9][a-z0-9-]{1,99}$'),
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE RESTRICT,
  owner_organisation_id uuid NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK(length(name) BETWEEN 1 AND 160),
  region_key text NOT NULL REFERENCES public.region_packs(region_key) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','suspended','retired')),
  branding jsonb NOT NULL DEFAULT '{}'::jsonb,
  policy jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(id,product_key)
);

CREATE TABLE public.landlord_instance_tenants (
  landlord_instance_id uuid NOT NULL REFERENCES public.landlord_instances(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  variant_product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'provisioning' CHECK(status IN ('provisioning','active','suspended','migrating','failed')),
  migration_mode text NOT NULL DEFAULT 'shadow' CHECK(migration_mode IN ('disabled','shadow','read','write')),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(landlord_instance_id,tenant_id),
  UNIQUE(tenant_id,variant_product_key)
);

CREATE TABLE public.routing_shadow_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE RESTRICT,
  source_route_id text NOT NULL,
  candidate_engine text NOT NULL DEFAULT 'omniqora.native-routing.v1',
  source_distance_km numeric(12,3),
  candidate_distance_km numeric(12,3),
  stop_count integer NOT NULL CHECK(stop_count >= 0),
  sequence_match_ratio numeric(7,6) CHECK(sequence_match_ratio BETWEEN 0 AND 1),
  passed boolean NOT NULL,
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  evaluated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,product_key,source_route_id,candidate_engine)
);

CREATE TABLE public.fleetora_cutover_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE RESTRICT,
  target_mode text NOT NULL CHECK(target_mode IN ('read','write')),
  status text NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','approved','rejected','revoked','consumed')),
  reason text NOT NULL CHECK(length(reason) BETWEEN 10 AND 2000),
  evidence_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  requested_by uuid DEFAULT auth.uid(),
  requested_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX fleetora_cutover_scope_idx
  ON public.fleetora_cutover_approvals(tenant_id,product_key,target_mode,requested_at DESC);
CREATE INDEX landlord_instances_owner_idx ON public.landlord_instances(owner_organisation_id);

ALTER TABLE public.landlord_instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.landlord_instance_tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routing_shadow_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fleetora_cutover_approvals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.landlord_instances,public.landlord_instance_tenants,public.routing_shadow_evaluations,public.fleetora_cutover_approvals FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.landlord_instances,public.landlord_instance_tenants,public.routing_shadow_evaluations,public.fleetora_cutover_approvals TO service_role;
GRANT SELECT ON public.landlord_instances,public.landlord_instance_tenants,public.routing_shadow_evaluations,public.fleetora_cutover_approvals TO authenticated;

CREATE POLICY "landlord instances scoped read" ON public.landlord_instances FOR SELECT TO authenticated USING(
  public.is_platform_admin(auth.uid()) OR public.is_organisation_member(owner_organisation_id,auth.uid())
);
CREATE POLICY "landlord tenant bindings scoped read" ON public.landlord_instance_tenants FOR SELECT TO authenticated USING(
  public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid()) OR EXISTS(
    SELECT 1 FROM public.landlord_instances li
    WHERE li.id=landlord_instance_id AND public.is_organisation_member(li.owner_organisation_id,auth.uid())
  )
);
CREATE POLICY "routing shadow scoped read" ON public.routing_shadow_evaluations FOR SELECT TO authenticated USING(
  public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid())
);
CREATE POLICY "fleetora cutover scoped read" ON public.fleetora_cutover_approvals
FOR SELECT TO authenticated USING(
  public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid())
);

-- Source 20261004150000_fleetora_dispatch_hardening_v7.sql, with the dispatch-exception guard described above.
CREATE FUNCTION public.get_fleetora_migration_readiness(
  _tenant uuid,_product text DEFAULT 'fleetpulse-uae'
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  base jsonb; binding public.landlord_instance_tenants%rowtype;
  passed_count integer; failed_count integer; critical_count integer;
  read_approved boolean; write_approved boolean; service_request boolean;
  dispatch_evidence boolean;
BEGIN
  service_request := COALESCE(current_setting('request.jwt.claim.role',true),'')='service_role';
  IF NOT service_request AND NOT public.is_platform_admin(auth.uid()) AND NOT public.is_tenant_member(_tenant,auth.uid()) THEN
    RAISE EXCEPTION 'Tenant access denied';
  END IF;
  SELECT public.get_tenant_product_readiness(_tenant,_product) INTO base;
  SELECT * INTO binding FROM public.landlord_instance_tenants
   WHERE tenant_id=_tenant AND variant_product_key=_product;
  SELECT count(*) FILTER(WHERE passed),count(*) FILTER(WHERE NOT passed)
    INTO passed_count,failed_count FROM public.routing_shadow_evaluations
   WHERE tenant_id=_tenant AND product_key=_product;
  dispatch_evidence := to_regclass('public.dispatch_exceptions') IS NOT NULL;
  IF dispatch_evidence THEN
  SELECT count(*) INTO critical_count FROM public.dispatch_exceptions
   WHERE tenant_id=_tenant AND product_key=_product AND severity='critical' AND status IN ('open','acknowledged');
  END IF;
  SELECT EXISTS(SELECT 1 FROM public.fleetora_cutover_approvals
    WHERE tenant_id=_tenant AND product_key=_product AND target_mode='read' AND status='approved') INTO read_approved;
  SELECT EXISTS(SELECT 1 FROM public.fleetora_cutover_approvals
    WHERE tenant_id=_tenant AND product_key=_product AND target_mode='write' AND status='approved') INTO write_approved;
  RETURN base || jsonb_build_object(
    'landlordBound',binding.landlord_instance_id IS NOT NULL,
    'migrationMode',COALESCE(binding.migration_mode,'disabled'),
    'shadowPassed',COALESCE(passed_count,0),'shadowFailed',COALESCE(failed_count,0),
    'requiredShadowPasses',10,'dispatchEvidenceAvailable',dispatch_evidence,'blockingCriticalExceptions',COALESCE(critical_count,0),
    'readApprovalGranted',COALESCE(read_approved,false),'writeApprovalGranted',COALESCE(write_approved,false),
    'readCutoverEligible',COALESCE((base->>'ready')::boolean,false)
      AND binding.landlord_instance_id IS NOT NULL AND COALESCE(passed_count,0)>=10
      AND COALESCE(failed_count,0)=0 AND dispatch_evidence AND COALESCE(critical_count,0)=0 AND COALESCE(read_approved,false),
    'writeCutoverEligible',COALESCE((base->>'ready')::boolean,false)
      AND binding.landlord_instance_id IS NOT NULL AND binding.migration_mode='read'
      AND COALESCE(passed_count,0)>=10 AND COALESCE(failed_count,0)=0
      AND dispatch_evidence AND COALESCE(critical_count,0)=0 AND COALESCE(write_approved,false)
  );
END; $$;
REVOKE ALL ON FUNCTION public.get_fleetora_migration_readiness(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_fleetora_migration_readiness(uuid,text) TO authenticated,service_role;

-- Source 20261004214000_fleetora_operator_state_v9.sql.
CREATE FUNCTION public.get_fleetora_operator_state(
  _tenant uuid,_product text DEFAULT 'fleetpulse-uae'
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; is_admin boolean;
BEGIN
  is_admin := public.is_platform_admin(auth.uid());
  IF NOT is_admin AND NOT public.is_tenant_member(_tenant,auth.uid()) THEN
    RAISE EXCEPTION 'Tenant access denied';
  END IF;
  SELECT jsonb_build_object(
    'readiness',public.get_fleetora_migration_readiness(_tenant,_product),
    'featureAuthority',(
      SELECT jsonb_build_object(
        'authoritative',COALESCE((product.config->>'featureEntitlementsAuthoritative')::boolean,false),
        'entitlements',COALESCE(product.config->'featureEntitlements','[]'::jsonb)
      ) FROM public.tenant_products product
      WHERE product.tenant_id=_tenant AND product.product_key=_product
    ),
    'binding',(
      SELECT to_jsonb(binding) FROM public.landlord_instance_tenants binding
      WHERE binding.tenant_id=_tenant AND binding.variant_product_key=_product
    ),
    'landlords',COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id',instance.id,'instanceKey',instance.instance_key,'name',instance.name,
        'productKey',instance.product_key,'organisationId',instance.owner_organisation_id,
        'regionKey',instance.region_key,'status',instance.status,'branding',instance.branding
      ) ORDER BY instance.name)
      FROM public.landlord_instances instance
      WHERE instance.product_key='fleetora' AND (
        is_admin OR public.is_organisation_member(instance.owner_organisation_id,auth.uid())
      )
    ),'[]'::jsonb),
    'approvals',COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id',approval.id,'targetMode',approval.target_mode,'status',approval.status,
        'reason',approval.reason,'requestedAt',approval.requested_at,
        'reviewedAt',approval.reviewed_at,'reviewNote',approval.review_note
      ) ORDER BY approval.requested_at DESC)
      FROM public.fleetora_cutover_approvals approval
      WHERE approval.tenant_id=_tenant AND approval.product_key=_product
    ),'[]'::jsonb)
  ) INTO result;
  RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.get_fleetora_operator_state(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.get_fleetora_operator_state(uuid,text) TO authenticated;

-- Source 20261004100000_fleetora_saas_factory_activation.sql.
CREATE FUNCTION public.platform_create_landlord_instance(
  _instance_key text,_product text,_organisation uuid,_name text,_region text,
  _branding jsonb DEFAULT '{}'::jsonb,_policy jsonb DEFAULT '{}'::jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result uuid;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) AND NOT EXISTS(
    SELECT 1 FROM public.organisation_members
    WHERE organisation_id=_organisation AND user_id=auth.uid() AND role IN ('owner','admin')
  ) THEN RAISE EXCEPTION 'Landlord instance access denied'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.product_catalogue WHERE product_key=_product AND product_role='landlord') THEN
    RAISE EXCEPTION 'Landlord product required';
  END IF;
  INSERT INTO public.landlord_instances(instance_key,product_key,owner_organisation_id,name,region_key,status,branding,policy)
  VALUES(_instance_key,_product,_organisation,_name,_region,'draft',COALESCE(_branding,'{}'),COALESCE(_policy,'{}'))
  ON CONFLICT(instance_key) DO UPDATE SET
    name=EXCLUDED.name,branding=EXCLUDED.branding,policy=EXCLUDED.policy,updated_at=now()
  WHERE public.landlord_instances.product_key=EXCLUDED.product_key
    AND public.landlord_instances.owner_organisation_id=EXCLUDED.owner_organisation_id
  RETURNING id INTO result;
  IF result IS NULL THEN RAISE EXCEPTION 'Landlord instance key belongs to another owner or product'; END IF;
  RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.platform_create_landlord_instance(text,text,uuid,text,text,jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.platform_create_landlord_instance(text,text,uuid,text,text,jsonb,jsonb) TO authenticated,service_role;

CREATE FUNCTION public.platform_bind_fleetora_tenant(
  _landlord_instance uuid,_tenant uuid,_variant text,_external_tenant_id text,
  _base_url text,_brand_name text,_brand_slug text,_blueprint text DEFAULT 'fleetpulse-ae-starter'
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE instance public.landlord_instances%rowtype; connection_id uuid; brand_id uuid;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'Platform administrator required'; END IF;
  SELECT * INTO instance FROM public.landlord_instances WHERE id=_landlord_instance;
  IF NOT FOUND OR instance.product_key<>'fleetora' THEN RAISE EXCEPTION 'Fleetora landlord instance required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.product_catalogue WHERE product_key=_variant AND parent_product_key='fleetora') THEN
    RAISE EXCEPTION 'Fleetora experience variant required';
  END IF;
  PERFORM public.platform_apply_blueprint(_tenant,_blueprint);
  PERFORM public.platform_set_tenant_product_runtime(_tenant,_variant,'ae','en-AE',
    jsonb_build_object('landlordInstanceId',_landlord_instance,'migrationMode','shadow'));
  SELECT public.platform_link_product(_tenant,_variant,_external_tenant_id,_base_url,
    ARRAY['tenant.snapshot','events.write','usage.write','routing.shadow']) INTO connection_id;
  SELECT public.platform_upsert_tenant_brand(_tenant,_variant,_brand_name,_brand_slug,true,NULL,
    COALESCE(instance.branding,'{}')) INTO brand_id;
  PERFORM public.platform_set_branding(_tenant,
    COALESCE(instance.branding,'{}') || jsonb_build_object('brandName',_brand_name,
      'metadata',jsonb_build_object('landlordInstanceId',_landlord_instance,'variantProductKey',_variant)));
  INSERT INTO public.landlord_instance_tenants(landlord_instance_id,tenant_id,variant_product_key,status,migration_mode,config)
  VALUES(_landlord_instance,_tenant,_variant,'migrating','shadow',jsonb_build_object('externalTenantId',_external_tenant_id))
  ON CONFLICT(landlord_instance_id,tenant_id) DO UPDATE SET
    variant_product_key=EXCLUDED.variant_product_key,status='migrating',migration_mode='shadow',
    config=EXCLUDED.config,updated_at=now();
  RETURN jsonb_build_object('landlordInstanceId',_landlord_instance,'tenantId',_tenant,
    'variantProductKey',_variant,'connectionId',connection_id,'brandId',brand_id,'migrationMode','shadow');
END; $$;
REVOKE ALL ON FUNCTION public.platform_bind_fleetora_tenant(uuid,uuid,text,text,text,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.platform_bind_fleetora_tenant(uuid,uuid,text,text,text,text,text,text) TO authenticated,service_role;

-- Source 20261004120000_fleetora_pilot_cutover_v4.sql.
CREATE FUNCTION public.platform_request_fleetora_cutover(
  _tenant uuid,_product text,_target_mode text,_reason text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result uuid; readiness jsonb; current_mode text;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) AND NOT public.can_write(_tenant,auth.uid()) THEN
    RAISE EXCEPTION 'Tenant administrator required';
  END IF;
  IF _target_mode NOT IN ('read','write') THEN RAISE EXCEPTION 'Cutover target must be read or write'; END IF;
  IF length(trim(COALESCE(_reason,''))) NOT BETWEEN 10 AND 2000 THEN RAISE EXCEPTION 'Cutover reason is required'; END IF;
  SELECT migration_mode INTO current_mode FROM public.landlord_instance_tenants
   WHERE tenant_id=_tenant AND variant_product_key=_product;
  IF current_mode IS NULL THEN RAISE EXCEPTION 'Fleetora tenant binding required'; END IF;
  IF (_target_mode='read' AND current_mode<>'shadow') OR (_target_mode='write' AND current_mode<>'read') THEN
    RAISE EXCEPTION 'Cutover requests must follow shadow to read to write';
  END IF;
  SELECT public.get_fleetora_migration_readiness(_tenant,_product) INTO readiness;
  INSERT INTO public.fleetora_cutover_approvals(tenant_id,product_key,target_mode,reason,evidence_snapshot)
  VALUES(_tenant,_product,_target_mode,trim(_reason),readiness) RETURNING id INTO result;
  RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.platform_request_fleetora_cutover(uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.platform_request_fleetora_cutover(uuid,text,text,text) TO authenticated;

CREATE FUNCTION public.platform_review_fleetora_cutover(
  _approval uuid,_decision text,_note text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'Platform administrator required'; END IF;
  IF _decision NOT IN ('approved','rejected') THEN RAISE EXCEPTION 'Decision must be approved or rejected'; END IF;
  UPDATE public.fleetora_cutover_approvals SET status=_decision,reviewed_by=auth.uid(),reviewed_at=now(),
    review_note=NULLIF(trim(COALESCE(_note,'')),''),updated_at=now()
  WHERE id=_approval AND status='requested';
  IF NOT FOUND THEN RAISE EXCEPTION 'Pending cutover request not found'; END IF;
END; $$;
REVOKE ALL ON FUNCTION public.platform_review_fleetora_cutover(uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.platform_review_fleetora_cutover(uuid,text,text) TO authenticated;

CREATE FUNCTION public.platform_set_fleetora_migration_mode(
  _tenant uuid,_product text,_mode text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE binding public.landlord_instance_tenants%rowtype; readiness jsonb; approval_id uuid;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'Platform administrator required'; END IF;
  IF _mode NOT IN ('disabled','shadow','read','write') THEN RAISE EXCEPTION 'Invalid migration mode'; END IF;
  SELECT * INTO binding FROM public.landlord_instance_tenants
   WHERE tenant_id=_tenant AND variant_product_key=_product FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Fleetora tenant binding required'; END IF;
  IF _mode= binding.migration_mode THEN RETURN public.get_fleetora_migration_readiness(_tenant,_product); END IF;
  IF _mode IN ('disabled','shadow') THEN
    UPDATE public.landlord_instance_tenants SET migration_mode=_mode,
      status=CASE WHEN _mode='disabled' THEN 'suspended' ELSE 'migrating' END,updated_at=now()
    WHERE landlord_instance_id=binding.landlord_instance_id AND tenant_id=_tenant;
  ELSE
    IF (_mode='read' AND binding.migration_mode<>'shadow') OR (_mode='write' AND binding.migration_mode<>'read') THEN
      RAISE EXCEPTION 'Migration mode must advance from shadow to read to write';
    END IF;
    SELECT public.get_fleetora_migration_readiness(_tenant,_product) INTO readiness;
    IF (_mode='read' AND NOT COALESCE((readiness->>'readCutoverEligible')::boolean,false))
      OR (_mode='write' AND NOT COALESCE((readiness->>'writeCutoverEligible')::boolean,false)) THEN
      RAISE EXCEPTION 'Fleetora cutover readiness gate failed';
    END IF;
    SELECT id INTO approval_id FROM public.fleetora_cutover_approvals
     WHERE tenant_id=_tenant AND product_key=_product AND target_mode=_mode AND status='approved'
     ORDER BY reviewed_at DESC LIMIT 1 FOR UPDATE;
    IF approval_id IS NULL THEN RAISE EXCEPTION 'Approved cutover request required'; END IF;
    UPDATE public.landlord_instance_tenants SET migration_mode=_mode,
      status=CASE WHEN _mode='write' THEN 'active' ELSE 'migrating' END,updated_at=now()
    WHERE landlord_instance_id=binding.landlord_instance_id AND tenant_id=_tenant;
    UPDATE public.fleetora_cutover_approvals SET status='consumed',consumed_at=now(),updated_at=now()
     WHERE id=approval_id;
  END IF;
  UPDATE public.tenant_products SET config=COALESCE(config,'{}'::jsonb)||jsonb_build_object('migrationMode',_mode),updated_at=now()
   WHERE tenant_id=_tenant AND product_key=_product;
  RETURN public.get_fleetora_migration_readiness(_tenant,_product);
END; $$;
REVOKE ALL ON FUNCTION public.platform_set_fleetora_migration_mode(uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.platform_set_fleetora_migration_mode(uuid,text,text) TO authenticated;

-- Source 20261004214000_fleetora_operator_state_v9.sql.
CREATE FUNCTION public.platform_set_fleetora_feature_authority(
  _tenant uuid,_product text,_entitlements text[],_authoritative boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE allowed constant text[] := ARRAY[
  'advanced_scheduling','advanced_reporting','compliance_suite','wps_payroll',
  'white_label','custom_domain','audit','api_access','multi_branch'
]; result jsonb;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'Platform administrator required'; END IF;
  IF _product<>'fleetpulse-uae' THEN RAISE EXCEPTION 'FleetPulse UAE product required'; END IF;
  IF EXISTS(SELECT 1 FROM unnest(COALESCE(_entitlements,'{}'::text[])) value WHERE NOT value=ANY(allowed)) THEN
    RAISE EXCEPTION 'Unknown FleetPulse feature entitlement';
  END IF;
  UPDATE public.tenant_products SET config=COALESCE(config,'{}'::jsonb)||jsonb_build_object(
    'featureEntitlements',to_jsonb(ARRAY(SELECT DISTINCT value FROM unnest(COALESCE(_entitlements,'{}'::text[])) value ORDER BY value)),
    'featureEntitlementsAuthoritative',_authoritative
  ),updated_at=now()
  WHERE tenant_id=_tenant AND product_key=_product
  RETURNING jsonb_build_object(
    'authoritative',(config->>'featureEntitlementsAuthoritative')::boolean,
    'entitlements',config->'featureEntitlements'
  ) INTO result;
  IF result IS NULL THEN RAISE EXCEPTION 'FleetPulse tenant product not found'; END IF;
  RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.platform_set_fleetora_feature_authority(uuid,text,text[],boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.platform_set_fleetora_feature_authority(uuid,text,text[],boolean) TO authenticated;
