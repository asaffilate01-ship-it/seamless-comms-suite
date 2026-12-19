-- Forward-only tracked candidate after 0008. Drizzle owns the transaction.
-- Selectively incorporates Practice prerequisites from 20261003203000, the
-- 20261004194500 workspace, and the 20261218230500 scoped worker.
SET LOCAL lock_timeout='5s';
DO $$ DECLARE t text; BEGIN
 IF to_regclass('public.sales_sequence_actions') IS NULL OR
    to_regclass('public.tenant_domain_verification_attempts') IS NULL OR
    to_regclass('public.aegis_operations') IS NULL OR
    to_regprocedure('public.connect_authorised(uuid,text,text,text)') IS NULL OR
    position('connectProduct' in pg_get_functiondef(to_regprocedure('public.connect_authorised(uuid,text,text,text)')))=0
 THEN RAISE EXCEPTION 'Check Practice hosted baseline: require tracked 0003-0008'; END IF;
 FOREACH t IN ARRAY ARRAY['practice_clients','practice_engagements','practice_deadlines','customer_portal_users','practice_service_templates','practice_job_phases','practice_document_requests','practice_request_documents','practice_time_entries','practice_fee_items','practice_proposals','practice_signature_requests','practice_submissions','practice_recurring_work','practice_client_portal_access','practice_work_audit','practice_worker_receipts'] LOOP
   IF to_regclass('public.'||t) IS NOT NULL THEN
    RAISE EXCEPTION 'Check Practice hosted baseline: existing %; reconcile, do not replay',t;
   END IF;
 END LOOP;
 IF to_regprocedure('public.run_scoped_practice_batch(uuid,text,uuid,integer)') IS NOT NULL
    OR EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='practice_private')
 THEN RAISE EXCEPTION 'Check Practice hosted baseline: existing worker or private schema'; END IF;
 IF (SELECT count(*) FROM public.service_catalogue WHERE service_key IN
  ('omniqora.crm','omniqora.documents','omniqora.identity','omniqora.automation'))<>4
    OR (SELECT count(*) FROM public.product_catalogue WHERE product_key IN
     ('omniqora','omniqora-accounts','taxcenda'))<>3
 THEN RAISE EXCEPTION 'Check Practice hosted baseline: missing catalogue dependencies'; END IF;
 IF EXISTS(SELECT 1 FROM public.service_catalogue WHERE service_key IN ('omniqora.practice','omniqora.practice-delivery'))
 THEN RAISE EXCEPTION 'Check Practice hosted baseline: existing Practice catalogue'; END IF;
END $$;

INSERT INTO public.service_catalogue(service_key,name,description,family,owner_product_key,billable,provisioning_mode,status)
VALUES ('omniqora.practice','Practice Operations','Clients, engagements, deadlines, work queues and review controls.','accounting','omniqora',true,'automatic','active');
INSERT INTO public.service_dependencies(service_key,depends_on_service_key)
VALUES ('omniqora.practice','omniqora.crm') ON CONFLICT DO NOTHING;
-- Optional catalogue mappings only; no tenant entitlement or provider activation.
INSERT INTO public.product_services(product_key,service_key,default_enabled,required)
SELECT product_key,'omniqora.practice',false,false FROM public.product_catalogue
WHERE product_key IN ('omniqora','omniqora-accounts','taxcenda') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.practice_clients(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 client_ref text NOT NULL,
 person_id uuid REFERENCES public.crm_people(id) ON DELETE SET NULL,
 company_id uuid REFERENCES public.crm_companies(id) ON DELETE SET NULL,
 display_name text NOT NULL,
 status text NOT NULL DEFAULT 'active' CHECK(status IN('prospect','onboarding','active','on_hold','former')),
 jurisdiction text,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,product_key,client_ref)
);

CREATE TABLE IF NOT EXISTS public.practice_engagements(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 client_id uuid NOT NULL REFERENCES public.practice_clients(id) ON DELETE CASCADE,
 engagement_type text NOT NULL,
 period_start date,
 period_end date,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','active','review','complete','closed','cancelled')),
 owner_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 scope jsonb NOT NULL DEFAULT '{}'::jsonb,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.practice_deadlines(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 client_id uuid NOT NULL REFERENCES public.practice_clients(id) ON DELETE CASCADE,
 engagement_id uuid REFERENCES public.practice_engagements(id) ON DELETE CASCADE,
 deadline_type text NOT NULL,
 due_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'due' CHECK(status IN('due','in_progress','filed','complete','waived','overdue')),
 authority_ref text,
 evidence_document_id uuid REFERENCES public.document_records(id) ON DELETE SET NULL,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.customer_portal_users(
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 person_id uuid REFERENCES public.crm_people(id) ON DELETE SET NULL,
 status text NOT NULL DEFAULT 'active' CHECK(status IN('active','suspended','revoked')),
 permissions text[] NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,product_key,user_id)
);

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['practice_clients','practice_engagements','practice_deadlines'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon',t);
  EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON public.%I TO authenticated',t);
  EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING(public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid()))','practice base read '||t,t);
  EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING(public.is_platform_admin(auth.uid()) OR public.can_write(tenant_id,auth.uid())) WITH CHECK(public.is_platform_admin(auth.uid()) OR public.can_write(tenant_id,auth.uid()))','practice base write '||t,t);
 END LOOP;
END $$;
ALTER TABLE public.customer_portal_users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.customer_portal_users FROM PUBLIC,anon;
GRANT ALL ON public.customer_portal_users TO service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.customer_portal_users TO authenticated;
CREATE POLICY "customer portal membership read" ON public.customer_portal_users FOR SELECT TO authenticated
 USING(user_id=auth.uid() OR public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]));
CREATE POLICY "customer portal membership admin" ON public.customer_portal_users FOR ALL TO authenticated
 USING(public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]))
 WITH CHECK(public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]));

CREATE SCHEMA practice_private;
REVOKE ALL ON SCHEMA practice_private FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA practice_private TO authenticated,service_role;
CREATE FUNCTION practice_private.scope_enabled(_tenant uuid,_product text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.tenants t
 JOIN public.tenant_products p ON p.tenant_id=t.id
 JOIN public.product_services ps ON ps.product_key=p.product_key AND ps.service_key='omniqora.practice-delivery'
 JOIN public.tenant_services s ON s.tenant_id=t.id AND s.service_key=ps.service_key
 WHERE t.id=_tenant AND t.status='active' AND p.product_key=_product AND p.status='active'
 AND s.valid_from<=now() AND (s.status='active' OR (s.status='trial' AND s.valid_until IS NOT NULL))
 AND (s.valid_until IS NULL OR s.valid_until>now()))
