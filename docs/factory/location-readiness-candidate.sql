-- Forward-only candidate for a tracked migration. Rehearse first; apply once.
-- Restores the location mapping and the read-only Dishbee/Haccora readiness
-- reports the control plane calls, from the reviewed sources named below.
-- Bodies are unchanged apart from fail-closed creation: CREATE instead of
-- CREATE OR REPLACE / IF NOT EXISTS, so any pre-existing object stops the run.
-- No rows are written. No tenant, connection, credential, worker or provider
-- is created or activated, and no existing function, grant or policy changes.
DO $$
BEGIN
  IF to_regclass('public.product_location_links') IS NOT NULL
     OR to_regclass('public.dishbee_factory_binding_attempts') IS NOT NULL
     OR to_regclass('public.integration_provider_catalogue') IS NOT NULL THEN
    RAISE EXCEPTION 'Check location and readiness hosted baseline';
  END IF;
END $$;

-- Source 20261005081000_product_location_authority.sql: table, policy and the two
-- browser-facing functions only. Worker-only helpers are not restored here.

CREATE TABLE public.product_location_links(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_connection_id uuid NOT NULL REFERENCES public.product_connections(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
  tenant_location_id uuid NOT NULL REFERENCES public.tenant_locations(id) ON DELETE CASCADE,
  external_location_id text NOT NULL CHECK(length(btrim(external_location_id)) BETWEEN 1 AND 200),
  status text NOT NULL DEFAULT 'configured'
    CHECK(status IN('configured','verified','disabled','failed')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(product_connection_id,tenant_location_id),
  UNIQUE(product_connection_id,external_location_id)
);

CREATE INDEX product_location_links_tenant_idx
  ON public.product_location_links(tenant_id,product_key,status);

ALTER TABLE public.product_location_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_location_links FROM anon,authenticated;
GRANT SELECT ON public.product_location_links TO authenticated;
GRANT ALL ON public.product_location_links TO service_role;

CREATE POLICY product_location_links_read
ON public.product_location_links FOR SELECT TO authenticated
USING(
  public.is_platform_admin(auth.uid())
  OR public.is_tenant_member(tenant_id,auth.uid())
);

CREATE FUNCTION public.platform_upsert_product_location_link(
  _connection uuid,
  _tenant_location uuid,
  _external_location text,
  _metadata jsonb DEFAULT '{}'::jsonb
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=''
AS $$
DECLARE
  c public.product_connections%rowtype;
  result uuid;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Platform administrator required';
  END IF;

  SELECT * INTO c FROM public.product_connections WHERE id=_connection;
  IF NOT FOUND THEN RAISE EXCEPTION 'Product connection not found'; END IF;
  IF NOT EXISTS(
    SELECT 1 FROM public.tenant_locations
    WHERE id=_tenant_location AND tenant_id=c.tenant_id
  ) THEN RAISE EXCEPTION 'Tenant location not found'; END IF;
  IF NULLIF(btrim(_external_location),'') IS NULL THEN
    RAISE EXCEPTION 'External product location id required';
  END IF;

  INSERT INTO public.product_location_links(
    tenant_id,product_connection_id,product_key,tenant_location_id,
    external_location_id,status,metadata,updated_at
  ) VALUES(
    c.tenant_id,c.id,c.product_key,_tenant_location,btrim(_external_location),
    'configured',COALESCE(_metadata,'{}'::jsonb),now()
  )
  ON CONFLICT(product_connection_id,tenant_location_id) DO UPDATE SET
    external_location_id=EXCLUDED.external_location_id,
    status='configured',
    metadata=EXCLUDED.metadata,
    last_verified_at=NULL,
    updated_at=now()
  RETURNING id INTO result;

  PERFORM public.queue_provisioning(
    c.tenant_id,'integration',c.product_key||':'||c.external_tenant_id,'verify',
    jsonb_build_object('connectionId',c.id,'locationLinkId',result)
  );

  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.platform_upsert_product_location_link(uuid,uuid,text,jsonb)
FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.platform_upsert_product_location_link(uuid,uuid,text,jsonb)
TO authenticated;

CREATE FUNCTION public.get_product_location_links(_tenant uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path=''
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id',l.id,
    'connectionId',l.product_connection_id,
    'productKey',l.product_key,
    'tenantLocationId',l.tenant_location_id,
    'externalLocationId',l.external_location_id,
    'status',l.status,
    'lastVerifiedAt',l.last_verified_at,
    'metadata',l.metadata
  ) ORDER BY l.product_key,l.tenant_location_id),'[]'::jsonb)
  FROM public.product_location_links l
  WHERE l.tenant_id=_tenant
    AND (
      public.is_platform_admin(auth.uid())
      OR public.is_tenant_member(_tenant,auth.uid())
    )
$$;
REVOKE ALL ON FUNCTION public.get_product_location_links(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_product_location_links(uuid) TO authenticated,service_role;

-- Source 20261005111500_dishbee_binding_attempts.sql: receipt table only, empty
-- and reachable by the service role alone. Binding functions are not restored.

CREATE TABLE public.dishbee_factory_binding_attempts (
 connection_id uuid PRIMARY KEY REFERENCES public.product_connections(id) ON DELETE CASCADE,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 external_tenant_id text NOT NULL,
 provisioning_job_id uuid NOT NULL REFERENCES public.provisioning_jobs(id),
 control_plane_hash text NOT NULL CHECK(control_plane_hash ~ '^[a-f0-9]{64}$'),
 control_plane_suffix text NOT NULL,
 runtime_key_id text NOT NULL UNIQUE,
 runtime_credential_id uuid NOT NULL REFERENCES public.platform_service_credentials(id),
 location_mappings jsonb NOT NULL CHECK(jsonb_typeof(location_mappings)='array'),
 state text NOT NULL DEFAULT 'prepared' CHECK(state IN('prepared','accepted')),
 receipt jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 accepted_at timestamptz
);
ALTER TABLE public.dishbee_factory_binding_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.dishbee_factory_binding_attempts FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.dishbee_factory_binding_attempts TO service_role;

-- Source 20261003194500_dishbee_plus_marketplace_factory.sql: provider registry
-- definition only, empty. Narrower than the source on purpose: no read policy for
-- signed-in users, because the only reader is the readiness report below.

CREATE TABLE public.integration_provider_catalogue(
  provider_key text PRIMARY KEY CHECK(provider_key ~ '^[a-z0-9][a-z0-9._-]{1,80}$'),
  display_name text NOT NULL,
  provider_family text NOT NULL CHECK(provider_family IN(
    'marketplace','marketplace_middleware','pos','delivery','payments',
    'identity','erp','itsm','data','communications','other'
  )),
  integration_mode text NOT NULL DEFAULT 'api' CHECK(integration_mode IN('api','webhook','oauth','middleware','file','manual','hybrid')),
  status text NOT NULL DEFAULT 'evaluate' CHECK(status IN('evaluate','planned','sandbox','certifying','approved','live','paused','retired')),
  countries text[] NOT NULL DEFAULT '{}',
  capabilities text[] NOT NULL DEFAULT '{}',
  documentation_url text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.integration_provider_catalogue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.integration_provider_catalogue FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.integration_provider_catalogue TO service_role;

-- Source 20261005181500_haccora_evidence_validation.sql

CREATE FUNCTION public.haccora_counts_evidence_valid(p jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE k text; n numeric;
BEGIN
 IF p IS NULL OR jsonb_typeof(p)<>'object' THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p) AS keys(key) WHERE key NOT IN
  ('enabled','configured','ready','activeLocations','passedLocations','failedLocations',
   'unprobedLocations','deadEvents','pendingEvents','lastVerifiedAt')) THEN RETURN false; END IF;
 FOREACH k IN ARRAY ARRAY['enabled','configured','ready'] LOOP
  IF jsonb_typeof(p->k) IS DISTINCT FROM 'boolean' THEN RETURN false; END IF;
 END LOOP;
 FOREACH k IN ARRAY ARRAY['activeLocations','passedLocations','failedLocations','unprobedLocations','deadEvents','pendingEvents'] LOOP
  IF jsonb_typeof(p->k) IS DISTINCT FROM 'number' THEN RETURN false; END IF;
  n:=(p->>k)::numeric;
  IF n<0 OR n>2147483647 OR n<>trunc(n) THEN RETURN false; END IF;
 END LOOP;
 IF (p->>'passedLocations')::numeric+(p->>'failedLocations')::numeric+(p->>'unprobedLocations')::numeric
    <> (p->>'activeLocations')::numeric THEN RETURN false; END IF;
 IF p ? 'lastVerifiedAt' AND p->'lastVerifiedAt'<>'null'::jsonb THEN
  IF jsonb_typeof(p->'lastVerifiedAt')<>'string' OR length(p->>'lastVerifiedAt')>40
     OR (p->>'lastVerifiedAt') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$'
   THEN RETURN false; END IF;
 END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.haccora_counts_evidence_valid(jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.platform_haccora_readiness(
  _tenant uuid
) RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path=''
AS $$
DECLARE
  tenant_row public.tenants%rowtype;
  product_row public.tenant_products%rowtype;
  connection_row public.product_connections%rowtype;
  requested_count integer:=0;
  active_count integer:=0;
  required_active_count integer:=0;
  v_control_ready boolean:=false;
  v_dishbee_workspace text;
  v_dishbee_connections integer:=0;
  failed_count integer:=0;
  pending_jobs integer:=0;
  blocked_jobs integer:=0;
  failed_jobs integer:=0;
  required_services text[]:=ARRAY[
    'haccora.core','haccora.haccp','haccora.allergens','haccora.evidence',
    'haccora.traceability','haccora.training','haccora.inspections',
    'haccora.analytics','haccora.dishbee-sync'
  ]::text[];
  ai_services text[]:=ARRAY[
    'haccora.ai-copilot','haccora.document-ai','haccora.rag',
    'haccora.graphrag','haccora.regulatory-intelligence'
  ]::text[];
  ai_requested boolean:=false;
  v_mode text:='unknown';
  v_runtime_event_at timestamptz;
  v_runtime_payload jsonb:='{}'::jsonb;
  v_haccora_runtime jsonb:='{}'::jsonb;
  v_runtime_fresh boolean:=false;
  v_operational_ready boolean:=false;
  v_evidence_valid boolean:=false;
BEGIN
  IF public.is_platform_admin(auth.uid()) IS NOT TRUE
     AND public.is_tenant_member(_tenant,auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'Tenant access denied';
  END IF;

  SELECT * INTO tenant_row FROM public.tenants WHERE id=_tenant;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tenant not found'; END IF;

  SELECT * INTO product_row
  FROM public.tenant_products
  WHERE tenant_id=_tenant AND product_key='haccora';

  SELECT * INTO connection_row
  FROM public.product_connections
  WHERE tenant_id=_tenant AND product_key='haccora'
  ORDER BY updated_at DESC
  LIMIT 1;

  v_mode:=COALESCE(product_row.config->>'mode','unknown');

  SELECT count(*)::integer,
         count(*) FILTER (WHERE status IN ('active','trial') AND valid_from<=now() AND (valid_until IS NULL OR valid_until>now()))::integer,
         count(*) FILTER (WHERE status='failed')::integer
  INTO requested_count,active_count,failed_count
  FROM public.tenant_services
  WHERE tenant_id=_tenant
    AND service_key = ANY(required_services || ai_services);

  SELECT count(*)::integer INTO required_active_count
  FROM public.tenant_services
  WHERE tenant_id=_tenant AND service_key=ANY(required_services)
    AND status IN ('active','trial') AND valid_from<=now() AND (valid_until IS NULL OR valid_until>now());

  SELECT EXISTS(
    SELECT 1 FROM public.tenant_services
    WHERE tenant_id=_tenant
      AND service_key = ANY(ai_services)
      AND status NOT IN ('cancelled','failed')
  ) INTO ai_requested;

  SELECT count(*) FILTER (WHERE status IN ('queued','running'))::integer,
         count(*) FILTER (WHERE status='blocked')::integer,
         count(*) FILTER (WHERE status='failed')::integer
  INTO pending_jobs,blocked_jobs,failed_jobs
  FROM public.provisioning_jobs
  WHERE tenant_id=_tenant
    AND (
      (target_kind='product' AND target_key='haccora')
      OR (target_kind='service' AND target_key LIKE 'haccora.%')
    );

  v_control_ready:=COALESCE(product_row.status='active',false)
    AND COALESCE(connection_row.status='connected',false)
    AND (connection_row.credential_expires_at IS NULL OR connection_row.credential_expires_at>now())
    AND required_active_count=cardinality(required_services)
    AND pending_jobs=0 AND blocked_jobs=0 AND failed_jobs=0;

  -- Bind telemetry to one explicit current Dishbee workspace, not a matching tenant count.
  SELECT count(*)::integer,min(external_tenant_id)
  INTO v_dishbee_connections,v_dishbee_workspace
  FROM public.product_connections
  WHERE tenant_id=_tenant AND product_key='dishbee' AND status='connected'
    AND nullif(external_tenant_id,'') IS NOT NULL
    AND (credential_expires_at IS NULL OR credential_expires_at>now());

  -- Dishbee emits this every five minutes through the already scoped platform runtime.
  SELECT occurred_at,payload
  INTO v_runtime_event_at,v_runtime_payload
  FROM public.platform_events
  WHERE tenant_id=_tenant
    AND product_key='dishbee'
    AND event_type='dishbee.runtime.readiness'
    AND source_service='dishbee.runtime' AND subject_type='tenant'
    AND v_dishbee_connections=1 AND subject_id=v_dishbee_workspace
    AND payload->>'dishbeeTenantId'=v_dishbee_workspace
  ORDER BY occurred_at DESC
  LIMIT 1;

  v_runtime_fresh:=v_runtime_event_at IS NOT NULL
    AND v_runtime_event_at>now()-interval '15 minutes'
    AND v_runtime_event_at<=now();
  v_haccora_runtime:=COALESCE(v_runtime_payload->'haccora','{}'::jsonb);
  v_evidence_valid:=public.haccora_counts_evidence_valid(v_haccora_runtime);
  -- Malformed or private summaries never reach casts, readiness, or the UI.
  IF NOT v_evidence_valid THEN v_haccora_runtime:='{}'::jsonb; END IF;

  v_operational_ready:=CASE
    WHEN v_mode='standalone' THEN true
    WHEN v_mode='dishbee-addon' THEN
      v_runtime_fresh AND v_evidence_valid
      AND COALESCE((v_haccora_runtime->>'enabled')::boolean,false)
      AND COALESCE((v_haccora_runtime->>'configured')::boolean,false)
      AND COALESCE((v_haccora_runtime->>'ready')::boolean,false)
      AND COALESCE((v_haccora_runtime->>'activeLocations')::integer,0)>0
      AND COALESCE((v_haccora_runtime->>'passedLocations')::integer,0)
          =COALESCE((v_haccora_runtime->>'activeLocations')::integer,0)
      AND COALESCE((v_haccora_runtime->>'failedLocations')::integer,0)=0
      AND COALESCE((v_haccora_runtime->>'deadEvents')::integer,0)=0
      AND COALESCE((v_haccora_runtime->>'unprobedLocations')::integer,0)=0
    ELSE false
  END;

  RETURN jsonb_build_object(
    'tenantId',_tenant,
    'tenantSlug',tenant_row.slug,
    'tenantName',tenant_row.name,
    'countryPack',tenant_row.country_code,
    'productStatus',COALESCE(product_row.status,'not_requested'),
    'mode',v_mode,
    'connectionStatus',COALESCE(connection_row.status,'not_connected'),
    'externalTenantId',connection_row.external_tenant_id,
    'baseUrl',connection_row.base_url,
    'lastVerifiedAt',connection_row.last_verified_at,
    'services',jsonb_build_object(
      'requested',requested_count,
      'active',active_count,
      'failed',failed_count,
      'requiredTotal',cardinality(required_services),
      'requiredActive',required_active_count,
      'aiRequested',ai_requested,
      'aiTotal',cardinality(ai_services)
    ),
    'jobs',jsonb_build_object(
      'pending',pending_jobs,
      'blocked',blocked_jobs,
      'failed',failed_jobs
    ),
    'controlPlaneReady',v_control_ready,
    'operationalRuntime',jsonb_build_object(
      'required',v_mode<>'standalone',
      'fresh',v_runtime_fresh,
      'evidenceValid',v_evidence_valid,
      'eventAt',v_runtime_event_at,
      'ready',v_operational_ready,
      'enabled',COALESCE((v_haccora_runtime->>'enabled')::boolean,false),
      'configured',COALESCE((v_haccora_runtime->>'configured')::boolean,false),
      'activeLocations',COALESCE((v_haccora_runtime->>'activeLocations')::integer,0),
      'passedLocations',COALESCE((v_haccora_runtime->>'passedLocations')::integer,0),
      'failedLocations',COALESCE((v_haccora_runtime->>'failedLocations')::integer,0),
      'unprobedLocations',COALESCE((v_haccora_runtime->>'unprobedLocations')::integer,0),
      'deadEvents',COALESCE((v_haccora_runtime->>'deadEvents')::integer,0),
      'pendingEvents',COALESCE((v_haccora_runtime->>'pendingEvents')::integer,0),
      'lastVerifiedAt',v_haccora_runtime->>'lastVerifiedAt'
    ),
    'ready',v_control_ready AND v_operational_ready,
    'aiReady',
      ai_requested AND v_control_ready
      AND (
        SELECT count(*) FROM public.tenant_services
        WHERE tenant_id=_tenant
          AND service_key = ANY(ai_services)
          AND status IN ('active','trial') AND valid_from<=now() AND (valid_until IS NULL OR valid_until>now())
      ) = cardinality(ai_services)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.platform_haccora_readiness(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.platform_haccora_readiness(uuid) TO authenticated,service_role;

-- Source 20261004211000_haccora_rollout_readiness.sql

CREATE FUNCTION public.platform_haccora_pilot_readiness()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path=''
AS $$
DECLARE
  tenant_slug text;
  tid uuid;
  row jsonb;
  rows jsonb:='[]'::jsonb;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Platform administrator required';
  END IF;

  FOREACH tenant_slug IN ARRAY ARRAY['cafe1-luton','cafe1-st-albans','mealdeck']::text[] LOOP
    SELECT t.id INTO tid FROM public.tenants t WHERE t.slug=tenant_slug;
    IF tid IS NULL THEN
      rows:=rows||jsonb_build_array(jsonb_build_object(
        'tenantSlug',tenant_slug,'ready',false,'missing',true
      ));
    ELSE
      row:=public.platform_haccora_readiness(tid);
      rows:=rows||jsonb_build_array(row);
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'pilot','313-brands-haccora',
    'generatedAt',now(),
    'allReady',NOT EXISTS(
      SELECT 1 FROM jsonb_array_elements(rows) e
      WHERE COALESCE((e->>'ready')::boolean,false)=false
    ),
    'tenants',rows
  );
END;
$$;

REVOKE ALL ON FUNCTION public.platform_haccora_pilot_readiness() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.platform_haccora_pilot_readiness() TO authenticated,service_role;

-- Source 20261005123000_dishbee_readiness_evidence.sql

CREATE FUNCTION public.platform_dishbee_family_readiness(_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_tenant public.tenants%rowtype;
  v_dishbee public.product_connections%rowtype;
  v_haccora public.product_connections%rowtype;
  v_plus public.product_connections%rowtype;
  v_attempt public.dishbee_factory_binding_attempts%rowtype;
  v_locations integer:=0;
  v_dishbee_mapped integer:=0;
  v_haccora_mapped integer:=0;
  v_plus_mapped integer:=0;
  v_pending integer:=0;
  v_blocked integer:=0;
  v_failed integer:=0;
  v_blockers jsonb:='[]'::jsonb;
  v_warnings jsonb:='[]'::jsonb;
  v_services jsonb:='{}'::jsonb;
  v_maps jsonb:='[]'::jsonb;
  v_location_ids jsonb:='[]'::jsonb;
  v_binding_ready boolean:=false;
  v_requested_dishbee boolean:=false;
  v_requested_haccora boolean:=false;
  v_requested_plus boolean:=false;
BEGIN
  -- Fail closed even if a membership helper returns NULL for an anonymous JWT.
  IF NOT (coalesce(public.is_platform_admin(auth.uid()),false)
          OR coalesce(public.is_tenant_member(_tenant,auth.uid()),false)) THEN
    RAISE EXCEPTION 'Tenant access denied';
  END IF;
  SELECT * INTO v_tenant FROM public.tenants WHERE id=_tenant;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tenant not found'; END IF;

  SELECT * INTO v_dishbee FROM public.product_connections
    WHERE tenant_id=_tenant AND product_key='dishbee'
    ORDER BY CASE WHEN status='connected' THEN 0 ELSE 1 END,updated_at DESC,id LIMIT 1;
  SELECT * INTO v_haccora FROM public.product_connections
    WHERE tenant_id=_tenant AND product_key='haccora'
    ORDER BY CASE WHEN status='connected' THEN 0 ELSE 1 END,updated_at DESC,id LIMIT 1;
  SELECT * INTO v_plus FROM public.product_connections
    WHERE tenant_id=_tenant AND product_key='dishbee-plus'
    ORDER BY CASE WHEN status='connected' THEN 0 ELSE 1 END,updated_at DESC,id LIMIT 1;

  SELECT count(*),coalesce(jsonb_agg(id ORDER BY id),'[]'::jsonb)
    INTO v_locations,v_location_ids FROM public.tenant_locations
    WHERE tenant_id=_tenant AND status='active';
  -- Count actual active-location identities, never arbitrary rows or configured links.
  SELECT count(DISTINCT l.id),coalesce(jsonb_agg(jsonb_build_object(
      'dishbeeLocationId',lower(m.external_location_id),'omniqoraLocationId',l.id
    ) ORDER BY l.id),'[]'::jsonb)
    INTO v_dishbee_mapped,v_maps
    FROM public.tenant_locations l JOIN public.product_location_links m
      ON m.tenant_location_id=l.id AND m.tenant_id=l.tenant_id
      AND m.product_connection_id=v_dishbee.id AND m.product_key='dishbee'
      AND m.status='verified'
    WHERE l.tenant_id=_tenant AND l.status='active';
  SELECT count(DISTINCT l.id) INTO v_haccora_mapped
    FROM public.tenant_locations l JOIN public.product_location_links m
      ON m.tenant_location_id=l.id AND m.tenant_id=l.tenant_id
      AND m.product_connection_id=v_haccora.id AND m.product_key='haccora'
      AND m.status='verified'
    WHERE l.tenant_id=_tenant AND l.status='active';
  SELECT count(DISTINCT l.id) INTO v_plus_mapped
    FROM public.tenant_locations l JOIN public.product_location_links m
      ON m.tenant_location_id=l.id AND m.tenant_id=l.tenant_id
      AND m.product_connection_id=v_plus.id AND m.product_key='dishbee-plus'
      AND m.status='verified'
    WHERE l.tenant_id=_tenant AND l.status='active';

  SELECT count(*) FILTER(WHERE status IN('queued','running')),
    count(*) FILTER(WHERE status='blocked'),count(*) FILTER(WHERE status='failed')
    INTO v_pending,v_blocked,v_failed FROM public.provisioning_jobs WHERE tenant_id=_tenant;
  SELECT coalesce(jsonb_object_agg(service_key,status),'{}'::jsonb)
    INTO v_services FROM public.tenant_services WHERE tenant_id=_tenant;
  SELECT EXISTS(SELECT 1 FROM public.tenant_products WHERE tenant_id=_tenant
      AND product_key IN('dishbee','dishbee-one','dishbee-stay','dishbee-hive','dishbee-court-connect','mealdeck')
      AND status IN('requested','provisioning','trial','active'))
    OR EXISTS(SELECT 1 FROM public.tenant_services WHERE tenant_id=_tenant
      AND service_key LIKE 'dishbee.%' AND status IN('requested','provisioning','trial','active'))
    INTO v_requested_dishbee;
  SELECT EXISTS(SELECT 1 FROM public.tenant_products WHERE tenant_id=_tenant AND product_key='haccora'
      AND status IN('requested','provisioning','trial','active'))
    OR EXISTS(SELECT 1 FROM public.tenant_services WHERE tenant_id=_tenant AND service_key LIKE 'haccora.%'
      AND status IN('requested','provisioning','trial','active')) INTO v_requested_haccora;
  SELECT EXISTS(SELECT 1 FROM public.tenant_products WHERE tenant_id=_tenant AND product_key='dishbee-plus'
      AND status IN('requested','provisioning','trial','active'))
    OR EXISTS(SELECT 1 FROM public.tenant_services WHERE tenant_id=_tenant AND service_key LIKE 'dishbee-plus.%'
      AND status IN('requested','provisioning','trial','active')) INTO v_requested_plus;

  IF NOT (v_requested_dishbee OR v_requested_haccora OR v_requested_plus) THEN
    v_blockers:=v_blockers||jsonb_build_array('dishbee_family_not_requested');
  ELSIF v_locations=0 THEN
    v_blockers:=v_blockers||jsonb_build_array('active_tenant_location_required');
  END IF;

  IF v_requested_dishbee THEN
    IF coalesce(v_dishbee.status,'')<>'connected' THEN
      v_blockers:=v_blockers||jsonb_build_array('dishbee_workspace_not_connected');
    END IF;
    IF v_dishbee_mapped<>v_locations OR v_locations=0 THEN
      v_blockers:=v_blockers||jsonb_build_array('dishbee_location_mapping_incomplete');
    END IF;
    IF (SELECT count(*) FROM public.product_connections WHERE tenant_id=_tenant
        AND product_key='dishbee' AND status IN('configured','connected'))>1 THEN
      v_blockers:=v_blockers||jsonb_build_array('dishbee_workspace_selection_ambiguous');
    END IF;
    SELECT * INTO v_attempt FROM public.dishbee_factory_binding_attempts
      WHERE connection_id=v_dishbee.id AND tenant_id=_tenant;
    IF v_attempt.connection_id IS NULL OR v_attempt.state<>'accepted' OR v_attempt.accepted_at IS NULL
       OR v_attempt.external_tenant_id IS DISTINCT FROM v_dishbee.external_tenant_id
       OR v_attempt.receipt->'bindingComplete' IS DISTINCT FROM 'true'::jsonb
       OR v_attempt.receipt->'productionAccepted' IS DISTINCT FROM 'false'::jsonb THEN
      v_blockers:=v_blockers||jsonb_build_array('dishbee_binding_receipt_required');
    ELSE
      IF v_attempt.location_mappings IS DISTINCT FROM v_maps
         OR jsonb_array_length(v_maps)<>v_locations OR v_locations=0 THEN
        v_blockers:=v_blockers||jsonb_build_array('dishbee_binding_locations_changed');
      END IF;
      IF v_dishbee.credential_hash IS DISTINCT FROM v_attempt.control_plane_hash
         OR v_dishbee.credential_suffix IS DISTINCT FROM v_attempt.control_plane_suffix
         OR v_dishbee.credential_expires_at IS NULL OR v_dishbee.credential_expires_at<=now() THEN
        v_blockers:=v_blockers||jsonb_build_array('dishbee_control_plane_credential_invalid');
      END IF;
      IF NOT EXISTS(SELECT 1 FROM public.platform_service_credentials c
          WHERE c.id=v_attempt.runtime_credential_id AND c.key_id=v_attempt.runtime_key_id
          AND c.status='active' AND c.expires_at>now()
          AND c.scopes=jsonb_build_array(jsonb_build_object(
            'tenantId',_tenant,'productKey','dishbee','locationIds',v_location_ids,
            'capabilities',jsonb_build_array('orders.consume','orders.ack','events.write','usage.write','crm.write')
          ))) THEN
        v_blockers:=v_blockers||jsonb_build_array('dishbee_runtime_credential_or_scope_invalid');
      END IF;
      v_binding_ready:=NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(v_blockers) b
        WHERE b LIKE 'dishbee_%');
    END IF;
  END IF;
  IF v_requested_haccora THEN
    IF coalesce(v_haccora.status,'')<>'connected' THEN
      v_blockers:=v_blockers||jsonb_build_array('haccora_workspace_not_connected');
    END IF;
    IF v_haccora_mapped<>v_locations OR v_locations=0 THEN
      v_blockers:=v_blockers||jsonb_build_array('haccora_location_mapping_incomplete');
    END IF;
  END IF;
  IF v_requested_plus THEN
    IF coalesce(v_plus.status,'')<>'connected' THEN
      v_blockers:=v_blockers||jsonb_build_array('dishbee_plus_workspace_not_connected');
    END IF;
    IF v_plus_mapped<>v_locations OR v_locations=0 THEN
      v_blockers:=v_blockers||jsonb_build_array('dishbee_plus_location_mapping_incomplete');
    END IF;
  END IF;
  IF v_blocked>0 THEN v_blockers:=v_blockers||jsonb_build_array('provisioning_jobs_blocked'); END IF;
  IF v_failed>0 THEN v_blockers:=v_blockers||jsonb_build_array('provisioning_jobs_failed'); END IF;
  IF v_pending>0 THEN
    v_blockers:=v_blockers||jsonb_build_array('provisioning_jobs_pending');
    v_warnings:=v_warnings||jsonb_build_array('provisioning_jobs_pending');
  END IF;

  RETURN jsonb_build_object(
    'tenant',jsonb_build_object('id',v_tenant.id,'name',v_tenant.name,'slug',v_tenant.slug,
      'countryCode',v_tenant.country_code,'status',v_tenant.status),
    'factoryReady',jsonb_array_length(v_blockers)=0,
    'productionAccepted',false,
    'productionAcceptanceNote','Factory readiness verifies registration, current scoped credentials and active location bindings only. Source import, authenticated isolation, payments, KDS, enabled connectors and rollback still require deployed acceptance.',
    'blockers',v_blockers,'warnings',v_warnings,
    'locations',jsonb_build_object('active',v_locations,'dishbeeMapped',v_dishbee_mapped,
      'haccoraMapped',v_haccora_mapped,'dishbeePlusMapped',v_plus_mapped),
    'connections',jsonb_build_object(
      'dishbee',CASE WHEN v_dishbee.id IS NULL THEN NULL ELSE jsonb_build_object(
        'id',v_dishbee.id,'status',v_dishbee.status,'externalTenantId',v_dishbee.external_tenant_id,
        'baseUrl',v_dishbee.base_url,'lastVerifiedAt',v_dishbee.last_verified_at,
        'bindingReady',v_binding_ready,'bindingStage',CASE WHEN v_binding_ready THEN 'bound_awaiting_acceptance' ELSE 'blocked' END,
        'bindingAcceptedAt',v_attempt.accepted_at) END,
      'haccora',CASE WHEN v_haccora.id IS NULL THEN NULL ELSE jsonb_build_object(
        'id',v_haccora.id,'status',v_haccora.status,'externalTenantId',v_haccora.external_tenant_id,
        'baseUrl',v_haccora.base_url,'lastVerifiedAt',v_haccora.last_verified_at,
        'runtimeBound',coalesce(v_haccora.metadata->'dishbeeRuntimeBound'='true'::jsonb,false)) END,
      'dishbeePlus',CASE WHEN v_plus.id IS NULL THEN NULL ELSE jsonb_build_object(
        'id',v_plus.id,'status',v_plus.status,'externalTenantId',v_plus.external_tenant_id,
        'baseUrl',v_plus.base_url,'lastVerifiedAt',v_plus.last_verified_at) END),
    'products',coalesce((SELECT jsonb_object_agg(product_key,jsonb_build_object(
        'status',status,'externalTenantId',external_tenant_id,'baseUrl',base_url,'planKey',plan_key,'config',config))
      FROM public.tenant_products WHERE tenant_id=_tenant
      AND product_key IN('dishbee','dishbee-one','dishbee-plus','dishbee-stay','dishbee-hive','dishbee-court-connect','haccora','mealdeck')),'{}'::jsonb),
    'modules',jsonb_build_object(
      'one',jsonb_build_object('one',coalesce(v_services->>'dishbee.one','not_requested'),'epos',coalesce(v_services->>'dishbee.epos','not_requested'),'kds',coalesce(v_services->>'dishbee.kds','not_requested')),
      'hive',jsonb_build_object('core',coalesce(v_services->>'dishbee.hive','not_requested'),'kiosk',coalesce(v_services->>'dishbee.hive-kiosk','not_requested')),
      'plus',jsonb_build_object('subscription',coalesce(v_services->>'dishbee-plus.subscription','not_requested')),
      'buzz',jsonb_build_object('essentials',coalesce(v_services->>'dishbee.buzz','not_requested'),'growth',coalesce(v_services->>'dishbee.buzz.growth','not_requested'),'pro',coalesce(v_services->>'dishbee.buzz.pro','not_requested'),'voice',coalesce(v_services->>'dishbee.buzz.voice','not_requested')),
      'stay',jsonb_build_object('connect',coalesce(v_services->>'dishbee.stay.connect','not_requested'),'standard',coalesce(v_services->>'dishbee.stay','not_requested')),
      'court',jsonb_build_object('pack',coalesce(v_services->>'dishbee.court-pack','not_requested'),'connect',coalesce(v_services->>'dishbee.court-connect','not_requested')),
      'haccora',jsonb_build_object('core',coalesce(v_services->>'haccora.core','not_requested'),'dishbeeSync',coalesce(v_services->>'haccora.dishbee-sync','not_requested'),'aiCopilot',coalesce(v_services->>'haccora.ai-copilot','not_requested')),
      'shared',jsonb_build_object('payments',coalesce(v_services->>'omniqora.payments','not_requested'),'marketplace',coalesce(v_services->>'omniqora.marketplace','not_requested'),'deliveryBroker',coalesce(v_services->>'omniqora.delivery-broker','not_requested'),'integrationHub',coalesce(v_services->>'omniqora.integration-hub','not_requested'),'ai',coalesce(v_services->>'omniqora.ai','not_requested'),'analytics',coalesce(v_services->>'omniqora.analytics','not_requested'))),
    'provisioning',jsonb_build_object('pending',v_pending,'blocked',v_blocked,'failed',v_failed,
      'recent',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'targetKind',target_kind,'targetKey',target_key,
        'action',action,'status',status,'lastError',last_error,'createdAt',created_at) ORDER BY created_at DESC)
        FROM (SELECT * FROM public.provisioning_jobs WHERE tenant_id=_tenant ORDER BY created_at DESC LIMIT 20) j),'[]'::jsonb)),
    'externalProviders',coalesce((SELECT jsonb_agg(jsonb_build_object('providerKey',provider_key,'name',display_name,
      'family',provider_family,'status',status,'mode',integration_mode,'countries',countries) ORDER BY provider_family,provider_key)
      FROM public.integration_provider_catalogue WHERE provider_key IN('uber_eats','deliveroo','just_eat','uber_direct','deliveroo_express','jet_go','stuart','deliverect','otter','urbanpiper','opera_cloud','mews','cloudbeds','guestline')),'[]'::jsonb)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.platform_dishbee_family_readiness(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.platform_dishbee_family_readiness(uuid) TO authenticated,service_role;
