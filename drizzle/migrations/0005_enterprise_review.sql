-- Requires the tracked 0004 catalogue. No new assignments, connections, or credentials.
set local lock_timeout='5s';
do $$ begin
 if to_regclass('public.product_workspace_types') is null or to_regclass('public.factory_reviews') is null
 or to_regclass('public.treasury_review_cases') is not null
 or to_regclass('public.aegis_operations') is not null
 or to_regclass('public.web_intel_sources') is not null
 or exists(select from public.product_catalogue where product_key='aegis-command')
 or exists(select from public.service_catalogue where service_key='omniqora.web-intelligence')
 then raise exception 'Check enterprise baseline before applying 0005'; end if;
end $$;

-- 20261017193000_finvessa_treasury_review_register.sql
-- Finvessa TreasuryOS Phase 3: scoped report fingerprint/review metadata ONLY.
-- This does NOT ingest or retain raw bank, GL, forecast, policy, or model data.
-- No external banking connections, transfers or regulatory approval are created.


CREATE TABLE public.treasury_review_cases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL DEFAULT 'finvessa' CHECK(product_key = 'finvessa'),
 report_date date NOT NULL,
 report_mode text NOT NULL CHECK(report_mode IN ('synthetic_demo','local_import')),
 source_status text NOT NULL CHECK(source_status IN ('blocked','review_required','checked')),
 risk_status text NOT NULL CHECK(risk_status IN ('blocked','unassessed','breach','review_required','within_policy_assumptions')),
 report_digest text NOT NULL CHECK(report_digest ~ '^[a-f0-9]{64}$'),
 policy_digest text NOT NULL CHECK(policy_digest ~ '^[a-f0-9]{64}$'),
 account_count integer NOT NULL CHECK(account_count BETWEEN 0 AND 20000),
 reconciled_count integer NOT NULL CHECK(reconciled_count BETWEEN 0 AND 20000),
 blocking_count integer NOT NULL CHECK(blocking_count BETWEEN 0 AND 20000),
 warning_count integer NOT NULL CHECK(warning_count BETWEEN 0 AND 20000),
 breach_count integer NOT NULL CHECK(breach_count BETWEEN 0 AND 20000),
 status text NOT NULL DEFAULT 'submitted'
   CHECK(status IN ('submitted','acknowledged','correction_requested')),
 created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 reviewed_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
 reviewer_note text CHECK(reviewer_note IS NULL OR length(reviewer_note) BETWEEN 12 AND 1200),
 reviewed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id),
 UNIQUE(tenant_id,report_digest,policy_digest),
 CHECK(reconciled_count<=account_count),
 CHECK(
   (status='submitted' AND reviewed_by IS NULL AND reviewed_at IS NULL AND reviewer_note IS NULL)
   OR (status<>'submitted' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND reviewer_note IS NOT NULL AND reviewed_by<>created_by)
 )
);
CREATE INDEX treasury_review_cases_tenant_idx
  ON public.treasury_review_cases(tenant_id,created_at DESC);

CREATE TABLE public.treasury_review_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL,
 case_id uuid NOT NULL,
 actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 event_type text NOT NULL CHECK(event_type IN ('submitted','acknowledged','correction_requested')),
 note text CHECK(note IS NULL OR length(note) BETWEEN 12 AND 1200),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(case_id,tenant_id) REFERENCES public.treasury_review_cases(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(case_id,event_type)
);
CREATE INDEX treasury_review_events_case_idx ON public.treasury_review_events(tenant_id,case_id,created_at);

-- No direct writes for browser-authenticated roles. Only validated RPCs may mutate.
ALTER TABLE public.treasury_review_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.treasury_review_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.treasury_review_cases,public.treasury_review_events FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.treasury_review_cases,public.treasury_review_events TO authenticated;
GRANT ALL ON public.treasury_review_cases,public.treasury_review_events TO service_role;

CREATE POLICY "treasury case member read" ON public.treasury_review_cases
 FOR SELECT TO authenticated USING (
  (public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid()))
  AND EXISTS(SELECT 1 FROM public.tenant_products tp
    WHERE tp.tenant_id=treasury_review_cases.tenant_id
      AND tp.product_key='finvessa' AND tp.status='active')
);
CREATE POLICY "treasury event member read" ON public.treasury_review_events
 FOR SELECT TO authenticated USING (
  (public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid()))
  AND EXISTS(SELECT 1 FROM public.tenant_products tp
    WHERE tp.tenant_id=treasury_review_events.tenant_id
      AND tp.product_key='finvessa' AND tp.status='active')
);

-- All submitted values are unverified client-generated fingerprints and counts.
-- This case records a human review request, NOT verified numerical correctness.
CREATE OR REPLACE FUNCTION public.submit_treasury_review(
 _tenant uuid, _report_date date, _mode text, _source_status text,
 _risk_status text, _report_digest text, _policy_digest text,
 _accounts integer, _reconciled integer, _blocking integer,
 _warnings integer, _breaches integer
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE role_name text; result_id uuid; existed boolean:=false; current_status text:='submitted';
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 SELECT role INTO role_name FROM public.tenant_members
  WHERE tenant_id=_tenant AND user_id=auth.uid();
 IF COALESCE(role_name,'') NOT IN('owner','admin','agent')
   AND NOT public.is_platform_admin(auth.uid()) THEN
  RAISE EXCEPTION 'Tenant treasury submit permission required';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.tenant_products tp
   WHERE tp.tenant_id=_tenant AND tp.product_key='finvessa' AND tp.status='active') THEN
  RAISE EXCEPTION 'Active Finvessa tenant product required';
 END IF;
 IF _report_date IS NULL OR _report_date > current_date OR _report_date < DATE '2000-01-01'
   OR _mode NOT IN ('synthetic_demo','local_import')
   OR _source_status NOT IN ('blocked','review_required','checked')
   OR _risk_status NOT IN ('blocked','unassessed','breach','review_required','within_policy_assumptions')
   OR COALESCE(_report_digest,'') !~ '^[a-f0-9]{64}$'
   OR COALESCE(_policy_digest,'') !~ '^[a-f0-9]{64}$'
   OR _accounts IS NULL OR _accounts NOT BETWEEN 0 AND 20000
   OR _reconciled IS NULL OR _reconciled NOT BETWEEN 0 AND _accounts
   OR _blocking IS NULL OR _blocking NOT BETWEEN 0 AND 20000
   OR _warnings IS NULL OR _warnings NOT BETWEEN 0 AND 20000
   OR _breaches IS NULL OR _breaches NOT BETWEEN 0 AND 20000 THEN
    RAISE EXCEPTION 'Invalid or unsupported treasury review metadata';
 END IF;
 INSERT INTO public.treasury_review_cases(
  tenant_id,report_date,report_mode,source_status,risk_status,report_digest,
  policy_digest,account_count,reconciled_count,blocking_count,warning_count,breach_count,created_by
 ) VALUES(
  _tenant,_report_date,_mode,_source_status,_risk_status,_report_digest,
  _policy_digest,_accounts,_reconciled,_blocking,_warnings,_breaches,auth.uid()
 ) ON CONFLICT(tenant_id,report_digest,policy_digest) DO NOTHING
 RETURNING id INTO result_id;
 IF result_id IS NULL THEN
  existed:=true;
  SELECT id,status INTO STRICT result_id,current_status FROM public.treasury_review_cases
    WHERE tenant_id=_tenant AND report_digest=_report_digest AND policy_digest=_policy_digest;
 ELSE
  INSERT INTO public.treasury_review_events(tenant_id,case_id,actor_id,event_type)
  VALUES(_tenant,result_id,auth.uid(),'submitted');
 END IF;
 RETURN jsonb_build_object('caseId',result_id,'status',current_status,'alreadyExists',existed);
END $$;

CREATE OR REPLACE FUNCTION public.review_treasury_case(
 _tenant uuid, _case uuid, _decision text, _note text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE role_name text; c public.treasury_review_cases;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 SELECT role INTO role_name FROM public.tenant_members
  WHERE tenant_id=_tenant AND user_id=auth.uid();
 IF COALESCE(role_name,'') NOT IN('owner','admin')
   AND NOT public.is_platform_admin(auth.uid()) THEN
  RAISE EXCEPTION 'Independent tenant treasury reviewer required';
 END IF;
 IF _decision IS NULL OR _decision NOT IN('acknowledged','correction_requested')
   OR _note IS NULL OR length(trim(_note)) NOT BETWEEN 12 AND 1200 THEN
  RAISE EXCEPTION 'Valid review decision and explanation required';
 END IF;
 SELECT * INTO STRICT c FROM public.treasury_review_cases
   WHERE id=_case AND tenant_id=_tenant AND product_key='finvessa' FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM public.tenant_products tp
   WHERE tp.tenant_id=_tenant AND tp.product_key='finvessa' AND tp.status='active') THEN
  RAISE EXCEPTION 'Active Finvessa tenant product required';
 END IF;
 IF c.created_by=auth.uid() THEN
  RAISE EXCEPTION 'Segregation of duties: submitter cannot review own case';
 END IF;
 IF c.status<>'submitted' THEN
  RAISE EXCEPTION 'Case is already reviewed; append no duplicate decision';
 END IF;
 UPDATE public.treasury_review_cases SET
   status=_decision,reviewed_by=auth.uid(),reviewer_note=trim(_note),reviewed_at=now()
   WHERE id=_case AND tenant_id=_tenant;
 INSERT INTO public.treasury_review_events(
   tenant_id,case_id,actor_id,event_type,note
 ) VALUES(_tenant,_case,auth.uid(),_decision,trim(_note));
 RETURN jsonb_build_object('caseId',_case,'status',_decision,'reviewed',true);
END $$;