$$;
REVOKE ALL ON FUNCTION practice_private.scope_enabled(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION practice_private.scope_enabled(uuid,text) TO authenticated,service_role;
CREATE FUNCTION practice_private.portal_user_active(_tenant uuid,_product text,_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT COALESCE(_user=auth.uid(),false) AND practice_private.scope_enabled(_tenant,_product)
 AND EXISTS(SELECT 1 FROM public.customer_portal_users u WHERE u.tenant_id=_tenant AND u.product_key=_product AND u.user_id=_user AND u.status='active')
$$;
REVOKE ALL ON FUNCTION practice_private.portal_user_active(uuid,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION practice_private.portal_user_active(uuid,text,uuid) TO authenticated,service_role;

-- Current-native Practice Operations depth.
-- Extends v3 practice_clients / practice_engagements / practice_deadlines.
-- Provider-backed signatures/submissions remain external connector actions.

INSERT INTO public.service_catalogue(
 service_key,name,description,family,owner_product_key,billable,provisioning_mode,status,implementation_status
) VALUES
 ('omniqora.practice-delivery','Practice Delivery',
  'Service templates, recurring work, phases, document requests, time/WIP, fees, proposals, signatures, client portal and authority submission tracking.',
  'accounting','omniqora',true,'automatic','active','built_main')
ON CONFLICT(service_key) DO UPDATE SET
 name=EXCLUDED.name,description=EXCLUDED.description,family=EXCLUDED.family,
 owner_product_key=EXCLUDED.owner_product_key,billable=EXCLUDED.billable,
 provisioning_mode=EXCLUDED.provisioning_mode,status='active',
 implementation_status='built_main',updated_at=now();

INSERT INTO public.service_dependencies(service_key,depends_on_service_key) VALUES
 ('omniqora.practice-delivery','omniqora.practice'),
 ('omniqora.practice-delivery','omniqora.crm'),
 ('omniqora.practice-delivery','omniqora.documents'),
 ('omniqora.practice-delivery','omniqora.identity'),
 ('omniqora.practice-delivery','omniqora.automation')
ON CONFLICT DO NOTHING;

INSERT INTO public.product_services(product_key,service_key,default_enabled,required)
SELECT p.product_key,'omniqora.practice-delivery',false,false
FROM public.product_catalogue p
WHERE p.product_key IN('omniqora','omniqora-accounts','taxcenda')
ON CONFLICT(product_key,service_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.practice_service_templates(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 template_key text NOT NULL,
 name text NOT NULL,
 service_family text NOT NULL DEFAULT 'general',
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 base_fee_minor bigint NOT NULL DEFAULT 0 CHECK(base_fee_minor>=0),
 unit_fee_minor bigint NOT NULL DEFAULT 0 CHECK(unit_fee_minor>=0),
 recurrence text NOT NULL DEFAULT 'none' CHECK(recurrence IN('none','monthly','quarterly','annual')),
 phases jsonb NOT NULL DEFAULT '[]'::jsonb,
 terms text,
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 status text NOT NULL DEFAULT 'active' CHECK(status IN('draft','active','retired')),
 created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,product_key,template_key)
);

ALTER TABLE public.practice_engagements
 ADD COLUMN IF NOT EXISTS template_id uuid REFERENCES public.practice_service_templates(id) ON DELETE SET NULL,
 ADD COLUMN IF NOT EXISTS period_key text,
 ADD COLUMN IF NOT EXISTS internal_due_at timestamptz,
 ADD COLUMN IF NOT EXISTS external_due_at timestamptz,
 ADD COLUMN IF NOT EXISTS work_version integer NOT NULL DEFAULT 1,
 ADD COLUMN IF NOT EXISTS quoted_fee_minor bigint,
 ADD COLUMN IF NOT EXISTS currency text;

CREATE UNIQUE INDEX IF NOT EXISTS practice_engagement_template_period_uq
 ON public.practice_engagements(tenant_id,product_key,client_id,template_id,period_key)
 WHERE template_id IS NOT NULL AND period_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.practice_job_phases(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 engagement_id uuid NOT NULL REFERENCES public.practice_engagements(id) ON DELETE CASCADE,
 position integer NOT NULL CHECK(position>=0),
 title text NOT NULL,
 budget_minutes integer NOT NULL DEFAULT 0 CHECK(budget_minutes>=0),
 status text NOT NULL DEFAULT 'open' CHECK(status IN('open','in_progress','completed','skipped')),
 completed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 completed_at timestamptz,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 UNIQUE(engagement_id,position)
);

CREATE TABLE IF NOT EXISTS public.practice_document_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 client_id uuid NOT NULL REFERENCES public.practice_clients(id) ON DELETE CASCADE,
 engagement_id uuid REFERENCES public.practice_engagements(id) ON DELETE CASCADE,
 request_key text NOT NULL,
 title text NOT NULL,
 description text,
 due_at timestamptz,
 status text NOT NULL DEFAULT 'outstanding'
   CHECK(status IN('outstanding','submitted','accepted','rejected','waived','expired')),
 response_note text,
 submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 submitted_at timestamptz,
 reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 reviewed_at timestamptz,
 reminder_count integer NOT NULL DEFAULT 0 CHECK(reminder_count BETWEEN 0 AND 20),
 last_reminder_at timestamptz,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(engagement_id,request_key)
);

CREATE TABLE IF NOT EXISTS public.practice_request_documents(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 request_id uuid NOT NULL REFERENCES public.practice_document_requests(id) ON DELETE CASCADE,
 document_id uuid NOT NULL REFERENCES public.document_records(id) ON DELETE CASCADE,
 submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 status text NOT NULL DEFAULT 'submitted' CHECK(status IN('submitted','accepted','rejected','superseded')),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(request_id,document_id)
);

CREATE TABLE IF NOT EXISTS public.practice_time_entries(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 engagement_id uuid NOT NULL REFERENCES public.practice_engagements(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 work_date date NOT NULL DEFAULT current_date,
 minutes integer NOT NULL CHECK(minutes BETWEEN 1 AND 1440),
 cost_rate_minor bigint NOT NULL DEFAULT 0 CHECK(cost_rate_minor>=0),
 charge_rate_minor bigint NOT NULL DEFAULT 0 CHECK(charge_rate_minor>=0),
 description text NOT NULL,
 billable boolean NOT NULL DEFAULT true,
 status text NOT NULL DEFAULT 'posted' CHECK(status IN('draft','posted','written_off')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.practice_fee_items(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 engagement_id uuid NOT NULL REFERENCES public.practice_engagements(id) ON DELETE CASCADE,
 fee_type text NOT NULL CHECK(fee_type IN('fixed','time','unit','catchup','disbursement','discount','adjustment')),
 description text NOT NULL,
 quantity numeric NOT NULL DEFAULT 1 CHECK(quantity>=0),
 unit_minor bigint NOT NULL DEFAULT 0,
 amount_minor bigint NOT NULL,
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','approved','invoiced','written_off','reversed')),
 source_ref text,
 approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 approved_at timestamptz,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.practice_proposals(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 client_id uuid NOT NULL REFERENCES public.practice_clients(id) ON DELETE CASCADE,
 engagement_id uuid REFERENCES public.practice_engagements(id) ON DELETE SET NULL,
 template_id uuid REFERENCES public.practice_service_templates(id) ON DELETE SET NULL,
 proposal_ref text NOT NULL,
 service_snapshot jsonb NOT NULL,
 fee_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
 total_minor bigint NOT NULL CHECK(total_minor>=0),
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 terms text NOT NULL,
 status text NOT NULL DEFAULT 'draft'
   CHECK(status IN('draft','review','approved','issued','accepted','declined','expired','withdrawn')),
 valid_until timestamptz,
 approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 approved_at timestamptz,
 issued_at timestamptz,
 accepted_at timestamptz,
 accepted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,product_key,proposal_ref)
);

CREATE TABLE IF NOT EXISTS public.practice_signature_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 client_id uuid NOT NULL REFERENCES public.practice_clients(id) ON DELETE CASCADE,
 proposal_id uuid REFERENCES public.practice_proposals(id) ON DELETE SET NULL,
 document_id uuid REFERENCES public.document_records(id) ON DELETE SET NULL,
 signer_ref text NOT NULL,
 signer_name text,
 signer_email text,
 provider_key text REFERENCES public.provider_catalogue(provider_key) ON DELETE SET NULL,
 provider_request_ref text,
 status text NOT NULL DEFAULT 'draft'
   CHECK(status IN('draft','review','approved','submitted','viewed','signed','declined','expired','void','failed')),
 signed_at timestamptz,
 evidence_document_id uuid REFERENCES public.document_records(id) ON DELETE SET NULL,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 approved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.practice_submissions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 client_id uuid NOT NULL REFERENCES public.practice_clients(id) ON DELETE CASCADE,
 engagement_id uuid REFERENCES public.practice_engagements(id) ON DELETE SET NULL,
 deadline_id uuid REFERENCES public.practice_deadlines(id) ON DELETE SET NULL,
 submission_type text NOT NULL,
 authority text NOT NULL,
 provider_key text REFERENCES public.provider_catalogue(provider_key) ON DELETE SET NULL,
 payload_ref text,
 provider_submission_ref text,
 status text NOT NULL DEFAULT 'draft'
   CHECK(status IN('draft','review','approved','submitted','accepted','rejected','failed','cancelled')),
 response jsonb NOT NULL DEFAULT '{}'::jsonb,
 evidence_document_id uuid REFERENCES public.document_records(id) ON DELETE SET NULL,
 approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 approved_at timestamptz,
 submitted_at timestamptz,
 completed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.practice_recurring_work(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 client_id uuid NOT NULL REFERENCES public.practice_clients(id) ON DELETE CASCADE,
 template_id uuid NOT NULL REFERENCES public.practice_service_templates(id) ON DELETE CASCADE,
 recurrence text NOT NULL CHECK(recurrence IN('monthly','quarterly','annual')),
 next_period_start date NOT NULL,
 internal_due_offset_days integer NOT NULL DEFAULT 0 CHECK(internal_due_offset_days BETWEEN 0 AND 366),
 external_due_offset_days integer NOT NULL DEFAULT 0 CHECK(external_due_offset_days BETWEEN 0 AND 366),
 status text NOT NULL DEFAULT 'active' CHECK(status IN('active','paused','ended')),
 last_generated_period_key text,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,product_key,client_id,template_id)
);

CREATE TABLE IF NOT EXISTS public.practice_client_portal_access(
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 client_id uuid NOT NULL REFERENCES public.practice_clients(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 portal_role text NOT NULL DEFAULT 'client_viewer'
   CHECK(portal_role IN('client_owner','client_contributor','client_viewer')),
 status text NOT NULL DEFAULT 'active' CHECK(status IN('active','suspended','revoked')),
 permissions text[] NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(client_id,user_id)
);

CREATE TABLE IF NOT EXISTS public.practice_work_audit(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 actor_kind text NOT NULL DEFAULT 'user' CHECK(actor_kind IN('user','client','provider','worker','system')),
 operation text NOT NULL,
 entity_type text NOT NULL,
 entity_id text NOT NULL,
 detail jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);

DO $$ DECLARE t text;BEGIN
 FOREACH t IN ARRAY ARRAY[
  'practice_service_templates','practice_job_phases','practice_document_requests','practice_request_documents',
  'practice_time_entries','practice_fee_items','practice_proposals','practice_signature_requests',
  'practice_submissions','practice_recurring_work','practice_client_portal_access','practice_work_audit'
 ] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON public.%I TO authenticated',t);
  EXECUTE format(
   'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING(public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid()))',
   'practice delivery tenant read '||t,t);
  EXECUTE format(
   'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING(public.is_platform_admin(auth.uid()) OR public.can_write(tenant_id,auth.uid())) WITH CHECK(public.is_platform_admin(auth.uid()) OR public.can_write(tenant_id,auth.uid()))',
   'practice delivery tenant write '||t,t);
 END LOOP;
END $$;

-- Client portal gets narrow read/write rules in addition to staff policies.
CREATE POLICY "practice request portal read" ON public.practice_document_requests
 FOR SELECT TO authenticated USING(EXISTS(
  SELECT 1 FROM public.practice_client_portal_access a
  WHERE a.tenant_id=practice_document_requests.tenant_id
    AND a.product_key=practice_document_requests.product_key
    AND a.client_id=practice_document_requests.client_id
    AND a.user_id=auth.uid() AND a.status='active' AND practice_private.portal_user_active(a.tenant_id,a.product_key,a.user_id)
 ));
CREATE POLICY "practice request document portal read" ON public.practice_request_documents
 FOR SELECT TO authenticated USING(EXISTS(
  SELECT 1
  FROM public.practice_document_requests r
  JOIN public.practice_client_portal_access a
    ON a.tenant_id=r.tenant_id AND a.product_key=r.product_key AND a.client_id=r.client_id
  WHERE r.id=practice_request_documents.request_id
    AND a.user_id=auth.uid() AND a.status='active' AND practice_private.portal_user_active(a.tenant_id,a.product_key,a.user_id)
 ));
CREATE POLICY "practice proposal portal read" ON public.practice_proposals
 FOR SELECT TO authenticated USING(EXISTS(
  SELECT 1 FROM public.practice_client_portal_access a
  WHERE a.tenant_id=practice_proposals.tenant_id
    AND a.product_key=practice_proposals.product_key
    AND a.client_id=practice_proposals.client_id
    AND a.user_id=auth.uid() AND a.status='active' AND practice_private.portal_user_active(a.tenant_id,a.product_key,a.user_id)
 ));

CREATE POLICY "practice portal access self read" ON public.practice_client_portal_access
 FOR SELECT TO authenticated USING(user_id=auth.uid() AND status='active' AND practice_private.portal_user_active(tenant_id,product_key,user_id));
CREATE POLICY "practice client portal read" ON public.practice_clients
 FOR SELECT TO authenticated USING(EXISTS(
  SELECT 1 FROM public.practice_client_portal_access a
  WHERE a.tenant_id=practice_clients.tenant_id
    AND a.product_key=practice_clients.product_key
    AND a.client_id=practice_clients.id
    AND a.user_id=auth.uid() AND a.status='active' AND practice_private.portal_user_active(a.tenant_id,a.product_key,a.user_id)
 ));
CREATE POLICY "practice engagement portal read" ON public.practice_engagements
 FOR SELECT TO authenticated USING(EXISTS(
  SELECT 1 FROM public.practice_client_portal_access a
  WHERE a.tenant_id=practice_engagements.tenant_id
    AND a.product_key=practice_engagements.product_key
    AND a.client_id=practice_engagements.client_id
    AND a.user_id=auth.uid() AND a.status='active' AND practice_private.portal_user_active(a.tenant_id,a.product_key,a.user_id)
 ));
CREATE POLICY "practice signature portal read" ON public.practice_signature_requests
 FOR SELECT TO authenticated USING(EXISTS(
  SELECT 1 FROM public.practice_client_portal_access a
  WHERE a.tenant_id=practice_signature_requests.tenant_id
    AND a.product_key=practice_signature_requests.product_key
    AND a.client_id=practice_signature_requests.client_id
    AND a.user_id=auth.uid() AND a.status='active' AND practice_private.portal_user_active(a.tenant_id,a.product_key,a.user_id)
 ));

-- Provider terminal states cannot be fabricated through direct tenant writes.
DROP POLICY IF EXISTS "practice signature provider-state update" ON public.practice_signature_requests;
CREATE POLICY "practice signature provider-state update" ON public.practice_signature_requests AS RESTRICTIVE FOR UPDATE TO authenticated
 USING(status NOT IN('submitted','viewed','signed','declined','expired','failed'))
 WITH CHECK(status NOT IN('submitted','viewed','signed','declined','expired','failed'));
DROP POLICY IF EXISTS "practice submission provider-state update" ON public.practice_submissions;
CREATE POLICY "practice submission provider-state update" ON public.practice_submissions AS RESTRICTIVE FOR UPDATE TO authenticated
 USING(status NOT IN('submitted','accepted','rejected','failed'))
 WITH CHECK(status NOT IN('submitted','accepted','rejected','failed'));

CREATE INDEX IF NOT EXISTS practice_phase_engagement_idx ON public.practice_job_phases(engagement_id,position);
CREATE INDEX IF NOT EXISTS practice_requests_due_idx ON public.practice_document_requests(tenant_id,status,due_at);
CREATE INDEX IF NOT EXISTS practice_time_engagement_idx ON public.practice_time_entries(engagement_id,work_date);
CREATE INDEX IF NOT EXISTS practice_fee_engagement_idx ON public.practice_fee_items(engagement_id,status);
CREATE INDEX IF NOT EXISTS practice_submission_status_idx ON public.practice_submissions(tenant_id,product_key,status,updated_at);
CREATE INDEX IF NOT EXISTS practice_recurring_due_idx ON public.practice_recurring_work(status,next_period_start);

CREATE OR REPLACE FUNCTION public.practice_create_managed_engagement(
 _tenant uuid,_product text,_client uuid,_template uuid,_period_key text,
 _period_start date,_period_end date,_owner uuid DEFAULT NULL,
 _internal_due timestamptz DEFAULT NULL,_external_due timestamptz DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE tpl public.practice_service_templates%rowtype;cid public.practice_clients%rowtype;eid uuid;phase jsonb;pos integer:=0;
BEGIN
 IF NOT practice_private.scope_enabled(_tenant,_product) THEN RAISE EXCEPTION 'Active practice assignment required'; END IF;
 IF auth.uid() IS NULL AND current_setting('role',true) IS DISTINCT FROM 'service_role' AND session_user <> 'service_role' THEN RAISE EXCEPTION 'Practice identity required'; END IF;
 IF auth.uid() IS NOT NULL
    AND NOT public.is_platform_admin(auth.uid())
    AND NOT public.can_write(_tenant,auth.uid()) THEN
  RAISE EXCEPTION 'Practice write access denied';
 END IF;
 SELECT * INTO tpl FROM public.practice_service_templates
 WHERE id=_template AND tenant_id=_tenant AND product_key=_product AND status='active';
 SELECT * INTO cid FROM public.practice_clients
 WHERE id=_client AND tenant_id=_tenant AND product_key=_product AND status IN('onboarding','active','on_hold');
 IF tpl.id IS NULL OR cid.id IS NULL THEN RAISE EXCEPTION 'Practice client/template scope mismatch'; END IF;
 IF COALESCE(length(trim(_period_key)),0)=0 THEN RAISE EXCEPTION 'Period key required'; END IF;
 IF _period_start IS NOT NULL AND _period_end IS NOT NULL AND _period_end<_period_start THEN RAISE EXCEPTION 'Invalid practice period'; END IF;

 INSERT INTO public.practice_engagements(
  tenant_id,product_key,client_id,engagement_type,period_start,period_end,status,owner_user_id,scope,metadata,
  template_id,period_key,internal_due_at,external_due_at,work_version,quoted_fee_minor,currency
 ) VALUES(
  _tenant,_product,_client,tpl.template_key,_period_start,_period_end,'active',COALESCE(_owner,auth.uid()),'{}','{}',
  tpl.id,_period_key,_internal_due,_external_due,1,tpl.base_fee_minor,tpl.currency
 )
 ON CONFLICT(tenant_id,product_key,client_id,template_id,period_key)
 WHERE template_id IS NOT NULL AND period_key IS NOT NULL
 DO NOTHING
 RETURNING id INTO eid;
 IF eid IS NULL THEN
  SELECT id INTO eid FROM public.practice_engagements
  WHERE tenant_id=_tenant AND product_key=_product AND client_id=_client
    AND template_id=_template AND period_key=_period_key
    AND period_start IS NOT DISTINCT FROM _period_start AND period_end IS NOT DISTINCT FROM _period_end;
  IF eid IS NULL THEN RAISE EXCEPTION 'Practice period retry conflict'; END IF;
  RETURN eid;
 END IF;

 FOR phase IN SELECT value FROM jsonb_array_elements(tpl.phases) LOOP
  INSERT INTO public.practice_job_phases(
   tenant_id,product_key,engagement_id,position,title,budget_minutes,metadata
  ) VALUES(
   _tenant,_product,eid,pos,
   COALESCE(NULLIF(phase->>'title',''),'Phase '||(pos+1)::text),
   GREATEST(COALESCE((phase->>'budgetMinutes')::integer,0),0),
   COALESCE(phase->'metadata','{}'::jsonb)
  );
  pos:=pos+1;
 END LOOP;

 INSERT INTO public.practice_work_audit(tenant_id,product_key,actor_user_id,operation,entity_type,entity_id)
 VALUES(_tenant,_product,auth.uid(),'engagement.create','engagement',eid::text);
 RETURN eid;
END $$;
REVOKE ALL ON FUNCTION public.practice_create_managed_engagement(uuid,text,uuid,uuid,text,date,date,uuid,timestamptz,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.practice_create_managed_engagement(uuid,text,uuid,uuid,text,date,date,uuid,timestamptz,timestamptz) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.practice_complete_phase(
 _phase uuid,_expected_version integer
) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE p public.practice_job_phases%rowtype;e public.practice_engagements%rowtype;new_version integer;
BEGIN
 SELECT * INTO p FROM public.practice_job_phases WHERE id=_phase FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Practice phase not found'; END IF;
 IF NOT practice_private.scope_enabled(p.tenant_id,p.product_key) THEN RAISE EXCEPTION 'Active practice assignment required'; END IF;
 SELECT * INTO e FROM public.practice_engagements WHERE id=p.engagement_id FOR UPDATE;
 IF NOT public.is_platform_admin(auth.uid()) AND NOT public.can_write(p.tenant_id,auth.uid()) THEN
  RAISE EXCEPTION 'Practice write access denied';
 END IF;
 IF p.status IN('completed','skipped') THEN RETURN e.work_version; END IF;
 IF e.work_version<>_expected_version THEN RAISE EXCEPTION 'Engagement changed; refresh before retrying'; END IF;
 IF EXISTS(
  SELECT 1 FROM public.practice_job_phases x
  WHERE x.engagement_id=e.id AND x.position<p.position AND x.status NOT IN('completed','skipped')
 ) THEN RAISE EXCEPTION 'Complete earlier phases first'; END IF;
 IF EXISTS(
  SELECT 1 FROM public.practice_document_requests r
  WHERE r.engagement_id=e.id AND r.status IN('outstanding','submitted','rejected')
 ) THEN RAISE EXCEPTION 'Outstanding client document requests must be resolved first'; END IF;
 UPDATE public.practice_job_phases
 SET status='completed',completed_by=auth.uid(),completed_at=now()
 WHERE id=p.id;
 UPDATE public.practice_engagements
 SET work_version=work_version+1,updated_at=now()
 WHERE id=e.id RETURNING work_version INTO new_version;
 INSERT INTO public.practice_work_audit(tenant_id,product_key,actor_user_id,operation,entity_type,entity_id)
 VALUES(p.tenant_id,p.product_key,auth.uid(),'phase.complete','phase',p.id::text);
 RETURN new_version;
END $$;
REVOKE ALL ON FUNCTION public.practice_complete_phase(uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.practice_complete_phase(uuid,integer) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.practice_wip_summary(_engagement uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE e public.practice_engagements%rowtype;minutes integer;cost bigint;charge bigint;fees bigint;approved_fees bigint;
BEGIN
 SELECT * INTO e FROM public.practice_engagements WHERE id=_engagement;
 IF NOT FOUND THEN RAISE EXCEPTION 'Practice engagement not found'; END IF;
 IF NOT practice_private.scope_enabled(e.tenant_id,e.product_key) THEN RAISE EXCEPTION 'Active practice assignment required'; END IF;
 IF NOT public.is_platform_admin(auth.uid()) AND NOT public.is_tenant_member(e.tenant_id,auth.uid()) THEN
  RAISE EXCEPTION 'Practice access denied';
 END IF;
 SELECT COALESCE(sum(t.minutes),0)::integer,
        COALESCE(sum(round(t.minutes*t.cost_rate_minor/60.0)),0)::bigint,
        COALESCE(sum(round(t.minutes*t.charge_rate_minor/60.0)),0)::bigint
 INTO minutes,cost,charge
 FROM public.practice_time_entries t
 WHERE t.engagement_id=e.id AND t.status='posted';
 SELECT COALESCE(sum(f.amount_minor),0)::bigint,
        COALESCE(sum(f.amount_minor) FILTER(WHERE f.status IN('approved','invoiced')),0)::bigint
 INTO fees,approved_fees
 FROM public.practice_fee_items f
 WHERE f.engagement_id=e.id AND f.status<>'reversed';
 RETURN jsonb_build_object(
  'engagementId',e.id,'minutes',minutes,'timeCostMinor',cost,'timeChargeMinor',charge,
  'feeItemsMinor',fees,'approvedFeeItemsMinor',approved_fees,
  'quotedFeeMinor',e.quoted_fee_minor,'currency',e.currency,
  'note','WIP/cost/charge view only; not recognised revenue or statutory accounts.'
 );
END $$;
REVOKE ALL ON FUNCTION public.practice_wip_summary(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.practice_wip_summary(uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.practice_issue_proposal(_proposal uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE p public.practice_proposals%rowtype;
BEGIN
 SELECT * INTO p FROM public.practice_proposals WHERE id=_proposal FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Practice proposal not found'; END IF;
 IF NOT practice_private.scope_enabled(p.tenant_id,p.product_key) THEN RAISE EXCEPTION 'Active practice assignment required'; END IF;
 IF NOT public.is_platform_admin(auth.uid())
    AND NOT public.has_tenant_role(p.tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]) THEN
  RAISE EXCEPTION 'Practice proposal approval denied';
 END IF;
 IF p.status NOT IN('draft','review','approved') THEN RAISE EXCEPTION 'Proposal is not issuable'; END IF;
 IF p.valid_until IS NOT NULL AND p.valid_until<=now() THEN RAISE EXCEPTION 'Proposal has expired'; END IF;
 UPDATE public.practice_proposals
 SET status='issued',approved_by=COALESCE(approved_by,auth.uid()),approved_at=COALESCE(approved_at,now()),
     issued_at=now(),updated_at=now()
 WHERE id=p.id;
 INSERT INTO public.practice_work_audit(tenant_id,product_key,actor_user_id,operation,entity_type,entity_id)
 VALUES(p.tenant_id,p.product_key,auth.uid(),'proposal.issue','proposal',p.id::text);
END $$;
REVOKE ALL ON FUNCTION public.practice_issue_proposal(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.practice_issue_proposal(uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.practice_portal_respond_request(
 _request uuid,_response text,_document uuid DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE r public.practice_document_requests%rowtype;
BEGIN
 SELECT * INTO r FROM public.practice_document_requests WHERE id=_request FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Practice document request not found'; END IF;
 IF NOT practice_private.scope_enabled(r.tenant_id,r.product_key) THEN RAISE EXCEPTION 'Active practice assignment required'; END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.practice_client_portal_access a
  WHERE a.tenant_id=r.tenant_id AND a.product_key=r.product_key AND a.client_id=r.client_id
    AND a.user_id=auth.uid() AND a.status='active' AND practice_private.portal_user_active(a.tenant_id,a.product_key,a.user_id) AND a.portal_role IN('client_owner','client_contributor')
 ) THEN RAISE EXCEPTION 'Client portal write access required'; END IF;
 IF r.status NOT IN('outstanding','rejected') THEN RAISE EXCEPTION 'Outstanding/rejected request required'; END IF;
 IF COALESCE(length(trim(_response)),0)>10000 THEN RAISE EXCEPTION 'Response note too long'; END IF;
 IF _document IS NOT NULL THEN
  IF NOT EXISTS(
   SELECT 1 FROM public.document_records d
   WHERE d.id=_document AND d.tenant_id=r.tenant_id AND d.product_key=r.product_key AND d.status<>'deleted' AND d.subject_type='practice_document_request' AND d.subject_id=r.id::text AND d.created_by=auth.uid()
  ) THEN RAISE EXCEPTION 'Document scope mismatch'; END IF;
  INSERT INTO public.practice_request_documents(tenant_id,request_id,document_id,submitted_by,status)
  VALUES(r.tenant_id,r.id,_document,auth.uid(),'submitted')
  ON CONFLICT(request_id,document_id) DO NOTHING;
 END IF;
 UPDATE public.practice_document_requests
 SET status='submitted',response_note=NULLIF(trim(_response),''),submitted_by=auth.uid(),submitted_at=now(),updated_at=now()
 WHERE id=r.id;
 INSERT INTO public.practice_work_audit(tenant_id,product_key,actor_user_id,actor_kind,operation,entity_type,entity_id)
 VALUES(r.tenant_id,r.product_key,auth.uid(),'client','request.submit','document_request',r.id::text);
END $$;
REVOKE ALL ON FUNCTION public.practice_portal_respond_request(uuid,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.practice_portal_respond_request(uuid,text,uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.practice_portal_accept_proposal(_proposal uuid,_accept boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE p public.practice_proposals%rowtype;
BEGIN
 SELECT * INTO p FROM public.practice_proposals WHERE id=_proposal FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Practice proposal not found'; END IF;
 IF NOT practice_private.scope_enabled(p.tenant_id,p.product_key) THEN RAISE EXCEPTION 'Active practice assignment required'; END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.practice_client_portal_access a
  WHERE a.tenant_id=p.tenant_id AND a.product_key=p.product_key AND a.client_id=p.client_id
    AND a.user_id=auth.uid() AND a.status='active' AND practice_private.portal_user_active(a.tenant_id,a.product_key,a.user_id) AND a.portal_role='client_owner'
 ) THEN RAISE EXCEPTION 'Client owner access required'; END IF;
 IF p.status<>'issued' OR (p.valid_until IS NOT NULL AND p.valid_until<=now()) THEN
  RAISE EXCEPTION 'Current issued proposal required';
 END IF;
 UPDATE public.practice_proposals
 SET status=CASE WHEN _accept THEN 'accepted' ELSE 'declined' END,
     accepted_at=CASE WHEN _accept THEN now() ELSE NULL END,
     accepted_by=CASE WHEN _accept THEN auth.uid() ELSE NULL END,updated_at=now()
 WHERE id=p.id;
 INSERT INTO public.practice_work_audit(tenant_id,product_key,actor_user_id,actor_kind,operation,entity_type,entity_id)
 VALUES(p.tenant_id,p.product_key,auth.uid(),'client',CASE WHEN _accept THEN 'proposal.accept' ELSE 'proposal.decline' END,'proposal',p.id::text);
END $$;
REVOKE ALL ON FUNCTION public.practice_portal_accept_proposal(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.practice_portal_accept_proposal(uuid,boolean) TO authenticated,service_role;

-- Omitted unscoped legacy worker practice_generate_recurring_work.

CREATE OR REPLACE FUNCTION public.practice_record_provider_signature(
 _request uuid,_status text,_provider_ref text DEFAULT NULL,_signed_at timestamptz DEFAULT NULL,_evidence_document uuid DEFAULT NULL,_metadata jsonb DEFAULT '{}'::jsonb
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE r public.practice_signature_requests%rowtype;
BEGIN
 SELECT * INTO r FROM public.practice_signature_requests WHERE id=_request FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Signature request not found'; END IF;
 IF NOT practice_private.scope_enabled(r.tenant_id,r.product_key) THEN RAISE EXCEPTION 'Active practice assignment required'; END IF;
 IF _status NOT IN('submitted','viewed','signed','declined','expired','void','failed') THEN RAISE EXCEPTION 'Invalid signature provider status'; END IF;
 UPDATE public.practice_signature_requests
 SET status=_status,provider_request_ref=COALESCE(_provider_ref,provider_request_ref),
     signed_at=CASE WHEN _status='signed' THEN COALESCE(_signed_at,now()) ELSE signed_at END,
     evidence_document_id=COALESCE(_evidence_document,evidence_document_id),
     metadata=metadata||COALESCE(_metadata,'{}'::jsonb),updated_at=now()
 WHERE id=r.id;
 IF _status='signed' AND r.proposal_id IS NOT NULL THEN
  UPDATE public.practice_proposals
  SET status='accepted',accepted_at=COALESCE(accepted_at,COALESCE(_signed_at,now())),updated_at=now()
  WHERE id=r.proposal_id AND status IN('issued','accepted');
 END IF;
 INSERT INTO public.practice_work_audit(tenant_id,product_key,actor_kind,operation,entity_type,entity_id,detail)
 VALUES(r.tenant_id,r.product_key,'provider','signature.'||_status,'signature_request',r.id::text,COALESCE(_metadata,'{}'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.practice_record_provider_signature(uuid,text,text,timestamptz,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.practice_record_provider_signature(uuid,text,text,timestamptz,uuid,jsonb) TO service_role;


CREATE OR REPLACE FUNCTION public.practice_approve_submission(_submission uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE s public.practice_submissions%rowtype;
BEGIN
 SELECT * INTO s FROM public.practice_submissions WHERE id=_submission FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Practice submission not found'; END IF;
 IF NOT practice_private.scope_enabled(s.tenant_id,s.product_key) THEN RAISE EXCEPTION 'Active practice assignment required'; END IF;
 IF NOT public.is_platform_admin(auth.uid())
    AND NOT public.has_tenant_role(s.tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]) THEN
  RAISE EXCEPTION 'Practice submission approval denied';
 END IF;
 IF s.status<>'review' THEN RAISE EXCEPTION 'Submission must be in review'; END IF;
 UPDATE public.practice_submissions
 SET status='approved',approved_by=auth.uid(),approved_at=now(),updated_at=now()
 WHERE id=s.id;
 INSERT INTO public.practice_work_audit(tenant_id,product_key,actor_user_id,operation,entity_type,entity_id)
 VALUES(s.tenant_id,s.product_key,auth.uid(),'submission.approve','submission',s.id::text);
END $$;
REVOKE ALL ON FUNCTION public.practice_approve_submission(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.practice_approve_submission(uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.practice_record_provider_submission(
 _submission uuid,_status text,_provider_ref text DEFAULT NULL,_response jsonb DEFAULT '{}'::jsonb,_evidence_document uuid DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE s public.practice_submissions%rowtype;
BEGIN
 SELECT * INTO s FROM public.practice_submissions WHERE id=_submission FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Practice submission not found'; END IF;
 IF NOT practice_private.scope_enabled(s.tenant_id,s.product_key) THEN RAISE EXCEPTION 'Active practice assignment required'; END IF;
 IF _status NOT IN('submitted','accepted','rejected','failed') THEN RAISE EXCEPTION 'Invalid provider submission status'; END IF;
 IF s.status=_status AND s.provider_submission_ref IS NOT DISTINCT FROM _provider_ref THEN RETURN; END IF;
 IF NOT ((s.status='approved' AND _status='submitted') OR (s.status='submitted' AND _status IN ('accepted','rejected','failed'))) THEN
  RAISE EXCEPTION 'Invalid provider transition';
 END IF;
 IF NULLIF(btrim(_provider_ref),'') IS NULL OR (s.status='submitted' AND s.provider_submission_ref IS DISTINCT FROM _provider_ref) THEN
  RAISE EXCEPTION 'Provider reference mismatch';
 END IF;
 IF s.deadline_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.practice_deadlines d
   WHERE d.id=s.deadline_id AND d.tenant_id=s.tenant_id AND d.product_key=s.product_key AND d.client_id=s.client_id AND d.engagement_id IS NOT DISTINCT FROM s.engagement_id) THEN
  RAISE EXCEPTION 'Deadline scope mismatch';
 END IF;
 UPDATE public.practice_submissions
 SET status=_status,provider_submission_ref=COALESCE(_provider_ref,provider_submission_ref),
     response=COALESCE(_response,'{}'::jsonb),evidence_document_id=COALESCE(_evidence_document,evidence_document_id),
     submitted_at=CASE WHEN _status='submitted' THEN COALESCE(submitted_at,now()) ELSE submitted_at END,
     completed_at=CASE WHEN _status IN('accepted','rejected','failed') THEN now() ELSE completed_at END,
     updated_at=now()
 WHERE id=s.id;
 IF s.deadline_id IS NOT NULL AND _status='accepted' THEN
  UPDATE public.practice_deadlines SET status='filed',updated_at=now() WHERE id=s.deadline_id;
 END IF;
 INSERT INTO public.practice_work_audit(tenant_id,product_key,actor_kind,operation,entity_type,entity_id,detail)
 VALUES(s.tenant_id,s.product_key,'provider','submission.'||_status,'submission',s.id::text,COALESCE(_response,'{}'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.practice_record_provider_submission(uuid,text,text,jsonb,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.practice_record_provider_submission(uuid,text,text,jsonb,uuid) TO service_role;


-- Omitted unscoped legacy worker practice_enqueue_due_reminders.


-- Direct-table mutation hardening. Security-definer workflow RPCs remain the
-- controlled path for gated/terminal transitions.
CREATE POLICY "practice template admin insert" ON public.practice_service_templates AS RESTRICTIVE
 FOR INSERT TO authenticated WITH CHECK(public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]));
CREATE POLICY "practice template admin update" ON public.practice_service_templates AS RESTRICTIVE
 FOR UPDATE TO authenticated
 USING(public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]))
 WITH CHECK(public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]));
CREATE POLICY "practice template admin delete" ON public.practice_service_templates AS RESTRICTIVE
 FOR DELETE TO authenticated
 USING(public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]));

CREATE POLICY "practice recurring admin insert" ON public.practice_recurring_work AS RESTRICTIVE
 FOR INSERT TO authenticated WITH CHECK(public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]));
CREATE POLICY "practice recurring admin update" ON public.practice_recurring_work AS RESTRICTIVE
 FOR UPDATE TO authenticated
 USING(public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]))
 WITH CHECK(public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]));
CREATE POLICY "practice recurring admin delete" ON public.practice_recurring_work AS RESTRICTIVE
 FOR DELETE TO authenticated
 USING(public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]));

CREATE POLICY "practice portal grant admin insert" ON public.practice_client_portal_access AS RESTRICTIVE
 FOR INSERT TO authenticated WITH CHECK(public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]));
CREATE POLICY "practice portal grant admin update" ON public.practice_client_portal_access AS RESTRICTIVE
 FOR UPDATE TO authenticated
 USING(public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]))
 WITH CHECK(public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]));
CREATE POLICY "practice portal grant admin delete" ON public.practice_client_portal_access AS RESTRICTIVE
 FOR DELETE TO authenticated
 USING(public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]));

CREATE POLICY "practice time actor insert" ON public.practice_time_entries AS RESTRICTIVE
 FOR INSERT TO authenticated
 WITH CHECK(user_id=auth.uid() OR public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]));
