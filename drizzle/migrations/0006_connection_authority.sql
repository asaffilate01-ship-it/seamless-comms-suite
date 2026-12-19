-- Hosted path only. Drizzle owns the transaction. No assignments or worker activation.
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF to_regclass('public.treasury_review_cases') IS NULL
 OR to_regclass('public.tenant_domain_verification_attempts') IS NOT NULL
 OR EXISTS(SELECT FROM information_schema.columns WHERE table_schema='public' AND table_name='product_connections' AND column_name='credential_hash')
 OR EXISTS(SELECT FROM public.tenant_domains) OR EXISTS(SELECT FROM public.product_connections)
 THEN RAISE EXCEPTION 'Check connection baseline and existing bindings'; END IF;
END $$;

ALTER TABLE public.product_connections
  ADD COLUMN IF NOT EXISTS credential_hash text,
  ADD COLUMN IF NOT EXISTS credential_suffix text,
  ADD COLUMN IF NOT EXISTS credential_expires_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS product_connections_credential_hash_idx
  ON public.product_connections(credential_hash)
  WHERE credential_hash IS NOT NULL;

CREATE OR REPLACE FUNCTION public.platform_set_product_credential(
  _connection uuid,
  _credential_hash text,
  _suffix text,
  _valid_days integer DEFAULT 365
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE row public.product_connections%rowtype;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'Platform administrator required'; END IF;
  IF _valid_days IS NULL OR _valid_days NOT BETWEEN 1 AND 730 THEN RAISE EXCEPTION 'Invalid credential lifetime'; END IF;
  IF _credential_hash IS NULL OR _suffix IS NULL OR _suffix !~ '^[a-f0-9]{8}$' OR _credential_hash !~ '^[a-f0-9]{64}$' OR length(_suffix) NOT BETWEEN 4 AND 16 THEN
    RAISE EXCEPTION 'Invalid credential material';
  END IF;

  SELECT * INTO row FROM public.product_connections WHERE id=_connection FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Product connection not found'; END IF;

  IF row.status NOT IN ('configured','connected','degraded') OR NOT EXISTS (
    SELECT FROM public.tenant_products p JOIN public.tenants t ON t.id=p.tenant_id
    WHERE t.status='active' AND p.tenant_id=row.tenant_id AND p.product_key=row.product_key
      AND p.external_tenant_id=row.external_tenant_id AND p.status IN ('provisioning','active')
  ) THEN RAISE EXCEPTION 'Connection or assignment unavailable'; END IF;
  UPDATE public.product_connections
  SET credential_hash=_credential_hash,
      credential_suffix=_suffix,
      credential_expires_at=now()+make_interval(days=>_valid_days),
      status='configured',last_verified_at=NULL,
      updated_at=now()
  WHERE id=_connection;

  INSERT INTO public.audit_log(tenant_id,actor,action,entity,entity_id)
  VALUES(row.tenant_id,auth.uid(),'credential_rotated','product_connection',row.id);
  -- Only a successful authenticated snapshot may confirm the new credential.
  RETURN jsonb_build_object(
    'connectionId',row.id,
    'suffix',_suffix,
    'expiresAt',now()+make_interval(days=>_valid_days)
  );
END; $$;
REVOKE ALL ON FUNCTION public.platform_set_product_credential(uuid,text,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.platform_set_product_credential(uuid,text,text,integer) TO authenticated,service_role;


REVOKE ALL ON public.product_connections FROM PUBLIC,anon,authenticated;
GRANT SELECT(id,tenant_id,product_key,external_tenant_id,base_url,status,capabilities,metadata,
 last_verified_at,created_at,updated_at,credential_suffix,credential_expires_at)
 ON public.product_connections TO authenticated;
GRANT SELECT,UPDATE ON public.product_connections TO service_role;
CREATE OR REPLACE FUNCTION public.get_tenant_control_plane(_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT public.is_platform_admin(auth.uid()) AND NOT public.is_tenant_member(_tenant,auth.uid()) THEN RAISE EXCEPTION 'Tenant access denied'; END IF;
 RETURN jsonb_build_object(
  'tenant',(SELECT to_jsonb(t) FROM public.tenants t WHERE t.id=_tenant),
  'organisation',(SELECT to_jsonb(o) FROM public.organisations o JOIN public.tenants t ON t.organisation_id=o.id WHERE t.id=_tenant),
  'products',(SELECT COALESCE(jsonb_agg(to_jsonb(p) ORDER BY p.product_key),'[]'::jsonb) FROM public.tenant_products p WHERE p.tenant_id=_tenant),
  'services',(SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.service_key),'[]'::jsonb) FROM public.tenant_services s WHERE s.tenant_id=_tenant),
  'branding',(SELECT to_jsonb(b) FROM public.tenant_branding b WHERE b.tenant_id=_tenant),
  'brands',(SELECT COALESCE(jsonb_agg(to_jsonb(b) ORDER BY b.is_primary DESC,b.name),'[]'::jsonb) FROM public.tenant_brands b WHERE b.tenant_id=_tenant),
  'locations',(SELECT COALESCE(jsonb_agg(to_jsonb(l) ORDER BY l.name),'[]'::jsonb) FROM public.tenant_locations l WHERE l.tenant_id=_tenant),
  'domains',(SELECT COALESCE(jsonb_agg(to_jsonb(d) ORDER BY d.is_primary DESC,d.domain),'[]'::jsonb) FROM public.tenant_domains d WHERE d.tenant_id=_tenant),
  'connections',(SELECT COALESCE(jsonb_agg(to_jsonb(c) - 'credential_hash' ORDER BY c.product_key,c.external_tenant_id),'[]'::jsonb) FROM public.product_connections c WHERE c.tenant_id=_tenant),
  'provisioning',(SELECT COALESCE(jsonb_agg(to_jsonb(j) ORDER BY j.created_at DESC),'[]'::jsonb) FROM (SELECT * FROM public.provisioning_jobs WHERE tenant_id=_tenant ORDER BY created_at DESC LIMIT 50) j)
 );
END; $$;
REVOKE ALL ON FUNCTION public.get_tenant_control_plane(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_tenant_control_plane(uuid) TO authenticated,service_role;
ALTER TABLE public.tenant_domains
  ADD COLUMN IF NOT EXISTS verification_method text NOT NULL DEFAULT 'dns_txt'
    CHECK (verification_method IN ('dns_txt')),
  ADD COLUMN IF NOT EXISTS verification_token text,
  ADD COLUMN IF NOT EXISTS verification_record_name text,
  ADD COLUMN IF NOT EXISTS verification_record_value text,
  ADD COLUMN IF NOT EXISTS verification_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS ssl_activated_at timestamptz,
  ADD COLUMN IF NOT EXISTS failure_reason text;

UPDATE public.tenant_domains
SET verification_token=COALESCE(verification_token,replace(gen_random_uuid()::text,'-','')),
    verification_record_name=COALESCE(verification_record_name,'_omniqora-verification.'||domain),
    verification_record_value=COALESCE(
      verification_record_value,
      'omniqora-domain='||COALESCE(verification_token,replace(gen_random_uuid()::text,'-',''))
    )
WHERE verification_token IS NULL OR verification_record_name IS NULL OR verification_record_value IS NULL;

-- Reconcile tokens generated independently by the backfill expression.
UPDATE public.tenant_domains
SET verification_record_value='omniqora-domain='||verification_token
WHERE verification_record_value IS DISTINCT FROM 'omniqora-domain='||verification_token;

ALTER TABLE public.tenant_domains
  ALTER COLUMN verification_token SET NOT NULL,
  ALTER COLUMN verification_record_name SET NOT NULL,
  ALTER COLUMN verification_record_value SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS tenant_domains_verification_token_key
  ON public.tenant_domains(verification_token);

CREATE TABLE IF NOT EXISTS public.tenant_domain_verification_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  domain_id uuid NOT NULL REFERENCES public.tenant_domains(id) ON DELETE CASCADE,
  domain text NOT NULL,
  dns_verified boolean NOT NULL,
  ssl_active boolean NOT NULL,
  observed_txt jsonb NOT NULL DEFAULT '[]'::jsonb,
  http_status integer,
  failure_reason text,
  checked_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tenant_domain_verification_attempts_lookup_idx
  ON public.tenant_domain_verification_attempts(tenant_id,domain_id,checked_at DESC);

ALTER TABLE public.tenant_domain_verification_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tenant_domain_verification_attempts FROM anon,authenticated;
GRANT ALL ON public.tenant_domain_verification_attempts TO service_role;
GRANT SELECT ON public.tenant_domain_verification_attempts TO authenticated;
CREATE POLICY "tenant domain attempts read" ON public.tenant_domain_verification_attempts
  FOR SELECT TO authenticated
  USING(public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid()));

CREATE OR REPLACE FUNCTION public.platform_upsert_domain(
  _tenant uuid,_product text,_domain text,_primary boolean DEFAULT true
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  result uuid; normalized text; existing public.tenant_domains%rowtype; challenge text;
BEGIN
  IF NOT public.is_platform_admin(auth.uid())
     AND NOT public.has_tenant_role(_tenant,auth.uid(),ARRAY['owner','admin']::public.app_role[]) THEN
    RAISE EXCEPTION 'Domain access denied';
  END IF;
  normalized:=lower(trim(trailing '.' FROM trim(_domain)));
  IF length(normalized)>253
     OR normalized !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$'
     OR normalized !~ '\.[a-z]{2,63}$'
     OR normalized LIKE '%.local' THEN
    RAISE EXCEPTION 'Invalid domain';
  END IF;

  SELECT * INTO existing FROM public.tenant_domains WHERE domain=normalized FOR UPDATE;
  IF FOUND AND existing.tenant_id<>_tenant THEN
    RAISE EXCEPTION 'Domain is already claimed by another tenant';
  END IF;
  challenge:=replace(gen_random_uuid()::text,'-','');
  IF _primary THEN
    UPDATE public.tenant_domains SET is_primary=false,updated_at=now()
    WHERE tenant_id=_tenant AND product_key IS NOT DISTINCT FROM _product;
  END IF;

  IF existing.id IS NOT NULL THEN
    IF existing.product_key IS DISTINCT FROM _product THEN
      RAISE EXCEPTION 'Domain reassignment requires separate verification';
    END IF;
    UPDATE public.tenant_domains SET
      product_key=_product,is_primary=_primary,
      verification_token=COALESCE(existing.verification_token,challenge),
      verification_record_name='_omniqora-verification.'||normalized,
      verification_record_value='omniqora-domain='||COALESCE(existing.verification_token,challenge),
      updated_at=now()
    WHERE id=existing.id RETURNING id INTO result;
  ELSE
    INSERT INTO public.tenant_domains(
      tenant_id,product_key,domain,is_primary,verification_token,
      verification_record_name,verification_record_value
    ) VALUES(
      _tenant,_product,normalized,_primary,challenge,
      '_omniqora-verification.'||normalized,'omniqora-domain='||challenge
    ) RETURNING id INTO result;
  END IF;

  PERFORM public.queue_provisioning(
    _tenant,'domain',normalized,'verify',
    jsonb_build_object('productKey',_product,'primary',_primary)
  );
  RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.platform_upsert_domain(uuid,text,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.platform_upsert_domain(uuid,text,text,boolean) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.platform_request_domain_verification(_tenant uuid,_domain text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target public.tenant_domains%rowtype; job_id uuid;
BEGIN
  IF NOT public.is_platform_admin(auth.uid())
     AND NOT public.has_tenant_role(_tenant,auth.uid(),ARRAY['owner','admin']::public.app_role[]) THEN
    RAISE EXCEPTION 'Domain access denied';
  END IF;
  SELECT * INTO target FROM public.tenant_domains
  WHERE tenant_id=_tenant AND domain=lower(trim(trailing '.' FROM trim(_domain))) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tenant domain not found'; END IF;
  UPDATE public.tenant_domains SET
    verification_status=CASE WHEN verification_status='verified' THEN verification_status ELSE 'pending' END,
    failure_reason=NULL,updated_at=now()
  WHERE id=target.id;
  SELECT public.queue_provisioning(
    _tenant,'domain',target.domain,'verify',
    jsonb_build_object('productKey',target.product_key,'primary',target.is_primary,'requestedAt',now())
  ) INTO job_id;
  RETURN job_id;
END; $$;
REVOKE ALL ON FUNCTION public.platform_request_domain_verification(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.platform_request_domain_verification(uuid,text) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.platform_rotate_domain_challenge(_tenant uuid,_domain text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target public.tenant_domains%rowtype; challenge text;
BEGIN
  IF NOT public.is_platform_admin(auth.uid())
     AND NOT public.has_tenant_role(_tenant,auth.uid(),ARRAY['owner','admin']::public.app_role[]) THEN
    RAISE EXCEPTION 'Domain access denied';
  END IF;
  SELECT * INTO target FROM public.tenant_domains
  WHERE tenant_id=_tenant AND domain=lower(trim(trailing '.' FROM trim(_domain))) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tenant domain not found'; END IF;
  challenge:=replace(gen_random_uuid()::text,'-','');
  UPDATE public.tenant_domains SET
    verification_token=challenge,
    verification_record_name='_omniqora-verification.'||target.domain,
    verification_record_value='omniqora-domain='||challenge,
    verification_status='pending',ssl_status='pending',verified_at=NULL,ssl_activated_at=NULL,
    failure_reason=NULL,updated_at=now()
  WHERE id=target.id;
  PERFORM public.queue_provisioning(
    _tenant,'domain',target.domain,'verify',
    jsonb_build_object('productKey',target.product_key,'challengeRotated',true)
  );
  RETURN jsonb_build_object(
    'domainId',target.id,'domain',target.domain,
    'recordName','_omniqora-verification.'||target.domain,
    'recordValue','omniqora-domain='||challenge
  );
END; $$;
REVOKE ALL ON FUNCTION public.platform_rotate_domain_challenge(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.platform_rotate_domain_challenge(uuid,text) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.service_report_domain_verification(
  _tenant uuid,_domain text,_dns_verified boolean,_ssl_active boolean,
  _observed_txt jsonb DEFAULT '[]'::jsonb,_http_status integer DEFAULT NULL,
  _failure_reason text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target public.tenant_domains%rowtype;
BEGIN
  IF COALESCE(nullif(current_setting('request.jwt.claim.role',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role','')<>'service_role' THEN
    RAISE EXCEPTION 'Platform service required';
  END IF;
  SELECT * INTO target FROM public.tenant_domains
  WHERE tenant_id=_tenant AND domain=lower(trim(trailing '.' FROM trim(_domain))) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tenant domain not found'; END IF;
  IF _dns_verified IS NULL OR _ssl_active IS NULL OR
     (_dns_verified AND NOT coalesce(jsonb_typeof(_observed_txt)='array' AND _observed_txt @> jsonb_build_array(target.verification_record_value),false))
     OR (_ssl_active AND (NOT _dns_verified OR _http_status IS NULL OR _http_status NOT BETWEEN 100 AND 499)) THEN
    RAISE EXCEPTION 'Verification evidence is stale or incomplete';
  END IF;
  INSERT INTO public.tenant_domain_verification_attempts(
    tenant_id,domain_id,domain,dns_verified,ssl_active,observed_txt,http_status,failure_reason
  ) VALUES(
    _tenant,target.id,target.domain,_dns_verified,_ssl_active,CASE WHEN _dns_verified THEN jsonb_build_array(target.verification_record_value) ELSE '[]'::jsonb END,
    _http_status,NULLIF(trim(COALESCE(_failure_reason,'')),'')
  );
  UPDATE public.tenant_domains SET
    verification_attempts=verification_attempts+1,last_checked_at=now(),
    verification_status=CASE WHEN _dns_verified THEN 'verified' ELSE 'pending' END,
    verified_at=CASE WHEN _dns_verified THEN COALESCE(verified_at,now()) ELSE NULL END,
    ssl_status=CASE WHEN _ssl_active THEN 'active' ELSE 'pending' END,
    ssl_activated_at=CASE WHEN _ssl_active THEN COALESCE(ssl_activated_at,now()) ELSE NULL END,
    failure_reason=NULLIF(trim(COALESCE(_failure_reason,'')),''),updated_at=now()
  WHERE id=target.id;
  RETURN jsonb_build_object(
    'domainId',target.id,'domain',target.domain,
    'verificationStatus',CASE WHEN _dns_verified THEN 'verified' ELSE 'pending' END,
    'sslStatus',CASE WHEN _ssl_active THEN 'active' ELSE 'pending' END,
    'dnsVerified',_dns_verified,'sslActive',_ssl_active
  );
END; $$;
REVOKE ALL ON FUNCTION public.service_report_domain_verification(uuid,text,boolean,boolean,jsonb,integer,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.service_report_domain_verification(uuid,text,boolean,boolean,jsonb,integer,text)
  TO service_role;

-- Claim already records the attempt. Finish once without granting entitlements,
-- reviving suspended workspaces or changing any connection's verification state.
CREATE FUNCTION public.server_complete_provisioning_job(
 _job uuid, _succeeded boolean, _detail jsonb DEFAULT '{}'::jsonb, _error text DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE j public.provisioning_jobs%rowtype;
BEGIN
 SELECT * INTO j FROM public.provisioning_jobs WHERE id=_job FOR UPDATE;
 IF NOT FOUND OR j.status<>'running' OR _succeeded IS NULL THEN
   RAISE EXCEPTION 'Running job required';
 END IF;
 IF _succeeded AND j.target_kind='domain' AND NOT EXISTS(
   SELECT FROM public.tenant_domains WHERE tenant_id=j.tenant_id AND domain=j.target_key
    AND verification_status='verified' AND ssl_status='active'
 ) THEN RAISE EXCEPTION 'Domain verification pending'; END IF;
 IF _succeeded AND j.target_kind='integration' AND NOT EXISTS(
   SELECT FROM public.product_connections c JOIN public.tenant_products p
    USING(tenant_id,product_key,external_tenant_id)
   WHERE c.tenant_id=j.tenant_id AND c.product_key||':'||c.external_tenant_id=j.target_key
    AND c.status='connected' AND c.last_verified_at IS NOT NULL
    AND p.status IN ('provisioning','active') AND c.credential_expires_at>now()
 ) THEN RAISE EXCEPTION 'Connection verification pending'; END IF;
 IF _succeeded AND j.target_kind IN ('product','service') THEN
   IF (j.target_kind='product' AND NOT EXISTS(SELECT FROM public.tenant_products
       WHERE tenant_id=j.tenant_id AND product_key=j.target_key
       AND status=CASE WHEN j.action IN ('suspend','deprovision') THEN 'suspended' ELSE 'active' END))
    OR (j.target_kind='service' AND NOT EXISTS(SELECT FROM public.tenant_services
       WHERE tenant_id=j.tenant_id AND service_key=j.target_key
       AND status=CASE WHEN j.action IN ('suspend','deprovision') THEN 'suspended' ELSE 'active' END))
   THEN
     UPDATE public.provisioning_jobs SET status='blocked',last_error='Assignment approval required' WHERE id=_job;
     INSERT INTO public.provisioning_events(job_id,tenant_id,event,detail)
       VALUES(_job,j.tenant_id,'blocked','{"reason":"Assignment approval required"}');
     RETURN false;
   END IF;
 END IF;
 UPDATE public.provisioning_jobs SET status=CASE WHEN _succeeded THEN 'succeeded' ELSE 'failed' END,
   finished_at=now(),last_error=CASE WHEN NOT _succeeded THEN 'Provisioning failed' END WHERE id=_job;
 INSERT INTO public.provisioning_events(job_id,tenant_id,event,detail)
 VALUES(_job,j.tenant_id,CASE WHEN _succeeded THEN 'succeeded' ELSE 'failed' END,
    jsonb_build_object('targetKind',j.target_kind,'action',j.action));
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.server_complete_provisioning_job(uuid,boolean,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.server_complete_provisioning_job(uuid,boolean,jsonb,text) TO service_role;

CREATE OR REPLACE FUNCTION public.server_claim_provisioning_jobs(_limit integer DEFAULT 20)
RETURNS SETOF public.provisioning_jobs
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF COALESCE(nullif(current_setting('request.jwt.claim.role',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role','') <> 'service_role' THEN
    RAISE EXCEPTION 'Service role required';
  END IF;
  RETURN QUERY
  WITH claim AS (
    SELECT id FROM public.provisioning_jobs
    WHERE status='queued'
    ORDER BY created_at
    FOR UPDATE SKIP LOCKED
    LIMIT GREATEST(1,LEAST(_limit,50))
  )
  UPDATE public.provisioning_jobs j
  SET status='running', attempts=j.attempts+1, started_at=now(), last_error=NULL
  FROM claim
  WHERE j.id=claim.id
  RETURNING j.*;
END; $$;
REVOKE ALL ON FUNCTION public.server_claim_provisioning_jobs(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.server_claim_provisioning_jobs(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.server_block_provisioning_job(
  _job uuid,
  _reason text,
  _detail jsonb DEFAULT '{}'::jsonb
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE j public.provisioning_jobs%rowtype;
BEGIN
  IF COALESCE(nullif(current_setting('request.jwt.claim.role',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role','') <> 'service_role' THEN
    RAISE EXCEPTION 'Service role required';
  END IF;
  SELECT * INTO j FROM public.provisioning_jobs WHERE id=_job FOR UPDATE;
  IF NOT FOUND OR j.status<>'running' THEN RAISE EXCEPTION 'Running job required'; END IF;
  UPDATE public.provisioning_jobs
  SET status='blocked',last_error=left(COALESCE(_reason,'blocked'),1000)
  WHERE id=_job;
  INSERT INTO public.provisioning_events(job_id,tenant_id,event,detail)
  VALUES(j.id,j.tenant_id,'blocked',COALESCE(_detail,'{}'::jsonb)||jsonb_build_object('reason',left(COALESCE(_reason,'blocked'),1000)));
  RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.server_block_provisioning_job(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.server_block_provisioning_job(uuid,text,jsonb) TO service_role;