REVOKE ALL ON FUNCTION public.submit_treasury_review(
 uuid,date,text,text,text,text,text,integer,integer,integer,integer,integer
) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.submit_treasury_review(
 uuid,date,text,text,text,text,text,integer,integer,integer,integer,integer
) TO authenticated;
REVOKE ALL ON FUNCTION public.review_treasury_case(uuid,uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.review_treasury_case(uuid,uuid,text,text) TO authenticated;

-- 20261017213000_finvessa_treasury_source_readiness.sql
-- Finvessa TreasuryOS Phase 5: trusted read-only source onboarding + inactive schedule drafts.
-- NO banking API endpoints, credentials, raw CSV, financial amounts or executable
-- schedules are stored here. This migration DOES NOT deploy a background worker.


CREATE TABLE public.treasury_source_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL DEFAULT 'finvessa' CHECK(product_key='finvessa'),
  source_kind text NOT NULL CHECK(source_kind IN(
    'bank_opening','bank_transactions','cash_general_ledger','cash_forecast','liquidity_policy')),
  provider_family text NOT NULL CHECK(provider_family IN(
    'bank_api','erp_api','managed_sftp','managed_file')),
  provider_key text NOT NULL CHECK(provider_key ~ '^[a-z][a-z0-9.-]{1,79}$'),
  requested_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  rationale text NOT NULL CHECK(length(rationale) BETWEEN 12 AND 500),
  status text NOT NULL DEFAULT 'requested' CHECK(status IN('requested','withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,source_kind,provider_key)
);
CREATE INDEX treasury_source_requests_tenant_status
  ON public.treasury_source_requests(tenant_id,status,created_at DESC);

-- This table is written ONLY by an independently approved service-role
-- qualification/revocation process, which is NOT deployed in this phase.
-- No actual API URL, vault secret path, token, user bank details or credentials.
CREATE TABLE public.treasury_verified_sources (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL DEFAULT 'finvessa' CHECK(product_key='finvessa'),
  source_kind text NOT NULL CHECK(source_kind IN(
    'bank_opening','bank_transactions','cash_general_ledger','cash_forecast','liquidity_policy')),
  provider_family text NOT NULL CHECK(provider_family IN(
    'bank_api','erp_api','managed_sftp','managed_file')),
  provider_key text NOT NULL CHECK(provider_key ~ '^[a-z][a-z0-9.-]{1,79}$'),
  status text NOT NULL DEFAULT 'unverified'
    CHECK(status IN('unverified','sandbox_verified','production_verified','suspended')),
  read_only boolean NOT NULL DEFAULT true CHECK(read_only),
  verified_scopes text[] NOT NULL DEFAULT '{}'::text[]
    CHECK(cardinality(verified_scopes) <= 16),
  proof_reference text,
  verified_at timestamptz,
  valid_until timestamptz,
  last_successful_read_at timestamptz,
  PRIMARY KEY(tenant_id,source_kind),
  CONSTRAINT treasury_verified_proof_required CHECK(
    status IN('unverified','suspended') OR (
      length(coalesce(proof_reference,'')) BETWEEN 8 AND 180
      AND verified_at IS NOT NULL AND valid_until IS NOT NULL
      AND last_successful_read_at IS NOT NULL AND valid_until > verified_at
    )
  )
);

-- These are schedule proposals ONLY. An explicit non-active mode constraint
-- makes schedule activation impossible using this schema.
CREATE TABLE public.treasury_schedule_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL DEFAULT 'finvessa' CHECK(product_key='finvessa'),
  frequency text NOT NULL DEFAULT 'business_days' CHECK(frequency IN('daily','business_days')),
  timezone text NOT NULL DEFAULT 'Europe/London'
    CHECK(timezone IN('UTC','Europe/London','Europe/Berlin',
      'America/New_York','America/Chicago','Asia/Karachi')),
  proposed_at time without time zone NOT NULL DEFAULT time '08:00',
  delivery_mode text NOT NULL DEFAULT 'dashboard_only' CHECK(delivery_mode='dashboard_only'),
  run_mode text NOT NULL DEFAULT 'simulation_only' CHECK(run_mode='simulation_only'),
  activation_status text NOT NULL DEFAULT 'draft' CHECK(activation_status IN('draft','paused')),
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  last_edited_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX treasury_schedule_tenant_mode_idx
  ON public.treasury_schedule_drafts(tenant_id,activation_status);

DO $ddl$
DECLARE tab text;
BEGIN
  FOREACH tab IN ARRAY ARRAY[
    'treasury_source_requests','treasury_verified_sources','treasury_schedule_drafts'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',tab);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',tab);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated',tab);
    EXECUTE format('GRANT ALL ON public.%I TO service_role',tab);
  END LOOP;
END $ddl$;

CREATE POLICY "treasury source requests tenant read" ON public.treasury_source_requests
  FOR SELECT TO authenticated USING(
    (public.is_tenant_member(tenant_id,auth.uid()) OR public.is_platform_admin(auth.uid()))
    AND EXISTS(SELECT 1 FROM public.tenant_products tp
      WHERE tp.tenant_id=treasury_source_requests.tenant_id
        AND tp.product_key='finvessa' AND tp.status='active')
  );
CREATE POLICY "treasury verified sources tenant read" ON public.treasury_verified_sources
  FOR SELECT TO authenticated USING(
    (public.is_tenant_member(tenant_id,auth.uid()) OR public.is_platform_admin(auth.uid()))
    AND EXISTS(SELECT 1 FROM public.tenant_products tp
      WHERE tp.tenant_id=treasury_verified_sources.tenant_id
        AND tp.product_key='finvessa' AND tp.status='active')
  );
CREATE POLICY "treasury schedule draft tenant read" ON public.treasury_schedule_drafts
  FOR SELECT TO authenticated USING(
    (public.is_tenant_member(tenant_id,auth.uid()) OR public.is_platform_admin(auth.uid()))
    AND EXISTS(SELECT 1 FROM public.tenant_products tp
      WHERE tp.tenant_id=treasury_schedule_drafts.tenant_id
        AND tp.product_key='finvessa' AND tp.status='active')
  );

-- Idempotent, request-only user action. It NEVER inserts a verified connector.
CREATE OR REPLACE FUNCTION public.request_treasury_readonly_source(
  _tenant uuid,_kind text,_family text,_provider text,_rationale text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE member_role text; created uuid; existing_status text; existed boolean:=false;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT role INTO member_role FROM public.tenant_members
    WHERE tenant_id=_tenant AND user_id=auth.uid();
  IF COALESCE(member_role,'') NOT IN('owner','admin')
    AND NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Tenant treasury administrator required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.tenant_products tp
    WHERE tp.tenant_id=_tenant AND tp.product_key='finvessa' AND tp.status='active') THEN
    RAISE EXCEPTION 'Active Finvessa tenant entitlement required'; END IF;
  IF _kind IS NULL OR _kind NOT IN(
      'bank_opening','bank_transactions','cash_general_ledger','cash_forecast','liquidity_policy')
    OR _family IS NULL OR _family NOT IN('bank_api','erp_api','managed_sftp','managed_file')
    OR _provider IS NULL OR _provider !~ '^[a-z][a-z0-9.-]{1,79}$'
    OR _rationale IS NULL OR length(trim(_rationale)) NOT BETWEEN 12 AND 500 THEN
    RAISE EXCEPTION 'Invalid read-only source request'; END IF;
  INSERT INTO public.treasury_source_requests
    (tenant_id,source_kind,provider_family,provider_key,requested_by,rationale)
  VALUES(_tenant,_kind,_family,_provider,auth.uid(),trim(_rationale))
  ON CONFLICT(tenant_id,source_kind,provider_key) DO NOTHING
  RETURNING id INTO created;
  IF created IS NULL THEN
    existed:=true;
    SELECT id,status INTO STRICT created,existing_status
      FROM public.treasury_source_requests
      WHERE tenant_id=_tenant AND source_kind=_kind AND provider_key=_provider;
  ELSE existing_status:='requested'; END IF;
  RETURN jsonb_build_object(
    'requestId',created,'status',existing_status,'alreadyExists',existed
  );
END $$;

-- Drafts are never enqueued, activated or sent to external communication channels.
CREATE OR REPLACE FUNCTION public.save_treasury_schedule_draft(
  _tenant uuid,_frequency text,_timezone text,_run_time text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE member_role text; draft_id uuid; safe_time time;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT role INTO member_role FROM public.tenant_members
    WHERE tenant_id=_tenant AND user_id=auth.uid();
  IF COALESCE(member_role,'') NOT IN('owner','admin')
    AND NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Tenant treasury administrator required'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.tenant_products tp
    WHERE tp.tenant_id=_tenant AND tp.product_key='finvessa' AND tp.status='active') THEN
    RAISE EXCEPTION 'Active Finvessa tenant entitlement required'; END IF;
  IF _frequency IS NULL OR _frequency NOT IN('daily','business_days')
    OR _timezone IS NULL OR _timezone NOT IN(
      'UTC','Europe/London','Europe/Berlin','America/New_York','America/Chicago','Asia/Karachi')
    OR _run_time IS NULL OR _run_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN
    RAISE EXCEPTION 'Invalid schedule draft'; END IF;
  safe_time:=_run_time::time;
  INSERT INTO public.treasury_schedule_drafts(
    tenant_id,frequency,timezone,proposed_at,created_by,last_edited_by)
  VALUES(_tenant,_frequency,_timezone,safe_time,auth.uid(),auth.uid())
  ON CONFLICT(tenant_id) DO UPDATE SET
    frequency=EXCLUDED.frequency,timezone=EXCLUDED.timezone,
    proposed_at=EXCLUDED.proposed_at,activation_status='draft',
    last_edited_by=auth.uid(),updated_at=now()
  RETURNING id INTO draft_id;
  RETURN jsonb_build_object('draftId',draft_id,'status','draft','executionEnabled',false);
END $$;

REVOKE ALL ON FUNCTION public.request_treasury_readonly_source(
  uuid,text,text,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.save_treasury_schedule_draft(
  uuid,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.request_treasury_readonly_source(
  uuid,text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_treasury_schedule_draft(
  uuid,text,text,text) TO authenticated;

-- 20261018100000_finvessa_signed_source_receipts.sql
-- TreasuryOS Phase 6: metadata-only, service-role ingress receipts.
-- No raw bank content, account numbers, financial amounts, secrets, passwords,
-- payment instructions or executable schedules may be stored in these tables.
-- The separately approved server verifier MUST check actual payload SHA-256,
-- signature, tenant, provider and freshness before service-role insert.


CREATE TABLE public.treasury_signed_source_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  source_kind text NOT NULL CHECK(source_kind IN (
    'bank_opening','bank_transactions','cash_general_ledger','cash_forecast','liquidity_policy'
  )),
  provider_key text NOT NULL CHECK(provider_key ~ '^[a-z][a-z0-9.-]{1,79}$'),
  key_id text NOT NULL CHECK(length(key_id) BETWEEN 8 AND 120),
  event_id text NOT NULL CHECK(length(event_id) BETWEEN 8 AND 120),
  source_digest_sha256 text NOT NULL CHECK(source_digest_sha256 ~ '^[a-f0-9]{64}$'),
  source_bytes integer NOT NULL CHECK(source_bytes BETWEEN 1 AND 2000000),
  signature_verified boolean NOT NULL CHECK(signature_verified = true),
  verification_mode text NOT NULL DEFAULT 'sandbox_shadow'
    CHECK(verification_mode='sandbox_shadow'),
  received_at timestamptz NOT NULL,
  verified_at timestamptz NOT NULL DEFAULT now(),
  retention_until timestamptz NOT NULL DEFAULT (now() + interval '90 days'),
  UNIQUE(id,tenant_id),
  UNIQUE(tenant_id,provider_key,event_id)
);
CREATE INDEX treasury_signed_receipts_tenant_idx
  ON public.treasury_signed_source_receipts(tenant_id,verified_at DESC);

CREATE TABLE public.treasury_shadow_run_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  report_date date NOT NULL,
  source_bundle_sha256 text NOT NULL CHECK(source_bundle_sha256 ~ '^[a-f0-9]{64}$'),
  source_count integer NOT NULL DEFAULT 5 CHECK(source_count=5),
  source_status text NOT NULL CHECK(source_status IN('blocked','review_required','checked')),
  risk_status text NOT NULL CHECK(risk_status IN(
    'blocked','unassessed','breach','review_required','within_policy_assumptions'
  )),
  execution_mode text NOT NULL DEFAULT 'sandbox_shadow' CHECK(execution_mode='sandbox_shadow'),
  execution_enabled boolean NOT NULL DEFAULT false CHECK(execution_enabled=false),
  review_state text NOT NULL DEFAULT 'awaiting_review'
    CHECK(review_state='awaiting_review'),
  created_at timestamptz NOT NULL DEFAULT now(),
  retention_until timestamptz NOT NULL DEFAULT (now() + interval '90 days'),
  UNIQUE(id,tenant_id),
  UNIQUE(tenant_id,source_bundle_sha256)
);
CREATE INDEX treasury_shadow_runs_tenant_idx
  ON public.treasury_shadow_run_receipts(tenant_id,created_at DESC);

CREATE TABLE public.treasury_shadow_run_sources (
  run_id uuid NOT NULL,
  tenant_id uuid NOT NULL,
  receipt_id uuid NOT NULL,
  source_kind text NOT NULL CHECK(source_kind IN(
    'bank_opening','bank_transactions','cash_general_ledger','cash_forecast','liquidity_policy'
  )),
  FOREIGN KEY(run_id,tenant_id) REFERENCES public.treasury_shadow_run_receipts(id,tenant_id) ON DELETE RESTRICT,
  FOREIGN KEY(receipt_id,tenant_id) REFERENCES public.treasury_signed_source_receipts(id,tenant_id) ON DELETE RESTRICT,
  PRIMARY KEY(run_id,source_kind),
  UNIQUE(run_id,receipt_id)
);
CREATE INDEX treasury_shadow_sources_tenant_idx
  ON public.treasury_shadow_run_sources(tenant_id,run_id);

-- Authenticated clients can read tenant metadata only. No signed source data,
-- signing keys or raw report numbers are ever stored or returned.
DO $ddl$
DECLARE tab text;
BEGIN
  FOREACH tab IN ARRAY ARRAY[
    'treasury_signed_source_receipts',
    'treasury_shadow_run_receipts',
    'treasury_shadow_run_sources'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',tab);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',tab);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated',tab);
    EXECUTE format('GRANT ALL ON public.%I TO service_role',tab);
  END LOOP;
END $ddl$;

CREATE POLICY "treasury source receipts tenant read"
  ON public.treasury_signed_source_receipts
  FOR SELECT TO authenticated USING (
    (public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid()))
    AND EXISTS(SELECT 1 FROM public.tenant_products tp
      WHERE tp.tenant_id=treasury_signed_source_receipts.tenant_id
      AND tp.product_key='finvessa' AND tp.status='active')
  );
CREATE POLICY "treasury runs tenant read"
  ON public.treasury_shadow_run_receipts
  FOR SELECT TO authenticated USING (
    (public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid()))
    AND EXISTS(SELECT 1 FROM public.tenant_products tp
      WHERE tp.tenant_id=treasury_shadow_run_receipts.tenant_id
      AND tp.product_key='finvessa' AND tp.status='active')
  );
CREATE POLICY "treasury run source links tenant read"
  ON public.treasury_shadow_run_sources
  FOR SELECT TO authenticated USING (
    (public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid()))
    AND EXISTS(SELECT 1 FROM public.tenant_products tp
      WHERE tp.tenant_id=treasury_shadow_run_sources.tenant_id
      AND tp.product_key='finvessa' AND tp.status='active')
  );

-- Service-role-only metadata audit writes. The trusted source processor and
-- signer verification step are NOT deployed by creating this migration.
-- Postgres constraints prevent cross-tenant run/receipt linkage and replayed
-- provider event identifiers. They do NOT validate remote bank signatures.

-- 20261018223000_web_intelligence_scrapling_phase1.sql
-- Omniqora Web Intelligence phase 1: approved-source, tenant-entitled,
-- single-page public HTML snapshots. This is NOT an unrestricted web browser,
-- third-party MCP tool installation, or an automatic AI/RAG ingestion pipeline.


INSERT INTO public.service_catalogue
  (service_key,name,description,family,billable,provisioning_mode,status,metadata)
VALUES
  ('omniqora.web-intelligence','Omniqora Web Intelligence',
   'Review-gated public source snapshots for tenant-scoped research',
   'intelligence',true,'manual','beta',
   '{"engine":"scrapling","execution":"external-worker","activation":"manual"}'::jsonb)