CREATE POLICY "practice time actor update" ON public.practice_time_entries AS RESTRICTIVE
 FOR UPDATE TO authenticated
 USING(user_id=auth.uid() OR public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]))
 WITH CHECK(user_id=auth.uid() OR public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]));
CREATE POLICY "practice time actor delete" ON public.practice_time_entries AS RESTRICTIVE
 FOR DELETE TO authenticated
 USING(user_id=auth.uid() OR public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]));

CREATE POLICY "practice phase controlled update" ON public.practice_job_phases AS RESTRICTIVE
 FOR UPDATE TO authenticated
 USING(status<>'completed')
 WITH CHECK(status<>'completed');

CREATE POLICY "practice proposal draft update only" ON public.practice_proposals AS RESTRICTIVE
 FOR UPDATE TO authenticated
 USING(status IN('draft','review'))
 WITH CHECK(status IN('draft','review'));
CREATE POLICY "practice proposal draft delete only" ON public.practice_proposals AS RESTRICTIVE
 FOR DELETE TO authenticated USING(status IN('draft','review'));
CREATE POLICY "practice proposal safe insert" ON public.practice_proposals AS RESTRICTIVE
 FOR INSERT TO authenticated WITH CHECK(status IN('draft','review'));

CREATE POLICY "practice signature safe insert" ON public.practice_signature_requests AS RESTRICTIVE
 FOR INSERT TO authenticated
 WITH CHECK(
  status IN('draft','review','approved')
  AND (public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]))
 );