ON CONFLICT (service_key) DO NOTHING;

CREATE TABLE public.web_intel_sources (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK(length(trim(name)) BETWEEN 3 AND 160),
 category text NOT NULL CHECK(category IN('food','regulatory','education','automotive','other')),
 url text NOT NULL UNIQUE CHECK(length(url) BETWEEN 12 AND 700),
 hostname text NOT NULL CHECK(length(hostname) BETWEEN 4 AND 253),
 purpose text NOT NULL CHECK(length(trim(purpose)) BETWEEN 16 AND 500),
 status text NOT NULL DEFAULT 'pending'
  CHECK(status IN('pending','approved','rejected','revoked')),
 max_chars integer NOT NULL DEFAULT 40000 CHECK(max_chars BETWEEN 1000 AND 50000),
 requested_by uuid NOT NULL REFERENCES auth.users(id),
 reviewed_by uuid REFERENCES auth.users(id),
 review_note text,
 reviewed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX web_intel_sources_review ON public.web_intel_sources(status,created_at DESC);

CREATE TABLE public.web_intel_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key),
 source_id uuid NOT NULL REFERENCES public.web_intel_sources(id),
 requested_by uuid NOT NULL REFERENCES auth.users(id),
 idempotency_key uuid NOT NULL,
 status text NOT NULL DEFAULT 'queued'
  CHECK(status IN('queued','running','succeeded','failed')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
 lease_token uuid,
 lease_expires_at timestamptz,
 http_status integer,
 failure_reason text,
 created_at timestamptz NOT NULL DEFAULT now(),
 started_at timestamptz,
 completed_at timestamptz,
 UNIQUE(tenant_id,product_key,idempotency_key),
 FOREIGN KEY(tenant_id,product_key)
  REFERENCES public.tenant_products(tenant_id,product_key) ON DELETE CASCADE
);
CREATE INDEX web_intel_jobs_queue ON public.web_intel_jobs(status,lease_expires_at,created_at);
CREATE INDEX web_intel_jobs_scope ON public.web_intel_jobs(tenant_id,product_key,created_at DESC);

CREATE TABLE public.web_intel_documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 job_id uuid NOT NULL UNIQUE REFERENCES public.web_intel_jobs(id) ON DELETE CASCADE,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key),
 source_id uuid NOT NULL REFERENCES public.web_intel_sources(id),
 source_url text NOT NULL,
 title text NOT NULL,
 content_text text NOT NULL CHECK(length(content_text) BETWEEN 1 AND 50000),
 content_sha256 text NOT NULL CHECK(content_sha256 ~ '^[0-9a-f]{64}$'),
 content_type text NOT NULL DEFAULT 'text/plain' CHECK(content_type='text/plain'),
 trust_level text NOT NULL DEFAULT 'untrusted_external'
   CHECK(trust_level='untrusted_external'),
 captured_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX web_intel_documents_scope ON public.web_intel_documents(tenant_id,product_key,captured_at DESC);

CREATE TABLE public.web_intel_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 job_id uuid NOT NULL REFERENCES public.web_intel_jobs(id) ON DELETE CASCADE,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 event_type text NOT NULL CHECK(event_type IN('queued','claimed','succeeded','failed','lease_expired')),
 details jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX web_intel_events_scope ON public.web_intel_events(tenant_id,job_id,created_at DESC);

DO $$
DECLARE tab text;
BEGIN
 FOREACH tab IN ARRAY ARRAY['web_intel_sources','web_intel_jobs','web_intel_documents','web_intel_events']
 LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',tab);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',tab);
  EXECUTE format('GRANT ALL ON public.%I TO service_role',tab);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated',tab);
 END LOOP;
END $$;

CREATE POLICY "web intel source visibility" ON public.web_intel_sources
 FOR SELECT TO authenticated
 USING(status='approved' OR public.is_platform_admin((select auth.uid())));

CREATE POLICY "web intel tenant jobs read" ON public.web_intel_jobs
 FOR SELECT TO authenticated
 USING(public.is_platform_admin((select auth.uid()))
    OR public.is_tenant_member(tenant_id,(select auth.uid())));

CREATE POLICY "web intel tenant documents read" ON public.web_intel_documents
 FOR SELECT TO authenticated
 USING(public.is_platform_admin((select auth.uid()))
    OR public.is_tenant_member(tenant_id,(select auth.uid())));

CREATE POLICY "web intel tenant events read" ON public.web_intel_events
 FOR SELECT TO authenticated
 USING(public.is_platform_admin((select auth.uid()))
    OR public.is_tenant_member(tenant_id,(select auth.uid())));

-- Source proposals never directly approve a URL. The worker independently
-- blocks private IPs, credentials, redirects, robots denial and non-HTML pages.
CREATE FUNCTION public.propose_web_intel_source(
 _name text,_category text,_url text,_purpose text
) RETURNS public.web_intel_sources
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rec public.web_intel_sources; host text;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_platform_admin(auth.uid()) THEN
  RAISE EXCEPTION 'Platform admin required'; END IF;
 IF _name IS NULL OR length(trim(_name)) NOT BETWEEN 3 AND 160
    OR _category IS NULL OR _category NOT IN('food','regulatory','education','automotive','other')
    OR _purpose IS NULL OR length(trim(_purpose)) NOT BETWEEN 16 AND 500
    OR _url IS NULL OR length(_url) NOT BETWEEN 12 AND 700
    OR _url !~ '^https://[a-z0-9.-]+(/[^[:space:]#]*)?$' THEN
  RAISE EXCEPTION 'Invalid public HTTPS source'; END IF;
 host := split_part(split_part(_url,'/',3),':',1);
 IF length(host) NOT BETWEEN 4 AND 253 OR host !~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$'
    OR host LIKE '%.local' OR host LIKE '%.internal' OR host LIKE '%.localhost'
    OR host IN ('localhost','metadata.google.internal')
    OR host ~ '^[0-9.]+$' THEN
  RAISE EXCEPTION 'Invalid source hostname'; END IF;
 INSERT INTO public.web_intel_sources
   (name,category,url,hostname,purpose,requested_by)
 VALUES (trim(_name),_category,_url,host,trim(_purpose),auth.uid())
 RETURNING * INTO rec;
 RETURN rec;
END $$;

CREATE FUNCTION public.review_web_intel_source(
 _source uuid,_decision text,_note text
) RETURNS public.web_intel_sources
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rec public.web_intel_sources;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_platform_admin(auth.uid()) THEN
  RAISE EXCEPTION 'Platform reviewer required'; END IF;
 IF _decision IS NULL OR _decision NOT IN('approved','rejected','revoked')
    OR _note IS NULL OR length(trim(_note)) NOT BETWEEN 16 AND 1000 THEN
  RAISE EXCEPTION 'Decision and review evidence required'; END IF;
 SELECT * INTO STRICT rec FROM public.web_intel_sources WHERE id=_source FOR UPDATE;
 IF rec.requested_by=auth.uid() THEN RAISE EXCEPTION 'Independent reviewer required'; END IF;
 IF (rec.status='pending' AND _decision NOT IN('approved','rejected'))
    OR (rec.status='approved' AND _decision<>'revoked')
    OR rec.status IN('rejected','revoked') THEN
  RAISE EXCEPTION 'Invalid source review transition'; END IF;
 UPDATE public.web_intel_sources
 SET status=_decision,reviewed_by=auth.uid(),reviewed_at=now(),review_note=trim(_note)
 WHERE id=_source RETURNING * INTO rec;
 RETURN rec;
END $$;

-- Client calls this narrow RPC; no direct INSERT/UPDATE/DELETE table grants.
CREATE FUNCTION public.queue_web_intel_job(
 _tenant uuid,_product text,_source uuid,_idempotency uuid
) RETURNS public.web_intel_jobs
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rec public.web_intel_jobs;
BEGIN
 IF auth.uid() IS NULL OR _idempotency IS NULL THEN
  RAISE EXCEPTION 'Authenticated idempotent request required'; END IF;
 IF NOT(public.is_platform_admin(auth.uid()) OR EXISTS(
  SELECT 1 FROM public.tenant_members m
  WHERE m.tenant_id=_tenant AND m.user_id=auth.uid() AND m.role IN('owner','admin')
 )) THEN RAISE EXCEPTION 'Tenant administrator required'; END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.tenant_products p
  WHERE p.tenant_id=_tenant AND p.product_key=_product AND p.status='active'
 ) THEN RAISE EXCEPTION 'Active tenant product required'; END IF;
 IF NOT public.has_tenant_entitlement(_tenant,'omniqora.web-intelligence') THEN
  RAISE EXCEPTION 'Web Intelligence entitlement required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.web_intel_sources s
               WHERE s.id=_source AND s.status='approved') THEN
  RAISE EXCEPTION 'Reviewed source required'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(_tenant::text, 0));
 SELECT * INTO rec FROM public.web_intel_jobs
  WHERE tenant_id=_tenant AND product_key=_product AND idempotency_key=_idempotency;
 IF FOUND THEN
  IF rec.source_id<>_source THEN RAISE EXCEPTION 'Idempotency key reused'; END IF;
  RETURN rec;
 END IF;
 IF (SELECT count(*) FROM public.web_intel_jobs
   WHERE tenant_id=_tenant AND status IN('queued','running')) >= 2 THEN
  RAISE EXCEPTION 'Tenant has reached the two-job limit'; END IF;
 IF EXISTS(SELECT 1 FROM public.web_intel_jobs
   WHERE tenant_id=_tenant AND source_id=_source
     AND created_at>now()-interval '60 minutes') THEN
  RAISE EXCEPTION 'Source has been requested within the last hour'; END IF;
 INSERT INTO public.web_intel_jobs(tenant_id,product_key,source_id,requested_by,idempotency_key)
 VALUES(_tenant,_product,_source,auth.uid(),_idempotency)
 RETURNING * INTO rec;
 INSERT INTO public.web_intel_events(job_id,tenant_id,event_type)
 VALUES(rec.id,_tenant,'queued');
 RETURN rec;
END $$;

-- Called ONLY by Omniqora server via service_role after authenticating the
-- private worker secret. No browser role has permission to claim/finish.
CREATE FUNCTION public.claim_web_intel_job()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rec public.web_intel_jobs; src public.web_intel_sources; lease uuid;
BEGIN
 UPDATE public.web_intel_jobs SET status='failed',failure_reason='lease_exhausted',
   completed_at=now(),lease_token=NULL,lease_expires_at=NULL
 WHERE status='running' AND lease_expires_at<now() AND attempts>=3;
 SELECT j.* INTO rec FROM public.web_intel_jobs j
 JOIN public.web_intel_sources s ON s.id=j.source_id AND s.status='approved'
 JOIN public.tenant_products p ON p.tenant_id=j.tenant_id
    AND p.product_key=j.product_key AND p.status='active'
 WHERE (j.status='queued' OR
       (j.status='running' AND j.lease_expires_at<now() AND j.attempts<3))
 AND public.has_tenant_entitlement(j.tenant_id,'omniqora.web-intelligence')
 ORDER BY j.created_at
 LIMIT 1 FOR UPDATE OF j SKIP LOCKED;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO STRICT src FROM public.web_intel_sources WHERE id=rec.source_id;
 lease := gen_random_uuid();
 UPDATE public.web_intel_jobs SET status='running',attempts=attempts+1,
   lease_token=lease,lease_expires_at=now()+interval '3 minutes',
   started_at=now(),failure_reason=NULL
 WHERE id=rec.id;
 INSERT INTO public.web_intel_events(job_id,tenant_id,event_type,details)
 VALUES(rec.id,rec.tenant_id,'claimed',jsonb_build_object('attempt',rec.attempts+1));
 RETURN jsonb_build_object(
  'jobId',rec.id,'leaseToken',lease,'tenantId',rec.tenant_id,
  'productKey',rec.product_key,'sourceId',src.id,'url',src.url,
  'hostname',src.hostname,'sourceName',src.name,'maxChars',src.max_chars
 );
END $$;