DROP POLICY IF EXISTS "practice submission provider-state update" ON public.practice_submissions;
CREATE POLICY "practice submission controlled update" ON public.practice_submissions AS RESTRICTIVE FOR UPDATE TO authenticated
 USING(status IN('draft','review'))
 WITH CHECK(status IN('draft','review'));
CREATE POLICY "practice submission safe insert" ON public.practice_submissions AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK(status IN('draft','review'));

CREATE POLICY "practice fee approval control insert" ON public.practice_fee_items AS RESTRICTIVE
 FOR INSERT TO authenticated
 WITH CHECK(
   status='draft'
   OR public.is_platform_admin(auth.uid())
   OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[])
 );
CREATE POLICY "practice fee approval control update" ON public.practice_fee_items AS RESTRICTIVE
 FOR UPDATE TO authenticated
 USING(true)
 WITH CHECK(
   status NOT IN('approved','invoiced')
   OR public.is_platform_admin(auth.uid())
   OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[])
 );

-- Enforce parent scope at the database boundary, not just in the UI.
ALTER TABLE public.practice_clients ADD UNIQUE(id,tenant_id,product_key);
ALTER TABLE public.practice_service_templates ADD UNIQUE(id,tenant_id,product_key);
ALTER TABLE public.practice_engagements ADD UNIQUE(id,tenant_id,product_key), ADD UNIQUE(id,tenant_id,product_key,client_id);
ALTER TABLE public.practice_document_requests ADD UNIQUE(id,tenant_id);
ALTER TABLE public.practice_proposals ADD UNIQUE(id,tenant_id,product_key,client_id);
ALTER TABLE public.practice_deadlines ADD UNIQUE(id,tenant_id,product_key,client_id);
ALTER TABLE public.practice_engagements ADD FOREIGN KEY(client_id,tenant_id,product_key) REFERENCES public.practice_clients(id,tenant_id,product_key),
 ADD FOREIGN KEY(template_id,tenant_id,product_key) REFERENCES public.practice_service_templates(id,tenant_id,product_key);