CREATE FUNCTION public.finish_web_intel_job(
 _job uuid,_lease uuid,_success boolean,_title text,
 _content text,_sha256 text,_http_status integer,_failure text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rec public.web_intel_jobs; src public.web_intel_sources;
BEGIN
 SELECT * INTO STRICT rec FROM public.web_intel_jobs WHERE id=_job FOR UPDATE;
 IF rec.status<>'running' OR rec.lease_token IS DISTINCT FROM _lease
    OR rec.lease_expires_at<=now() THEN
  RAISE EXCEPTION 'Invalid or expired worker lease'; END IF;
 IF _success THEN
  SELECT * INTO STRICT src FROM public.web_intel_sources
   WHERE id=rec.source_id AND status='approved';
  IF _content IS NULL OR length(_content) NOT BETWEEN 1 AND src.max_chars
     OR _sha256 IS NULL OR _sha256 !~ '^[0-9a-f]{64}$'
     OR _http_status NOT BETWEEN 200 AND 299 THEN
   RAISE EXCEPTION 'Invalid bounded evidence'; END IF;
  INSERT INTO public.web_intel_documents
   (job_id,tenant_id,product_key,source_id,source_url,title,content_text,content_sha256)
  VALUES(rec.id,rec.tenant_id,rec.product_key,rec.source_id,src.url,
         left(COALESCE(nullif(trim(_title),''),src.name),200),_content,_sha256);
 END IF;
 UPDATE public.web_intel_jobs SET status=CASE WHEN _success THEN 'succeeded' ELSE 'failed' END,
   http_status=_http_status, failure_reason=CASE WHEN _success THEN NULL ELSE left(COALESCE(_failure,'worker_failed'),300) END,
   lease_token=NULL,lease_expires_at=NULL,completed_at=now()
 WHERE id=rec.id;
 INSERT INTO public.web_intel_events(job_id,tenant_id,event_type,details)
 VALUES(rec.id,rec.tenant_id,CASE WHEN _success THEN 'succeeded' ELSE 'failed' END,
        jsonb_build_object('httpStatus',_http_status));
 RETURN jsonb_build_object('jobId',rec.id,'status',CASE WHEN _success THEN 'succeeded' ELSE 'failed' END);
END $$;

-- Limit EXECUTE as carefully as table DML: SECURITY DEFINER in public otherwise
-- inherits EXECUTE FROM PUBLIC by default in PostgreSQL.
REVOKE ALL ON FUNCTION public.propose_web_intel_source(text,text,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.review_web_intel_source(uuid,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.queue_web_intel_job(uuid,text,uuid,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.claim_web_intel_job() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.finish_web_intel_job(uuid,uuid,boolean,text,text,text,integer,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.propose_web_intel_source(text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_web_intel_source(uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.queue_web_intel_job(uuid,text,uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_web_intel_job() TO service_role;
GRANT EXECUTE ON FUNCTION public.finish_web_intel_job(uuid,uuid,boolean,text,text,text,integer,text) TO service_role;
GRANT USAGE,SELECT ON SEQUENCE public.web_intel_events_id_seq TO service_role;

-- 20261018235300_web_intelligence_monitoring_phase2.sql
-- Omniqora Web Intelligence Phase 2: explicitly enabled, reviewed-source
-- monitoring with bounded scheduling, in-app change evidence and retention.
-- Only trusted service_role code claims work; no external web access in SQL.


CREATE TABLE public.web_intel_monitors (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key),
 source_id uuid NOT NULL REFERENCES public.web_intel_sources(id),
 created_by uuid NOT NULL REFERENCES auth.users(id),
 updated_by uuid REFERENCES auth.users(id),
 enabled boolean NOT NULL DEFAULT false,
 interval_hours integer NOT NULL DEFAULT 168 CHECK(interval_hours IN(24,72,168)),
 retention_days integer NOT NULL DEFAULT 30 CHECK(retention_days IN(7,30,90)),
 next_due_at timestamptz,
 last_enqueued_at timestamptz,
 last_observed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,product_key,source_id),
 FOREIGN KEY(tenant_id,product_key)
  REFERENCES public.tenant_products(tenant_id,product_key) ON DELETE CASCADE,
 CONSTRAINT monitor_due_if_enabled CHECK(NOT enabled OR next_due_at IS NOT NULL)
);
CREATE INDEX web_intel_monitors_due ON public.web_intel_monitors(next_due_at)
 WHERE enabled;
CREATE INDEX web_intel_monitors_scope ON public.web_intel_monitors(tenant_id,product_key,updated_at DESC);

ALTER TABLE public.web_intel_jobs
 ADD COLUMN monitor_id uuid REFERENCES public.web_intel_monitors(id) ON DELETE SET NULL,
 ADD COLUMN trigger_kind text NOT NULL DEFAULT 'manual'
   CHECK(trigger_kind IN('manual','scheduled'));
CREATE INDEX web_intel_jobs_monitor ON public.web_intel_jobs(monitor_id,created_at DESC)
 WHERE monitor_id IS NOT NULL;

-- Preserve retention age for documents that already exist when migrating
-- from Phase 1; do not extend their lifespan from the migration date.
ALTER TABLE public.web_intel_documents ADD COLUMN retention_until timestamptz;
UPDATE public.web_intel_documents
 SET retention_until=captured_at + interval '30 days';
ALTER TABLE public.web_intel_documents
 ALTER COLUMN retention_until SET DEFAULT (now() + interval '30 days'),
 ALTER COLUMN retention_until SET NOT NULL;
CREATE INDEX web_intel_documents_expiry ON public.web_intel_documents(retention_until);

CREATE TABLE public.web_intel_changes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 job_id uuid NOT NULL UNIQUE REFERENCES public.web_intel_jobs(id) ON DELETE CASCADE,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key),
 source_id uuid NOT NULL REFERENCES public.web_intel_sources(id),
 new_document_id uuid REFERENCES public.web_intel_documents(id) ON DELETE SET NULL,
 previous_document_id uuid REFERENCES public.web_intel_documents(id) ON DELETE SET NULL,
 change_kind text NOT NULL CHECK(change_kind IN('initial','changed','unchanged')),
 previous_sha256 text CHECK(previous_sha256 IS NULL OR previous_sha256 ~ '^[0-9a-f]{64}$'),
 current_sha256 text NOT NULL CHECK(current_sha256 ~ '^[0-9a-f]{64}$'),
 detected_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX web_intel_changes_scope
 ON public.web_intel_changes(tenant_id,product_key,detected_at DESC);
CREATE INDEX web_intel_changes_source
 ON public.web_intel_changes(tenant_id,product_key,source_id,detected_at DESC);

ALTER TABLE public.web_intel_monitors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.web_intel_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.web_intel_monitors,public.web_intel_changes FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.web_intel_monitors,public.web_intel_changes TO service_role;
GRANT SELECT ON public.web_intel_monitors,public.web_intel_changes TO authenticated;

CREATE POLICY "web intel scoped monitor read" ON public.web_intel_monitors
 FOR SELECT TO authenticated
 USING(public.is_platform_admin((select auth.uid()))
       OR (public.is_tenant_member(tenant_id,(select auth.uid()))
           AND public.has_tenant_entitlement(tenant_id,'omniqora.web-intelligence')));
CREATE POLICY "web intel scoped change feed" ON public.web_intel_changes
 FOR SELECT TO authenticated
 USING(
  detected_at > now()-interval '120 days'
  AND (public.is_platform_admin((select auth.uid()))
    OR (public.is_tenant_member(tenant_id,(select auth.uid()))
        AND public.has_tenant_entitlement(tenant_id,'omniqora.web-intelligence')))
 );

-- Once a document expires, it must no longer be exposed via RLS even if
-- maintenance has not physically purged it yet.
DROP POLICY IF EXISTS "web intel tenant documents read" ON public.web_intel_documents;
CREATE POLICY "web intel tenant documents read" ON public.web_intel_documents
 FOR SELECT TO authenticated
 USING(
  retention_until > now()
  AND (public.is_platform_admin((select auth.uid()))
    OR (public.is_tenant_member(tenant_id,(select auth.uid()))
        AND public.has_tenant_entitlement(tenant_id,'omniqora.web-intelligence')))
 );

-- All monitor mutations happen through this one validated RPC.
-- This intentionally allows pausing without revoking an approved source.
CREATE FUNCTION public.configure_web_intel_monitor(
 _tenant uuid,_product text,_source uuid,
 _interval_hours integer,_retention_days integer,_enabled boolean
) RETURNS public.web_intel_monitors
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rec public.web_intel_monitors;
BEGIN
 IF auth.uid() IS NULL OR _enabled IS NULL OR
    _interval_hours IS NULL OR _interval_hours NOT IN(24,72,168) OR
    _retention_days IS NULL OR _retention_days NOT IN(7,30,90) THEN
  RAISE EXCEPTION 'Invalid monitor configuration'; END IF;
 IF NOT(public.is_platform_admin(auth.uid()) OR EXISTS(
   SELECT 1 FROM public.tenant_members m
    WHERE m.tenant_id=_tenant AND m.user_id=auth.uid()
      AND m.role IN('owner','admin'))) THEN
   RAISE EXCEPTION 'Tenant administrator required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.tenant_products p
   WHERE p.tenant_id=_tenant AND p.product_key=_product AND p.status='active')
   OR NOT public.has_tenant_entitlement(_tenant,'omniqora.web-intelligence') THEN
   RAISE EXCEPTION 'Active product and Web Intelligence entitlement required'; END IF;
 -- Revocation stops future scheduling. Existing monitors can still be paused
 -- by their tenant administrator, even after a source is revoked.
 IF NOT EXISTS(SELECT 1 FROM public.web_intel_sources s
    WHERE s.id=_source AND (
      s.status='approved'
      OR (NOT _enabled AND EXISTS(
        SELECT 1 FROM public.web_intel_monitors old_m
        WHERE old_m.tenant_id=_tenant AND old_m.product_key=_product
          AND old_m.source_id=_source
      ))
    )) THEN
   RAISE EXCEPTION 'Independently approved source required'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(_tenant::text,0));
 SELECT * INTO rec FROM public.web_intel_monitors m
  WHERE m.tenant_id=_tenant AND m.product_key=_product AND m.source_id=_source
  FOR UPDATE;
 IF NOT FOUND THEN
  IF (SELECT count(*) FROM public.web_intel_monitors WHERE tenant_id=_tenant)>=10
    THEN RAISE EXCEPTION 'Tenant maximum of ten source monitors reached'; END IF;
  INSERT INTO public.web_intel_monitors
     (tenant_id,product_key,source_id,created_by,updated_by,enabled,
      interval_hours,retention_days,next_due_at)
  VALUES(_tenant,_product,_source,auth.uid(),auth.uid(),_enabled,
         _interval_hours,_retention_days,CASE WHEN _enabled THEN now() ELSE NULL END)
  RETURNING * INTO rec;
 ELSE
  UPDATE public.web_intel_monitors
    SET enabled=_enabled,interval_hours=_interval_hours,retention_days=_retention_days,
        updated_by=auth.uid(),updated_at=now(),
        next_due_at=CASE WHEN _enabled THEN
         CASE WHEN rec.enabled AND rec.next_due_at IS NOT NULL
            THEN rec.next_due_at ELSE now() END ELSE NULL END
   WHERE id=rec.id RETURNING * INTO rec;
 END IF;
 RETURN rec;
END $$;

-- SQL-owned, low-volume queueing: workers can request due jobs, but cannot
-- choose tenant, source, credentials or schedule. A disabled service schedules
-- nothing. Advisory locking matches the Phase 1 manual-queue quota lock.
CREATE FUNCTION public.schedule_due_web_intel_monitors()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE monitor public.web_intel_monitors; queued integer := 0;
        created_job public.web_intel_jobs;
BEGIN
 FOR monitor IN
   SELECT m.* FROM public.web_intel_monitors m
   JOIN public.web_intel_sources s ON s.id=m.source_id AND s.status='approved'
   JOIN public.tenant_products tp ON tp.tenant_id=m.tenant_id
     AND tp.product_key=m.product_key AND tp.status='active'
   WHERE m.enabled AND m.next_due_at <= now()
     AND public.has_tenant_entitlement(m.tenant_id,'omniqora.web-intelligence')
     -- Filter backlogged and recently fetched sources BEFORE LIMIT 10 so
     -- tenants at quota cannot indefinitely starve unrelated due monitors.
     AND (SELECT count(*) FROM public.web_intel_jobs pending
          WHERE pending.tenant_id=m.tenant_id
            AND pending.status IN('queued','running'))<2
     AND NOT EXISTS(SELECT 1 FROM public.web_intel_jobs recent
          WHERE recent.tenant_id=m.tenant_id
            AND recent.source_id=m.source_id
            AND (recent.status IN('queued','running')
                 OR recent.created_at>now()-interval '60 minutes'))
   ORDER BY m.next_due_at,m.id
   LIMIT 10 FOR UPDATE OF m SKIP LOCKED
 LOOP
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(monitor.tenant_id::text,0));
  IF (SELECT count(*) FROM public.web_intel_jobs j
      WHERE j.tenant_id=monitor.tenant_id AND j.status IN('queued','running'))>=2
    THEN CONTINUE; END IF;
  IF EXISTS(SELECT 1 FROM public.web_intel_jobs j
      WHERE j.tenant_id=monitor.tenant_id AND j.source_id=monitor.source_id
        AND (j.status IN('queued','running')
             OR j.created_at>now()-interval '60 minutes'))
    THEN CONTINUE; END IF;

  INSERT INTO public.web_intel_jobs(
    tenant_id,product_key,source_id,requested_by,idempotency_key,
    monitor_id,trigger_kind
  ) VALUES (
    monitor.tenant_id,monitor.product_key,monitor.source_id,monitor.created_by,
    gen_random_uuid(),monitor.id,'scheduled'
  ) RETURNING * INTO created_job;
  INSERT INTO public.web_intel_events(job_id,tenant_id,event_type,details)
  VALUES(created_job.id,monitor.tenant_id,'queued',
         jsonb_build_object('trigger','scheduled','monitorId',monitor.id));
  UPDATE public.web_intel_monitors SET
    last_enqueued_at=now(),
    next_due_at=now()+make_interval(hours=>monitor.interval_hours),
    updated_at=now()
  WHERE id=monitor.id;
  queued:=queued+1;
 END LOOP;
 RETURN queued;
END $$;

-- Retention and changes are computed by the database, not accepted as
-- client/worker-supplied fields. The same source is compared only inside
-- the identical (tenant, product) scope.
CREATE FUNCTION public.set_web_intel_retention()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE lifetime integer := 30;
BEGIN
 SELECT COALESCE(m.retention_days,30) INTO lifetime
 FROM public.web_intel_jobs j
 LEFT JOIN public.web_intel_monitors m ON m.id=j.monitor_id
 WHERE j.id=NEW.job_id;
 NEW.retention_until :=
   NEW.captured_at + make_interval(days=>COALESCE(lifetime,30));
 RETURN NEW;
END $$;
CREATE TRIGGER web_intel_document_retention
 BEFORE INSERT ON public.web_intel_documents
 FOR EACH ROW EXECUTE FUNCTION public.set_web_intel_retention();

CREATE FUNCTION public.record_web_intel_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE previous public.web_intel_documents; kind text;
BEGIN
 SELECT d.* INTO previous FROM public.web_intel_documents d
 WHERE d.id<>NEW.id AND d.tenant_id=NEW.tenant_id
   AND d.product_key=NEW.product_key AND d.source_id=NEW.source_id
   AND d.retention_until>now()
 ORDER BY d.captured_at DESC,d.id DESC LIMIT 1;
 kind := CASE WHEN previous.id IS NULL THEN 'initial'
              WHEN previous.content_sha256=NEW.content_sha256 THEN 'unchanged'
              ELSE 'changed' END;

 INSERT INTO public.web_intel_changes(
   job_id,tenant_id,product_key,source_id,new_document_id,
   previous_document_id,change_kind,previous_sha256,current_sha256
 ) VALUES(
   NEW.job_id,NEW.tenant_id,NEW.product_key,NEW.source_id,NEW.id,
   previous.id,kind,previous.content_sha256,NEW.content_sha256
 );
 UPDATE public.web_intel_monitors m SET
  last_observed_at=now(),updated_at=now()
 FROM public.web_intel_jobs j
 WHERE j.id=NEW.job_id AND m.id=j.monitor_id
   AND m.tenant_id=NEW.tenant_id AND m.product_key=NEW.product_key;
 RETURN NEW;
END $$;
CREATE TRIGGER web_intel_document_change
 AFTER INSERT ON public.web_intel_documents
 FOR EACH ROW EXECUTE FUNCTION public.record_web_intel_change();

-- Low-volume maintenance. A document becomes unreadable immediately when
-- expired through RLS; hard-deletion is a separate bounded worker operation.
-- Hash-only metadata is retained for at most 120 days.
CREATE FUNCTION public.prune_web_intel_evidence()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE documents_removed integer := 0; changes_removed integer := 0;
BEGIN
 DELETE FROM public.web_intel_documents
 WHERE id IN (
   SELECT id FROM public.web_intel_documents
   WHERE retention_until<=now()
   ORDER BY retention_until,id LIMIT 100
 );
 GET DIAGNOSTICS documents_removed=ROW_COUNT;
 DELETE FROM public.web_intel_changes
 WHERE id IN (
   SELECT id FROM public.web_intel_changes
   WHERE detected_at<=now()-interval '120 days'
   ORDER BY detected_at,id LIMIT 100
 );
 GET DIAGNOSTICS changes_removed=ROW_COUNT;
 RETURN jsonb_build_object('documentsPurged',documents_removed,
                           'changeMetadataPurged',changes_removed);
END $$;

-- The existing authenticated worker polls "claim". It also advances a
-- bounded maintenance/scheduling tick; both RPCs are restricted to service_role.
CREATE OR REPLACE FUNCTION public.claim_web_intel_job()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rec public.web_intel_jobs; src public.web_intel_sources; lease uuid;
BEGIN
 PERFORM public.prune_web_intel_evidence();
 PERFORM public.schedule_due_web_intel_monitors();
 UPDATE public.web_intel_jobs SET status='failed',failure_reason='lease_exhausted',
   completed_at=now(),lease_token=NULL,lease_expires_at=NULL
 WHERE status='running' AND lease_expires_at<now() AND attempts>=3;

 SELECT j.* INTO rec FROM public.web_intel_jobs j
 JOIN public.web_intel_sources s ON s.id=j.source_id AND s.status='approved'
 JOIN public.tenant_products p ON p.tenant_id=j.tenant_id
   AND p.product_key=j.product_key AND p.status='active'
 WHERE (j.status='queued' OR
        (j.status='running' AND j.lease_expires_at<now() AND j.attempts<3))
   AND public.has_tenant_entitlement(j.tenant_id,'omniqora.web-intelligence')
 ORDER BY j.created_at
 LIMIT 1 FOR UPDATE OF j SKIP LOCKED;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT * INTO STRICT src FROM public.web_intel_sources WHERE id=rec.source_id;
 lease:=gen_random_uuid();
 UPDATE public.web_intel_jobs SET status='running',attempts=attempts+1,
   lease_token=lease,lease_expires_at=now()+interval '3 minutes',
   started_at=now(),failure_reason=NULL
 WHERE id=rec.id;
 INSERT INTO public.web_intel_events(job_id,tenant_id,event_type,details)
 VALUES(rec.id,rec.tenant_id,'claimed',jsonb_build_object('attempt',rec.attempts+1));
 RETURN jsonb_build_object(
  'jobId',rec.id,'leaseToken',lease,'tenantId',rec.tenant_id,
  'productKey',rec.product_key,'sourceId',src.id,'url',src.url,
  'hostname',src.hostname,'sourceName',src.name,'maxChars',src.max_chars
 );
END $$;

-- Public-schema SECURITY DEFINER functions are NOT automatically safe.
REVOKE ALL ON FUNCTION public.configure_web_intel_monitor(uuid,text,uuid,integer,integer,boolean)
 FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.configure_web_intel_monitor(uuid,text,uuid,integer,integer,boolean)
 TO authenticated;
REVOKE ALL ON FUNCTION public.schedule_due_web_intel_monitors()
 FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.prune_web_intel_evidence()
 FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.set_web_intel_retention()
 FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.record_web_intel_change()
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.schedule_due_web_intel_monitors(),
 public.prune_web_intel_evidence(),public.set_web_intel_retention(),
 public.record_web_intel_change() TO service_role;

-- 20261023090304_aegis_operations_core.sql
INSERT INTO public.product_catalogue(product_key,name,description,category,deployment_mode,status,metadata)
VALUES('aegis-command','Aegis Command','Physical security operations suite','security','hosted','internal','{"tenant_provisioning_enabled":false,"provider_activation_verified":false}'::jsonb)
ON CONFLICT(product_key) DO NOTHING;

CREATE TABLE public.aegis_operations(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 kind text NOT NULL CHECK(kind IN ('site','engagement','incident')),
 area text NOT NULL CHECK(area IN ('static-guarding','close-protection','access-control','mobile-patrol','event-security','control-room','retail','industrial','residential','journey','investigations','life-safety','workforce','commercial')),
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 200),
 status text NOT NULL,
 parent_id uuid,
 assigned_user_id uuid REFERENCES auth.users(id),
 details text NOT NULL DEFAULT '' CHECK(length(details)<=5000),
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
 request_id uuid NOT NULL,
 revision integer NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,id),UNIQUE(tenant_id,created_by,request_id),
 FOREIGN KEY(tenant_id,parent_id) REFERENCES public.aegis_operations(tenant_id,id),
 FOREIGN KEY(tenant_id,assigned_user_id) REFERENCES public.tenant_members(tenant_id,user_id)
);
CREATE INDEX aegis_operations_tenant_kind ON public.aegis_operations(tenant_id,kind,updated_at DESC);
CREATE TABLE public.aegis_operation_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 operation_id uuid NOT NULL,actor uuid NOT NULL REFERENCES auth.users(id),
 action text NOT NULL,revision integer NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,operation_id) REFERENCES public.aegis_operations(tenant_id,id)
);
CREATE INDEX aegis_events_tenant_time ON public.aegis_operation_events(tenant_id,created_at DESC);
ALTER TABLE public.aegis_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aegis_operation_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aegis_operations,public.aegis_operation_events FROM anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.aegis_operations TO authenticated;
GRANT SELECT ON public.aegis_operation_events TO authenticated;

CREATE FUNCTION public.aegis_member_access(_tenant uuid,_admin boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.tenant_members m JOIN public.tenant_products p ON p.tenant_id=m.tenant_id
 WHERE m.tenant_id=_tenant AND m.user_id=auth.uid() AND p.product_key='aegis-command' AND p.status='active'
 AND (NOT _admin OR m.role::text IN ('owner','admin')))
$$;
REVOKE ALL ON FUNCTION public.aegis_member_access(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aegis_member_access(uuid,boolean) TO authenticated;
CREATE POLICY aegis_read ON public.aegis_operations FOR SELECT TO authenticated USING(
 public.aegis_member_access(tenant_id) AND
 (public.aegis_member_access(tenant_id,true) OR (area NOT IN ('close-protection','journey','investigations') AND (created_by=auth.uid() OR assigned_user_id=auth.uid()))));
CREATE POLICY aegis_create ON public.aegis_operations FOR INSERT TO authenticated WITH CHECK(
 public.aegis_member_access(tenant_id) AND created_by=auth.uid() AND
 (public.aegis_member_access(tenant_id,true) OR (kind='incident' AND EXISTS(SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=aegis_operations.tenant_id AND m.user_id=auth.uid() AND m.role::text='agent') AND area NOT IN ('close-protection','journey','investigations') AND assigned_user_id IS NULL)));
CREATE POLICY aegis_update ON public.aegis_operations FOR UPDATE TO authenticated
 USING(public.aegis_member_access(tenant_id,true)) WITH CHECK(public.aegis_member_access(tenant_id,true));
CREATE POLICY aegis_event_read ON public.aegis_operation_events FOR SELECT TO authenticated USING(
 EXISTS(SELECT 1 FROM public.aegis_operations o WHERE o.tenant_id=aegis_operation_events.tenant_id AND o.id=operation_id));

CREATE FUNCTION public.aegis_validate_operation() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE p public.aegis_operations; allowed text[];
BEGIN
 allowed:=CASE NEW.kind WHEN 'site' THEN ARRAY['draft','active','archived'] WHEN 'engagement' THEN ARRAY['draft','scheduled','active','completed','cancelled'] ELSE ARRAY['open','review','resolved','closed'] END;
 IF NOT NEW.status=ANY(allowed) THEN RAISE EXCEPTION 'Invalid Aegis stage'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>allowed[1] OR NEW.revision<>1 THEN RAISE EXCEPTION 'New record must start at initial stage'; END IF;
 ELSE
  IF NEW.id<>OLD.id OR NEW.tenant_id<>OLD.tenant_id OR NEW.kind<>OLD.kind OR NEW.area<>OLD.area OR NEW.created_by<>OLD.created_by OR NEW.request_id<>OLD.request_id OR NEW.parent_id IS DISTINCT FROM OLD.parent_id THEN RAISE EXCEPTION 'Record identity is immutable'; END IF;
  IF NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Revision conflict'; END IF;
  IF NEW.status='cancelled' AND OLD.status IN ('completed','cancelled') THEN RAISE EXCEPTION 'Completed engagement is terminal'; END IF;
  IF NEW.status<>OLD.status AND NEW.status<>'cancelled' AND array_position(allowed,NEW.status)<>array_position(allowed,OLD.status)+1 THEN RAISE EXCEPTION 'Invalid stage transition'; END IF;
 END IF;
 IF NEW.kind='site' AND NEW.parent_id IS NOT NULL THEN RAISE EXCEPTION 'Site cannot have parent'; END IF;
 IF NEW.kind<>'site' THEN
  IF NEW.parent_id IS NULL THEN RAISE EXCEPTION 'Scoped parent required'; END IF;
  SELECT * INTO p FROM public.aegis_operations WHERE tenant_id=NEW.tenant_id AND id=NEW.parent_id;
  IF NOT FOUND OR p.area<>NEW.area OR p.kind NOT IN ('site','engagement') THEN RAISE EXCEPTION 'Accessible same-area parent required'; END IF;
  IF NEW.kind='engagement' AND p.kind<>'site' THEN RAISE EXCEPTION 'Engagement requires site parent'; END IF;
 END IF;
 NEW.updated_at:=now();RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.aegis_validate_operation() FROM PUBLIC,anon;
CREATE TRIGGER aegis_validate BEFORE INSERT OR UPDATE ON public.aegis_operations FOR EACH ROW EXECUTE FUNCTION public.aegis_validate_operation();

-- Trigger-only definer: authenticated clients have no event INSERT permission.
-- Uses NEW rows admitted through RLS; it is not a general-purpose RPC.
CREATE SCHEMA IF NOT EXISTS aegis_private;
REVOKE ALL ON SCHEMA aegis_private FROM PUBLIC,anon,authenticated;
CREATE FUNCTION aegis_private.audit_operation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.aegis_member_access(NEW.tenant_id) THEN RAISE EXCEPTION 'Authenticated Aegis member required'; END IF;
 INSERT INTO public.aegis_operation_events(tenant_id,operation_id,actor,action,revision)
 VALUES(NEW.tenant_id,NEW.id,auth.uid(),CASE WHEN TG_OP='INSERT' THEN 'created' ELSE 'updated:'||NEW.status END,NEW.revision);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION aegis_private.audit_operation() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER aegis_audit AFTER INSERT OR UPDATE ON public.aegis_operations FOR EACH ROW EXECUTE FUNCTION aegis_private.audit_operation();

-- 20261023091240_aegis_field_operations.sql
CREATE TABLE public.aegis_checkpoints(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 site_id uuid NOT NULL,label text NOT NULL CHECK(length(label) BETWEEN 1 AND 160),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','disabled')),
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
 UNIQUE(tenant_id,id),FOREIGN KEY(tenant_id,site_id) REFERENCES public.aegis_operations(tenant_id,id)
);
CREATE TABLE public.aegis_field_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 operation_id uuid NOT NULL,checkpoint_id uuid,actor uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
 kind text NOT NULL CHECK(kind IN ('attendance_in','attendance_out','checkpoint_observation','welfare_check')),
 note text NOT NULL DEFAULT '' CHECK(length(note)<=2000),
 request_id uuid NOT NULL,recorded_at timestamptz NOT NULL DEFAULT now(),
 evidence_class text NOT NULL DEFAULT 'operator_reported' CHECK(evidence_class='operator_reported'),
 UNIQUE(tenant_id,actor,request_id),FOREIGN KEY(tenant_id,operation_id) REFERENCES public.aegis_operations(tenant_id,id),
 FOREIGN KEY(tenant_id,checkpoint_id) REFERENCES public.aegis_checkpoints(tenant_id,id),
 CHECK((kind='checkpoint_observation')=(checkpoint_id IS NOT NULL))
);
CREATE UNIQUE INDEX aegis_one_attendance_event ON public.aegis_field_events(tenant_id,operation_id,actor,kind) WHERE kind IN ('attendance_in','attendance_out');
CREATE INDEX aegis_field_tenant_time ON public.aegis_field_events(tenant_id,recorded_at DESC);
ALTER TABLE public.aegis_checkpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aegis_field_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aegis_checkpoints,public.aegis_field_events FROM anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.aegis_checkpoints TO authenticated;
GRANT SELECT,INSERT ON public.aegis_field_events TO authenticated;
CREATE POLICY aegis_checkpoint_read ON public.aegis_checkpoints FOR SELECT TO authenticated USING(
 public.aegis_member_access(tenant_id) AND EXISTS(SELECT 1 FROM public.aegis_operations o WHERE o.tenant_id=aegis_checkpoints.tenant_id AND (o.id=site_id OR o.parent_id=site_id)));