ALTER TABLE public.practice_recurring_work ADD FOREIGN KEY(client_id,tenant_id,product_key) REFERENCES public.practice_clients(id,tenant_id,product_key),
 ADD FOREIGN KEY(template_id,tenant_id,product_key) REFERENCES public.practice_service_templates(id,tenant_id,product_key);
ALTER TABLE public.practice_deadlines ADD FOREIGN KEY(client_id,tenant_id,product_key) REFERENCES public.practice_clients(id,tenant_id,product_key),
 ADD FOREIGN KEY(engagement_id,tenant_id,product_key,client_id) REFERENCES public.practice_engagements(id,tenant_id,product_key,client_id);
ALTER TABLE public.practice_document_requests ADD FOREIGN KEY(client_id,tenant_id,product_key) REFERENCES public.practice_clients(id,tenant_id,product_key),
 ADD FOREIGN KEY(engagement_id,tenant_id,product_key,client_id) REFERENCES public.practice_engagements(id,tenant_id,product_key,client_id);
ALTER TABLE public.practice_request_documents ADD FOREIGN KEY(request_id,tenant_id) REFERENCES public.practice_document_requests(id,tenant_id);
ALTER TABLE public.practice_job_phases ADD FOREIGN KEY(engagement_id,tenant_id,product_key) REFERENCES public.practice_engagements(id,tenant_id,product_key);
ALTER TABLE public.practice_time_entries ADD FOREIGN KEY(engagement_id,tenant_id,product_key) REFERENCES public.practice_engagements(id,tenant_id,product_key);
ALTER TABLE public.practice_fee_items ADD FOREIGN KEY(engagement_id,tenant_id,product_key) REFERENCES public.practice_engagements(id,tenant_id,product_key);
ALTER TABLE public.practice_proposals ADD FOREIGN KEY(client_id,tenant_id,product_key) REFERENCES public.practice_clients(id,tenant_id,product_key),
 ADD FOREIGN KEY(engagement_id,tenant_id,product_key,client_id) REFERENCES public.practice_engagements(id,tenant_id,product_key,client_id),
 ADD FOREIGN KEY(template_id,tenant_id,product_key) REFERENCES public.practice_service_templates(id,tenant_id,product_key);