CREATE POLICY aegis_checkpoint_create ON public.aegis_checkpoints FOR INSERT TO authenticated WITH CHECK(public.aegis_member_access(tenant_id,true) AND created_by=auth.uid());
CREATE POLICY aegis_checkpoint_update ON public.aegis_checkpoints FOR UPDATE TO authenticated USING(public.aegis_member_access(tenant_id,true)) WITH CHECK(public.aegis_member_access(tenant_id,true));
CREATE POLICY aegis_field_read ON public.aegis_field_events FOR SELECT TO authenticated USING(
 public.aegis_member_access(tenant_id) AND EXISTS(SELECT 1 FROM public.aegis_operations o WHERE o.tenant_id=aegis_field_events.tenant_id AND o.id=operation_id));
CREATE POLICY aegis_field_create ON public.aegis_field_events FOR INSERT TO authenticated WITH CHECK(
 public.aegis_member_access(tenant_id) AND actor=auth.uid() AND EXISTS(SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=aegis_field_events.tenant_id AND m.user_id=auth.uid() AND m.role::text IN ('owner','admin','agent')));
CREATE FUNCTION public.aegis_validate_checkpoint() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE site public.aegis_operations;
BEGIN
 IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW.tenant_id<>OLD.tenant_id OR NEW.site_id<>OLD.site_id OR NEW.created_by<>OLD.created_by) THEN RAISE EXCEPTION 'Checkpoint identity is immutable'; END IF;
 SELECT * INTO site FROM public.aegis_operations WHERE tenant_id=NEW.tenant_id AND id=NEW.site_id;
 IF NOT FOUND OR site.kind<>'site' THEN RAISE EXCEPTION 'Accessible site required'; END IF;RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.aegis_validate_checkpoint() FROM PUBLIC,anon;
CREATE TRIGGER aegis_checkpoint_validate BEFORE INSERT OR UPDATE ON public.aegis_checkpoints FOR EACH ROW EXECUTE FUNCTION public.aegis_validate_checkpoint();
CREATE FUNCTION public.aegis_validate_field_event() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE op public.aegis_operations; cp public.aegis_checkpoints;
BEGIN
 SELECT * INTO op FROM public.aegis_operations WHERE tenant_id=NEW.tenant_id AND id=NEW.operation_id;
 IF NOT FOUND OR op.kind<>'engagement' OR op.status<>'active' THEN RAISE EXCEPTION 'Accessible active engagement required'; END IF;
 IF NOT public.aegis_member_access(NEW.tenant_id,true) AND op.assigned_user_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Assigned officer required'; END IF;
 IF NEW.kind='attendance_out' AND NOT EXISTS(SELECT 1 FROM public.aegis_field_events WHERE tenant_id=NEW.tenant_id AND operation_id=NEW.operation_id AND actor=auth.uid() AND kind='attendance_in') THEN RAISE EXCEPTION 'Clock in before clock out'; END IF;
 IF NEW.kind IN ('checkpoint_observation','welfare_check') AND (NOT EXISTS(SELECT 1 FROM public.aegis_field_events WHERE tenant_id=NEW.tenant_id AND operation_id=NEW.operation_id AND actor=auth.uid() AND kind='attendance_in') OR EXISTS(SELECT 1 FROM public.aegis_field_events WHERE tenant_id=NEW.tenant_id AND operation_id=NEW.operation_id AND actor=auth.uid() AND kind='attendance_out')) THEN RAISE EXCEPTION 'Open attendance session required'; END IF;
 IF NEW.kind='checkpoint_observation' THEN
 SELECT * INTO cp FROM public.aegis_checkpoints WHERE tenant_id=NEW.tenant_id AND id=NEW.checkpoint_id;
 IF NOT FOUND OR cp.status<>'active' OR cp.site_id<>op.parent_id THEN RAISE EXCEPTION 'Active checkpoint at engagement site required'; END IF;
 END IF;
 NEW.actor:=auth.uid();NEW.recorded_at:=now();NEW.evidence_class:='operator_reported';RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.aegis_validate_field_event() FROM PUBLIC,anon;
CREATE TRIGGER aegis_field_validate BEFORE INSERT ON public.aegis_field_events FOR EACH ROW EXECUTE FUNCTION public.aegis_validate_field_event();

-- 20261023124717_aegis_access_custody.sql
CREATE TABLE public.aegis_resources(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 site_id uuid NOT NULL,kind text NOT NULL CHECK(kind IN ('visitor','key','equipment')),
 label text NOT NULL CHECK(length(label) BETWEEN 1 AND 160),host_ref text NOT NULL DEFAULT '' CHECK(length(host_ref)<=200),
 custodian_id uuid,stage text NOT NULL,note text NOT NULL DEFAULT '' CHECK(length(note)<=2000),
 request_id uuid NOT NULL,created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
 revision integer NOT NULL DEFAULT 1,updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,id),UNIQUE(tenant_id,created_by,request_id),
 FOREIGN KEY(tenant_id,site_id) REFERENCES public.aegis_operations(tenant_id,id),
 FOREIGN KEY(tenant_id,custodian_id) REFERENCES public.tenant_members(tenant_id,user_id)
);
CREATE INDEX aegis_resources_site_kind ON public.aegis_resources(tenant_id,site_id,kind,updated_at DESC);
CREATE TABLE public.aegis_resource_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,resource_id uuid NOT NULL,
 actor uuid NOT NULL REFERENCES auth.users(id),from_stage text,to_stage text NOT NULL,
 custodian_id uuid,previous_custodian_id uuid,note text NOT NULL DEFAULT '' CHECK(length(note)<=2000),revision integer NOT NULL,recorded_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,resource_id) REFERENCES public.aegis_resources(tenant_id,id)
);
CREATE INDEX aegis_resource_events_tenant_time ON public.aegis_resource_events(tenant_id,recorded_at DESC);
ALTER TABLE public.aegis_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aegis_resource_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aegis_resources,public.aegis_resource_events FROM anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.aegis_resources TO authenticated;
GRANT SELECT ON public.aegis_resource_events TO authenticated;
CREATE FUNCTION public.aegis_site_resource_access(_tenant uuid,_site uuid) RETURNS boolean
 LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 SELECT public.aegis_member_access(_tenant) AND EXISTS(
 SELECT 1 FROM public.aegis_operations o WHERE o.tenant_id=_tenant AND
 ((o.id=_site AND o.kind='site' AND o.status='active') OR (o.parent_id=_site AND o.kind='engagement' AND o.status='active')) AND
 (public.aegis_member_access(_tenant,true) OR o.assigned_user_id=auth.uid()))
$$;
REVOKE ALL ON FUNCTION public.aegis_site_resource_access(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aegis_site_resource_access(uuid,uuid) TO authenticated;
CREATE POLICY aegis_resources_read ON public.aegis_resources FOR SELECT TO authenticated USING(public.aegis_site_resource_access(tenant_id,site_id));
CREATE POLICY aegis_resources_create ON public.aegis_resources FOR INSERT TO authenticated WITH CHECK(public.aegis_member_access(tenant_id,true) AND created_by=auth.uid());
CREATE POLICY aegis_resources_update ON public.aegis_resources FOR UPDATE TO authenticated
 USING(public.aegis_site_resource_access(tenant_id,site_id) AND EXISTS(SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=aegis_resources.tenant_id AND m.user_id=auth.uid() AND m.role::text IN ('owner','admin','agent')))
 WITH CHECK(public.aegis_site_resource_access(tenant_id,site_id));
CREATE POLICY aegis_resource_events_read ON public.aegis_resource_events FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.aegis_resources r WHERE r.tenant_id=aegis_resource_events.tenant_id AND r.id=resource_id));
CREATE FUNCTION public.aegis_validate_resource() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE site public.aegis_operations; allowed boolean;
BEGIN
 SELECT * INTO site FROM public.aegis_operations WHERE tenant_id=NEW.tenant_id AND id=NEW.site_id;
 -- An assigned engagement can expose its site's resource records without exposing site notes.
 IF TG_OP='INSERT' AND (NOT FOUND OR site.kind<>'site' OR site.status<>'active') THEN RAISE EXCEPTION 'Accessible site required'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.revision<>1 OR NEW.stage<>(CASE WHEN NEW.kind='visitor' THEN 'expected' ELSE 'available' END) OR NEW.custodian_id IS NOT NULL THEN RAISE EXCEPTION 'Invalid resource initial state'; END IF;
 ELSE
  IF NEW.id<>OLD.id OR NEW.tenant_id<>OLD.tenant_id OR NEW.site_id<>OLD.site_id OR NEW.kind<>OLD.kind OR NEW.label<>OLD.label OR NEW.host_ref<>OLD.host_ref OR NEW.created_by<>OLD.created_by OR NEW.request_id<>OLD.request_id THEN RAISE EXCEPTION 'Resource identity is immutable'; END IF;
  IF NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Resource revision conflict'; END IF;
  IF NEW.stage=OLD.stage THEN RAISE EXCEPTION 'Choose a workflow transition'; END IF;
  IF NEW.kind='visitor' THEN
   allowed:=(OLD.stage='expected' AND NEW.stage IN ('approved','cancelled')) OR (OLD.stage='approved' AND NEW.stage IN ('onsite','cancelled')) OR (OLD.stage='onsite' AND NEW.stage='departed');
   IF NEW.stage IN ('approved','cancelled') AND NOT public.aegis_member_access(NEW.tenant_id,true) THEN RAISE EXCEPTION 'Supervisor approval required'; END IF;
  ELSE
   allowed:=(OLD.stage IN ('available','returned') AND NEW.stage IN ('issued','maintenance')) OR (OLD.stage='issued' AND NEW.stage IN ('returned','lost')) OR (OLD.stage='maintenance' AND NEW.stage='available');
   IF NEW.stage='lost' AND NEW.custodian_id IS DISTINCT FROM OLD.custodian_id THEN RAISE EXCEPTION 'Lost asset must retain last custodian'; END IF;
   IF NEW.stage IN ('maintenance','available','lost') AND NOT public.aegis_member_access(NEW.tenant_id,true) THEN RAISE EXCEPTION 'Supervisor review required'; END IF;
  END IF;
  IF NOT allowed THEN RAISE EXCEPTION 'Invalid resource transition'; END IF;
  IF length(trim(NEW.note))=0 THEN RAISE EXCEPTION 'Handover or review note required'; END IF;
 END IF;
 IF NEW.kind='visitor' AND (length(trim(NEW.host_ref))=0 OR NEW.custodian_id IS NOT NULL) THEN RAISE EXCEPTION 'Visitor requires host reference, without asset custodian'; END IF;
 IF NEW.kind<>'visitor' AND ((NEW.stage='issued' AND NEW.custodian_id IS NULL) OR (NEW.stage NOT IN ('issued','lost') AND NEW.custodian_id IS NOT NULL)) THEN RAISE EXCEPTION 'Custodian required only for issued or lost assets'; END IF;
 NEW.updated_at:=now();RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.aegis_validate_resource() FROM PUBLIC,anon;
CREATE TRIGGER aegis_resource_validate BEFORE INSERT OR UPDATE ON public.aegis_resources FOR EACH ROW EXECUTE FUNCTION public.aegis_validate_resource();
CREATE FUNCTION aegis_private.audit_resource() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.aegis_member_access(NEW.tenant_id) THEN RAISE EXCEPTION 'Authenticated Aegis member required'; END IF;
 INSERT INTO public.aegis_resource_events(tenant_id,resource_id,actor,from_stage,to_stage,custodian_id,previous_custodian_id,note,revision)
 VALUES(NEW.tenant_id,NEW.id,auth.uid(),CASE WHEN TG_OP='UPDATE' THEN OLD.stage ELSE NULL END,NEW.stage,NEW.custodian_id,CASE WHEN TG_OP='UPDATE' THEN OLD.custodian_id ELSE NULL END,NEW.note,NEW.revision);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION aegis_private.audit_resource() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER aegis_resource_audit AFTER INSERT OR UPDATE ON public.aegis_resources FOR EACH ROW EXECUTE FUNCTION aegis_private.audit_resource();

-- 20261023133415_aegis_inspections_reports.sql
CREATE TABLE public.aegis_reports(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),site_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('inspection','service_report')),title text NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 200),
 body text NOT NULL DEFAULT '' CHECK(length(body)<=10000),
 checks jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(checks)='array' AND jsonb_array_length(checks)<=30),
 stage text NOT NULL DEFAULT 'draft' CHECK(stage IN ('draft','submitted','approved','changes_requested')),
 review_note text NOT NULL DEFAULT '' CHECK(length(review_note)<=2000),reviewed_by uuid REFERENCES auth.users(id),
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),request_id uuid NOT NULL,revision integer NOT NULL DEFAULT 1,updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,id),UNIQUE(tenant_id,created_by,request_id),FOREIGN KEY(tenant_id,site_id) REFERENCES public.aegis_operations(tenant_id,id)
);
CREATE TABLE public.aegis_report_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,report_id uuid NOT NULL,actor uuid NOT NULL REFERENCES auth.users(id),
 revision integer NOT NULL,snapshot jsonb NOT NULL,recorded_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,report_id) REFERENCES public.aegis_reports(tenant_id,id)
);
CREATE INDEX aegis_reports_site ON public.aegis_reports(tenant_id,site_id,updated_at DESC);
CREATE INDEX aegis_report_events_time ON public.aegis_report_events(tenant_id,recorded_at DESC);
ALTER TABLE public.aegis_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aegis_report_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aegis_reports,public.aegis_report_events FROM anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.aegis_reports TO authenticated;
GRANT SELECT ON public.aegis_report_events TO authenticated;
CREATE POLICY aegis_reports_read ON public.aegis_reports FOR SELECT TO authenticated USING(public.aegis_site_resource_access(tenant_id,site_id));
CREATE POLICY aegis_reports_insert ON public.aegis_reports FOR INSERT TO authenticated WITH CHECK(created_by=auth.uid() AND public.aegis_site_resource_access(tenant_id,site_id) AND EXISTS(SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=aegis_reports.tenant_id AND m.user_id=auth.uid() AND m.role::text IN ('owner','admin','agent')));
CREATE POLICY aegis_reports_update ON public.aegis_reports FOR UPDATE TO authenticated USING(public.aegis_site_resource_access(tenant_id,site_id) AND (created_by=auth.uid() OR public.aegis_member_access(tenant_id,true))) WITH CHECK(public.aegis_site_resource_access(tenant_id,site_id));
CREATE POLICY aegis_report_events_read ON public.aegis_report_events FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.aegis_reports r WHERE r.tenant_id=aegis_report_events.tenant_id AND r.id=report_id));
CREATE FUNCTION public.aegis_validate_report() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE item jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=NEW.tenant_id AND m.user_id=auth.uid() AND m.role::text IN ('owner','admin','agent')) THEN RAISE EXCEPTION 'Report authoring role required'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.stage<>'draft' OR NEW.revision<>1 OR NEW.reviewed_by IS NOT NULL OR NEW.review_note<>'' THEN RAISE EXCEPTION 'Draft initial state required'; END IF;
 ELSE
  IF (NEW.id,NEW.tenant_id,NEW.site_id,NEW.kind,NEW.title,NEW.created_by,NEW.request_id) IS DISTINCT FROM (OLD.id,OLD.tenant_id,OLD.site_id,OLD.kind,OLD.title,OLD.created_by,OLD.request_id) THEN RAISE EXCEPTION 'Report identity is immutable'; END IF;
  IF NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Report revision conflict'; END IF;
  IF OLD.stage IN ('draft','changes_requested') AND NEW.stage IN ('draft','submitted') THEN
   IF auth.uid()<>OLD.created_by THEN RAISE EXCEPTION 'Only author may edit or submit'; END IF;
   NEW.reviewed_by:=NULL;NEW.review_note:='';
  ELSIF OLD.stage='submitted' AND NEW.stage IN ('approved','changes_requested') THEN
   IF NOT public.aegis_member_access(NEW.tenant_id,true) OR auth.uid()=OLD.created_by THEN RAISE EXCEPTION 'Independent supervisor required'; END IF;
   IF NEW.body<>OLD.body OR NEW.checks<>OLD.checks THEN RAISE EXCEPTION 'Review cannot alter submitted evidence'; END IF;
   IF length(trim(NEW.review_note))=0 THEN RAISE EXCEPTION 'Review note required'; END IF;
   NEW.reviewed_by:=auth.uid();
  ELSE RAISE EXCEPTION 'Invalid report transition'; END IF;
 END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.checks) LOOP
  IF jsonb_typeof(item)<>'object' OR NOT(item ?& ARRAY['label','result','finding']) OR (item - ARRAY['label','result','finding'])<>'{}'::jsonb OR
   jsonb_typeof(item->'label')<>'string' OR length(trim(item->>'label')) NOT BETWEEN 1 AND 160 OR
   jsonb_typeof(item->'result')<>'string' OR item->>'result' NOT IN ('pass','fail','not_applicable') OR
   jsonb_typeof(item->'finding')<>'string' OR length(item->>'finding')>2000 OR (item->>'result'='fail' AND length(trim(item->>'finding'))=0)
   THEN RAISE EXCEPTION 'Invalid checklist evidence'; END IF;
 END LOOP;
 IF NEW.stage='submitted' AND (length(trim(NEW.body))=0 OR (NEW.kind='inspection' AND jsonb_array_length(NEW.checks)=0)) THEN RAISE EXCEPTION 'Complete report evidence required'; END IF;
 NEW.updated_at:=now();RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.aegis_validate_report() FROM PUBLIC,anon;
CREATE TRIGGER aegis_report_validate BEFORE INSERT OR UPDATE ON public.aegis_reports FOR EACH ROW EXECUTE FUNCTION public.aegis_validate_report();
CREATE FUNCTION aegis_private.audit_report() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.aegis_member_access(NEW.tenant_id) THEN RAISE EXCEPTION 'Authenticated Aegis member required'; END IF;
 INSERT INTO public.aegis_report_events(tenant_id,report_id,actor,revision,snapshot) VALUES(NEW.tenant_id,NEW.id,auth.uid(),NEW.revision,to_jsonb(NEW));RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION aegis_private.audit_report() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER aegis_report_audit AFTER INSERT OR UPDATE ON public.aegis_reports FOR EACH ROW EXECUTE FUNCTION aegis_private.audit_report();

-- 20261023154911_aegis_corrective_actions.sql
CREATE TABLE public.aegis_corrective_actions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),report_id uuid NOT NULL,check_index integer NOT NULL CHECK(check_index BETWEEN 0 AND 29),
 assignee_id uuid NOT NULL,due_on date NOT NULL CHECK(isfinite(due_on)),priority text NOT NULL CHECK(priority IN ('normal','high','critical')),
 stage text NOT NULL DEFAULT 'open' CHECK(stage IN ('open','in_progress','submitted','closed')),
 evidence text NOT NULL DEFAULT '' CHECK(length(evidence)<=5000),review_note text NOT NULL DEFAULT '' CHECK(length(review_note)<=2000),reviewed_by uuid REFERENCES auth.users(id),
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),request_id uuid NOT NULL,revision integer NOT NULL DEFAULT 1,updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,id),UNIQUE(tenant_id,report_id,check_index),UNIQUE(tenant_id,created_by,request_id),
 FOREIGN KEY(tenant_id,report_id) REFERENCES public.aegis_reports(tenant_id,id),FOREIGN KEY(tenant_id,assignee_id) REFERENCES public.tenant_members(tenant_id,user_id)
);
CREATE TABLE public.aegis_corrective_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,action_id uuid NOT NULL,actor uuid NOT NULL REFERENCES auth.users(id),revision integer NOT NULL,snapshot jsonb NOT NULL,recorded_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,action_id) REFERENCES public.aegis_corrective_actions(tenant_id,id)
);
CREATE INDEX aegis_corrective_due ON public.aegis_corrective_actions(tenant_id,stage,due_on);
CREATE INDEX aegis_corrective_events_time ON public.aegis_corrective_events(tenant_id,recorded_at DESC);
ALTER TABLE public.aegis_corrective_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aegis_corrective_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aegis_corrective_actions,public.aegis_corrective_events FROM anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.aegis_corrective_actions TO authenticated;
GRANT SELECT ON public.aegis_corrective_events TO authenticated;
CREATE POLICY aegis_corrective_read ON public.aegis_corrective_actions FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.aegis_reports r WHERE r.tenant_id=aegis_corrective_actions.tenant_id AND r.id=report_id));
CREATE POLICY aegis_corrective_create ON public.aegis_corrective_actions FOR INSERT TO authenticated WITH CHECK(public.aegis_member_access(tenant_id,true) AND created_by=auth.uid());
CREATE POLICY aegis_corrective_update ON public.aegis_corrective_actions FOR UPDATE TO authenticated USING(public.aegis_member_access(tenant_id) AND (public.aegis_member_access(tenant_id,true) OR assignee_id=auth.uid())) WITH CHECK(public.aegis_member_access(tenant_id) AND (public.aegis_member_access(tenant_id,true) OR assignee_id=auth.uid()));
CREATE POLICY aegis_corrective_events_read ON public.aegis_corrective_events FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.aegis_corrective_actions a WHERE a.tenant_id=aegis_corrective_events.tenant_id AND a.id=action_id));
CREATE FUNCTION public.aegis_validate_corrective() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE source public.aegis_reports; target_role text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=NEW.tenant_id AND m.user_id=auth.uid() AND m.role::text IN ('owner','admin','agent')) THEN RAISE EXCEPTION 'Corrective action role required'; END IF;
 SELECT * INTO source FROM public.aegis_reports WHERE tenant_id=NEW.tenant_id AND id=NEW.report_id;
 IF NOT FOUND OR source.stage<>'approved' THEN RAISE EXCEPTION 'Accessible approved source report required'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.stage<>'open' OR NEW.revision<>1 OR NEW.evidence<>'' OR NEW.review_note<>'' OR NEW.reviewed_by IS NOT NULL THEN RAISE EXCEPTION 'Open initial state required'; END IF;
  IF source.checks->NEW.check_index->>'result' IS DISTINCT FROM 'fail' THEN RAISE EXCEPTION 'Failed source check required'; END IF;
  SELECT role::text INTO target_role FROM public.tenant_members WHERE tenant_id=NEW.tenant_id AND user_id=NEW.assignee_id;
  IF target_role IS NULL OR target_role NOT IN ('owner','admin','agent') THEN RAISE EXCEPTION 'Eligible tenant assignee required'; END IF;
  IF target_role='agent' AND NOT EXISTS(SELECT 1 FROM public.aegis_operations o WHERE o.tenant_id=NEW.tenant_id AND o.assigned_user_id=NEW.assignee_id AND o.status='active' AND o.area NOT IN ('close-protection','journey','investigations') AND ((o.kind='site' AND o.id=source.site_id) OR (o.kind='engagement' AND o.parent_id=source.site_id))) THEN RAISE EXCEPTION 'Assignee must have site access'; END IF;
 ELSE
  IF (NEW.id,NEW.tenant_id,NEW.report_id,NEW.check_index,NEW.assignee_id,NEW.due_on,NEW.priority,NEW.created_by,NEW.request_id) IS DISTINCT FROM (OLD.id,OLD.tenant_id,OLD.report_id,OLD.check_index,OLD.assignee_id,OLD.due_on,OLD.priority,OLD.created_by,OLD.request_id) THEN RAISE EXCEPTION 'Corrective identity is immutable'; END IF;
  IF NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Corrective revision conflict'; END IF;
  IF (OLD.stage='open' AND NEW.stage='in_progress') OR (OLD.stage='in_progress' AND NEW.stage IN ('in_progress','submitted')) THEN
   IF auth.uid()<>OLD.assignee_id THEN RAISE EXCEPTION 'Only assignee may record remediation'; END IF;
   NEW.reviewed_by:=NULL;NEW.review_note:='';
   IF NEW.stage='submitted' AND length(trim(NEW.evidence))=0 THEN RAISE EXCEPTION 'Remediation evidence required'; END IF;
  ELSIF OLD.stage='submitted' AND NEW.stage IN ('closed','in_progress') THEN
   IF NOT public.aegis_member_access(NEW.tenant_id,true) OR auth.uid()=OLD.assignee_id THEN RAISE EXCEPTION 'Independent supervisor required'; END IF;
   IF NEW.evidence<>OLD.evidence THEN RAISE EXCEPTION 'Review cannot alter remediation evidence'; END IF;
   IF length(trim(NEW.review_note))=0 THEN RAISE EXCEPTION 'Review note required'; END IF;
   NEW.reviewed_by:=auth.uid();
  ELSE RAISE EXCEPTION 'Invalid corrective transition'; END IF;
 END IF;
 NEW.updated_at:=now();RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.aegis_validate_corrective() FROM PUBLIC,anon;