ALTER TABLE public.practice_signature_requests ADD FOREIGN KEY(client_id,tenant_id,product_key) REFERENCES public.practice_clients(id,tenant_id,product_key),
 ADD FOREIGN KEY(proposal_id,tenant_id,product_key,client_id) REFERENCES public.practice_proposals(id,tenant_id,product_key,client_id);
ALTER TABLE public.practice_submissions ADD FOREIGN KEY(client_id,tenant_id,product_key) REFERENCES public.practice_clients(id,tenant_id,product_key),
 ADD FOREIGN KEY(engagement_id,tenant_id,product_key,client_id) REFERENCES public.practice_engagements(id,tenant_id,product_key,client_id),
 ADD FOREIGN KEY(deadline_id,tenant_id,product_key,client_id) REFERENCES public.practice_deadlines(id,tenant_id,product_key,client_id);
ALTER TABLE public.practice_client_portal_access ADD FOREIGN KEY(client_id,tenant_id,product_key) REFERENCES public.practice_clients(id,tenant_id,product_key),
 ADD FOREIGN KEY(tenant_id,product_key,user_id) REFERENCES public.customer_portal_users(tenant_id,product_key,user_id) ON DELETE CASCADE;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['practice_clients','practice_engagements','practice_deadlines','practice_service_templates','practice_job_phases','practice_document_requests','practice_time_entries','practice_fee_items','practice_proposals','practice_signature_requests','practice_submissions','practice_recurring_work','practice_client_portal_access','practice_work_audit'] LOOP
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon',t);
  EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING(practice_private.scope_enabled(tenant_id,product_key)) WITH CHECK(practice_private.scope_enabled(tenant_id,product_key))','practice active scope '||t,t);
 END LOOP;