CREATE TRIGGER aegis_corrective_validate BEFORE INSERT OR UPDATE ON public.aegis_corrective_actions FOR EACH ROW EXECUTE FUNCTION public.aegis_validate_corrective();
CREATE FUNCTION aegis_private.audit_corrective() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.aegis_member_access(NEW.tenant_id) THEN RAISE EXCEPTION 'Authenticated Aegis member required'; END IF;
 INSERT INTO public.aegis_corrective_events(tenant_id,action_id,actor,revision,snapshot) VALUES(NEW.tenant_id,NEW.id,auth.uid(),NEW.revision,to_jsonb(NEW));RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION aegis_private.audit_corrective() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER aegis_corrective_audit AFTER INSERT OR UPDATE ON public.aegis_corrective_actions FOR EACH ROW EXECUTE FUNCTION aegis_private.audit_corrective();

-- 20261023162053_aegis_shift_handovers.sql
CREATE TABLE public.aegis_handovers(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),site_id uuid NOT NULL,
 incoming_id uuid NOT NULL,created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),request_id uuid NOT NULL,
 summary text NOT NULL CHECK(length(trim(summary)) BETWEEN 1 AND 5000),outstanding text NOT NULL DEFAULT '' CHECK(length(outstanding)<=5000),
 stage text NOT NULL DEFAULT 'draft' CHECK(stage IN ('draft','offered','returned','acknowledged')),
 response text NOT NULL DEFAULT '' CHECK(length(response)<=2000),revision integer NOT NULL DEFAULT 1,updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,id),UNIQUE(tenant_id,created_by,request_id),CHECK(incoming_id<>created_by),
 FOREIGN KEY(tenant_id,site_id) REFERENCES public.aegis_operations(tenant_id,id),FOREIGN KEY(tenant_id,incoming_id) REFERENCES public.tenant_members(tenant_id,user_id)
);
CREATE TABLE public.aegis_handover_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,handover_id uuid NOT NULL,actor uuid NOT NULL REFERENCES auth.users(id),revision integer NOT NULL,snapshot jsonb NOT NULL,recorded_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,handover_id) REFERENCES public.aegis_handovers(tenant_id,id)
);
CREATE INDEX aegis_handovers_site_time ON public.aegis_handovers(tenant_id,site_id,updated_at DESC);
CREATE INDEX aegis_handover_events_time ON public.aegis_handover_events(tenant_id,recorded_at DESC);
ALTER TABLE public.aegis_handovers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aegis_handover_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aegis_handovers,public.aegis_handover_events FROM anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.aegis_handovers TO authenticated;
GRANT SELECT ON public.aegis_handover_events TO authenticated;
CREATE POLICY aegis_handovers_read ON public.aegis_handovers FOR SELECT TO authenticated USING(public.aegis_site_resource_access(tenant_id,site_id) AND (public.aegis_member_access(tenant_id,true) OR created_by=auth.uid() OR incoming_id=auth.uid()));
CREATE POLICY aegis_handovers_create ON public.aegis_handovers FOR INSERT TO authenticated WITH CHECK(public.aegis_site_resource_access(tenant_id,site_id) AND created_by=auth.uid());
CREATE POLICY aegis_handovers_update ON public.aegis_handovers FOR UPDATE TO authenticated USING(public.aegis_site_resource_access(tenant_id,site_id) AND (created_by=auth.uid() OR incoming_id=auth.uid())) WITH CHECK(public.aegis_site_resource_access(tenant_id,site_id) AND (created_by=auth.uid() OR incoming_id=auth.uid()));
CREATE POLICY aegis_handover_events_read ON public.aegis_handover_events FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.aegis_handovers h WHERE h.tenant_id=aegis_handover_events.tenant_id AND h.id=handover_id));
CREATE FUNCTION public.aegis_validate_handover() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=NEW.tenant_id AND m.user_id=auth.uid() AND m.role::text IN ('owner','admin','agent')) THEN RAISE EXCEPTION 'Handover authoring role required'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.stage<>'draft' OR NEW.revision<>1 OR NEW.response<>'' THEN RAISE EXCEPTION 'Draft initial state required'; END IF;
 ELSE
  IF (NEW.id,NEW.tenant_id,NEW.site_id,NEW.incoming_id,NEW.created_by,NEW.request_id) IS DISTINCT FROM (OLD.id,OLD.tenant_id,OLD.site_id,OLD.incoming_id,OLD.created_by,OLD.request_id) THEN RAISE EXCEPTION 'Handover identity is immutable'; END IF;
  IF NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Handover revision conflict'; END IF;
  IF OLD.stage IN ('draft','returned') AND NEW.stage IN ('draft','offered') THEN
   IF auth.uid()<>OLD.created_by THEN RAISE EXCEPTION 'Only outgoing author may offer'; END IF;
   NEW.response:='';
  ELSIF OLD.stage='offered' AND NEW.stage IN ('returned','acknowledged') THEN
   IF auth.uid()<>OLD.incoming_id THEN RAISE EXCEPTION 'Only incoming recipient may respond'; END IF;
   IF (NEW.summary,NEW.outstanding) IS DISTINCT FROM (OLD.summary,OLD.outstanding) THEN RAISE EXCEPTION 'Response cannot alter offered evidence'; END IF;
   IF length(trim(NEW.response))=0 THEN RAISE EXCEPTION 'Acknowledgement or return note required'; END IF;
  ELSE RAISE EXCEPTION 'Invalid handover transition'; END IF;
 END IF;
 -- Eligibility uses existing tenant membership and site assignment without exposing a staff directory.
 -- Incoming recipients independently prove current site access when they respond.
 IF TG_OP='INSERT' OR NEW.stage='offered' THEN
  IF NOT EXISTS(SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=NEW.tenant_id AND m.user_id=NEW.incoming_id AND m.role::text IN ('owner','admin','agent')) THEN RAISE EXCEPTION 'Eligible incoming tenant member required'; END IF;
 END IF;
 NEW.updated_at:=now();RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.aegis_validate_handover() FROM PUBLIC,anon;
CREATE TRIGGER aegis_handover_validate BEFORE INSERT OR UPDATE ON public.aegis_handovers FOR EACH ROW EXECUTE FUNCTION public.aegis_validate_handover();
CREATE FUNCTION aegis_private.audit_handover() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.aegis_member_access(NEW.tenant_id) THEN RAISE EXCEPTION 'Authenticated Aegis member required'; END IF;
 INSERT INTO public.aegis_handover_events(tenant_id,handover_id,actor,revision,snapshot) VALUES(NEW.tenant_id,NEW.id,auth.uid(),NEW.revision,to_jsonb(NEW));RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION aegis_private.audit_handover() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER aegis_handover_audit AFTER INSERT OR UPDATE ON public.aegis_handovers FOR EACH ROW EXECUTE FUNCTION aegis_private.audit_handover();

-- 20261023200416_aegis_post_orders.sql
CREATE TABLE public.aegis_post_orders(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),site_id uuid NOT NULL,
 version integer NOT NULL DEFAULT 1,title text NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 200),content text NOT NULL CHECK(length(trim(content)) BETWEEN 1 AND 15000),
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),request_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,id),UNIQUE(tenant_id,site_id,version),UNIQUE(tenant_id,created_by,request_id),FOREIGN KEY(tenant_id,site_id) REFERENCES public.aegis_operations(tenant_id,id)
);
CREATE TABLE public.aegis_post_order_receipts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,order_id uuid NOT NULL,actor uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),recorded_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,order_id,actor),FOREIGN KEY(tenant_id,order_id) REFERENCES public.aegis_post_orders(tenant_id,id)
);
CREATE INDEX aegis_post_orders_site ON public.aegis_post_orders(tenant_id,site_id,version DESC);
CREATE INDEX aegis_post_receipts_time ON public.aegis_post_order_receipts(tenant_id,recorded_at DESC);
ALTER TABLE public.aegis_post_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aegis_post_order_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.aegis_post_orders,public.aegis_post_order_receipts FROM anon,authenticated;
GRANT SELECT,INSERT ON public.aegis_post_orders,public.aegis_post_order_receipts TO authenticated;
CREATE POLICY aegis_post_orders_read ON public.aegis_post_orders FOR SELECT TO authenticated USING(public.aegis_site_resource_access(tenant_id,site_id));
CREATE POLICY aegis_post_orders_publish ON public.aegis_post_orders FOR INSERT TO authenticated WITH CHECK(public.aegis_member_access(tenant_id,true) AND created_by=auth.uid());
CREATE POLICY aegis_post_receipts_read ON public.aegis_post_order_receipts FOR SELECT TO authenticated USING((actor=auth.uid() OR public.aegis_member_access(tenant_id,true)) AND EXISTS(SELECT 1 FROM public.aegis_post_orders o WHERE o.tenant_id=aegis_post_order_receipts.tenant_id AND o.id=order_id));
CREATE POLICY aegis_post_receipts_create ON public.aegis_post_order_receipts FOR INSERT TO authenticated WITH CHECK(public.aegis_member_access(tenant_id) AND actor=auth.uid() AND EXISTS(SELECT 1 FROM public.aegis_post_orders o WHERE o.tenant_id=aegis_post_order_receipts.tenant_id AND o.id=order_id));
CREATE FUNCTION public.aegis_validate_post_order() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
 -- Serialise publishers on the existing site row before allocating a version.
 PERFORM 1 FROM public.aegis_operations WHERE tenant_id=NEW.tenant_id AND id=NEW.site_id AND kind='site' AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Accessible active site required'; END IF;
 SELECT COALESCE(max(version),0)+1 INTO NEW.version FROM public.aegis_post_orders WHERE tenant_id=NEW.tenant_id AND site_id=NEW.site_id;
 NEW.created_by:=auth.uid();NEW.created_at:=now();RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.aegis_validate_post_order() FROM PUBLIC,anon;
CREATE TRIGGER aegis_post_order_validate BEFORE INSERT ON public.aegis_post_orders FOR EACH ROW EXECUTE FUNCTION public.aegis_validate_post_order();
CREATE FUNCTION public.aegis_validate_post_receipt() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE source public.aegis_post_orders;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=NEW.tenant_id AND m.user_id=auth.uid() AND m.role::text IN ('owner','admin','agent')) THEN RAISE EXCEPTION 'Officer authoring role required'; END IF;
 SELECT * INTO source FROM public.aegis_post_orders WHERE tenant_id=NEW.tenant_id AND id=NEW.order_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Accessible post order required'; END IF;
 IF source.version<>(SELECT max(version) FROM public.aegis_post_orders WHERE tenant_id=NEW.tenant_id AND site_id=source.site_id) THEN RAISE EXCEPTION 'Superseded instructions; refresh before acknowledging'; END IF;
 NEW.actor:=auth.uid();NEW.recorded_at:=now();RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.aegis_validate_post_receipt() FROM PUBLIC,anon;
CREATE TRIGGER aegis_post_receipt_validate BEFORE INSERT ON public.aegis_post_order_receipts FOR EACH ROW EXECUTE FUNCTION public.aegis_validate_post_receipt();
CREATE VIEW public.aegis_post_orders_status WITH (security_invoker=true) AS SELECT o.*, NOT EXISTS(SELECT 1 FROM public.aegis_post_orders newer WHERE newer.tenant_id=o.tenant_id AND newer.site_id=o.site_id AND newer.version>o.version) AS is_current FROM public.aegis_post_orders o;
REVOKE ALL ON public.aegis_post_orders_status FROM anon,authenticated;
GRANT SELECT ON public.aegis_post_orders_status TO authenticated;