END $$;
REVOKE ALL ON public.practice_request_documents FROM PUBLIC,anon;
REVOKE INSERT,UPDATE,DELETE ON public.practice_request_documents FROM authenticated;
CREATE POLICY "practice request document active scope" ON public.practice_request_documents AS RESTRICTIVE
 FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.practice_document_requests r
  WHERE r.id=request_id AND r.tenant_id=practice_request_documents.tenant_id
  AND practice_private.scope_enabled(r.tenant_id,r.product_key)));
REVOKE INSERT,UPDATE,DELETE ON public.practice_work_audit FROM authenticated;
CREATE INDEX practice_recurring_scoped_due_idx ON public.practice_recurring_work(tenant_id,product_key,next_period_start,id) WHERE status='active';
CREATE INDEX practice_requests_scoped_due_idx ON public.practice_document_requests(tenant_id,product_key,due_at,id) WHERE status='outstanding';

-- Scoped worker, no legacy global runner.
-- One explicit tenant and product per transaction. The caller supplies a stable retry key.
CREATE TABLE public.practice_worker_receipts (
 tenant_id uuid NOT NULL, product_key text NOT NULL, request_id uuid NOT NULL,
 batch_limit integer NOT NULL CHECK(batch_limit BETWEEN 1 AND 100),
 generated integer NOT NULL DEFAULT 0, reminders integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(generated BETWEEN 0 AND batch_limit AND reminders BETWEEN 0 AND batch_limit),
 PRIMARY KEY(tenant_id, product_key, request_id),
 FOREIGN KEY(tenant_id,product_key) REFERENCES public.tenant_products(tenant_id,product_key)
);
ALTER TABLE public.practice_worker_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.practice_worker_receipts FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.practice_worker_receipts TO service_role;
CREATE FUNCTION public.run_scoped_practice_batch(_tenant uuid,_product text,_request uuid,_limit integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rw record; next_start date; period_end date; period_key text; eid uuid; n integer:=0;
 r record; event_key text; generated_count integer; receipt public.practice_worker_receipts%rowtype;
BEGIN
 IF _request IS NULL OR _limit IS NULL OR _limit NOT BETWEEN 1 AND 100 THEN
  RAISE EXCEPTION 'Invalid practice batch';
 END IF;
 PERFORM 1 FROM public.tenant_products p JOIN public.tenants t ON t.id=p.tenant_id
 JOIN public.product_services ps ON ps.product_key=p.product_key AND ps.service_key='omniqora.practice-delivery'
 JOIN public.tenant_services ts ON ts.tenant_id=p.tenant_id
 WHERE p.tenant_id=_tenant AND p.product_key=_product AND t.status='active' AND p.status='active'
 AND ts.service_key='omniqora.practice-delivery' AND ts.valid_from<=now()
 AND (ts.status='active' OR (ts.status='trial' AND ts.valid_until IS NOT NULL))
 AND (ts.valid_until IS NULL OR ts.valid_until>now()) FOR SHARE OF t,p,ts,ps;
 IF NOT FOUND THEN RAISE EXCEPTION 'Active practice assignment required'; END IF;
 INSERT INTO public.practice_worker_receipts(tenant_id,product_key,request_id,batch_limit)
 VALUES(_tenant,_product,_request,_limit) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN
  SELECT * INTO STRICT receipt FROM public.practice_worker_receipts
   WHERE tenant_id=_tenant AND product_key=_product AND request_id=_request;
  IF receipt.batch_limit<>_limit THEN RAISE EXCEPTION 'Practice retry conflict'; END IF;
  RETURN jsonb_build_object('generated',receipt.generated,'reminders',receipt.reminders);
 END IF;
 FOR rw IN
  SELECT * FROM public.practice_recurring_work
  WHERE tenant_id=_tenant AND product_key=_product AND status='active' AND next_period_start<=(now() AT TIME ZONE 'UTC')::date
  ORDER BY next_period_start,id
  LIMIT _limit
  FOR UPDATE SKIP LOCKED
 LOOP
  next_start:=CASE rw.recurrence
   WHEN 'monthly' THEN (rw.next_period_start+interval '1 month')::date
   WHEN 'quarterly' THEN (rw.next_period_start+interval '3 months')::date
   ELSE (rw.next_period_start+interval '1 year')::date END;
  period_end:=next_start-1;
  period_key:=to_char(rw.next_period_start,'YYYY-MM-DD')||':'||rw.recurrence;
  SELECT public.practice_create_managed_engagement(
   rw.tenant_id,rw.product_key,rw.client_id,rw.template_id,period_key,
   rw.next_period_start,period_end,NULL,
   ((period_end::timestamp + make_interval(days=>rw.internal_due_offset_days)) AT TIME ZONE 'UTC'),
   ((period_end::timestamp + make_interval(days=>rw.external_due_offset_days)) AT TIME ZONE 'UTC')
  ) INTO eid;
  UPDATE public.practice_recurring_work SET
   last_generated_period_key=period_key,
   next_period_start=next_start,
   updated_at=now()
  WHERE id=rw.id;
  n:=n+1;
 END LOOP;
 generated_count:=n;
 n:=0;
 FOR r IN
  SELECT q.*
  FROM public.practice_document_requests q
  JOIN public.practice_engagements e ON e.id=q.engagement_id
  WHERE q.tenant_id=_tenant AND q.product_key=_product
    AND e.tenant_id=q.tenant_id AND e.product_key=q.product_key AND e.client_id=q.client_id
    AND q.status='outstanding'
    AND q.due_at IS NOT NULL AND q.due_at<now()
    AND e.status NOT IN('complete','closed','cancelled')
    AND q.reminder_count<3
    AND (q.last_reminder_at IS NULL OR q.last_reminder_at<=now()-interval '3 days')
  ORDER BY q.due_at,q.id
  LIMIT _limit
  FOR UPDATE OF q SKIP LOCKED
 LOOP
  event_key:='practice-reminder:'||r.id::text||':'||(r.reminder_count+1)::text;
  INSERT INTO public.platform_events(
   tenant_id,product_key,event_type,event_version,source_service,subject_type,subject_id,
   idempotency_key,data_classification,payload
  ) VALUES(
   r.tenant_id,r.product_key,'practice.request.reminder_due',1,'omniqora.practice-delivery',
   'practice_document_request',r.id::text,event_key,'confidential',
   jsonb_build_object('requestId',r.id,'clientId',r.client_id,'engagementId',r.engagement_id,'dueAt',r.due_at)
  ) ON CONFLICT(tenant_id,product_key,idempotency_key) DO NOTHING;
  UPDATE public.practice_document_requests
  SET reminder_count=reminder_count+1,last_reminder_at=now(),updated_at=now()
  WHERE id=r.id;
  n:=n+1;
 END LOOP;
 UPDATE public.practice_worker_receipts SET generated=generated_count,reminders=n
 WHERE tenant_id=_tenant AND product_key=_product AND request_id=_request;
 RETURN jsonb_build_object('generated',generated_count,'reminders',n);
END $$;
REVOKE ALL ON FUNCTION public.run_scoped_practice_batch(uuid,text,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.run_scoped_practice_batch(uuid,text,uuid,integer) TO service_role;
