-- Forward upgrade from tracked 0002. Drizzle supplies the transaction.
set local lock_timeout='5s';
do $$ begin
 if to_regclass('public.connect_staff_access') is null or to_regclass('public.ai_agent_runs') is not null
 or to_regclass('public.procurement_packs') is not null then raise exception 'Reconcile the installed Factory schema first'; end if;
end $$;
-- Only the authenticated actor with a stepped-up session may exercise platform privileges.
create or replace function public.is_platform_admin(_user uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(_user=auth.uid() and
   nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'aal'='aal2'
   and exists(select 1 from public.platform_admins where user_id=_user),false)
$$;
revoke all on public.platform_admins from public,anon,authenticated;
grant select on public.platform_admins to authenticated;
revoke all on public.communication_events,public.whatsapp_channel_status from public,anon;
revoke execute on function public.connect_meter(),public.connect_primary_guard(),public.connect_staff_guard(),public.order_intake_touch() from public,anon,authenticated;
-- 20261016083000_dishbee_pilot_bootstrap_lockdown.sql
-- Forward-only lockdown for the historical pilot bootstrap.
-- The original function created active tenants, owner memberships, enabled
-- service blueprints and active locations BEFORE verified Dishbee imports.
-- Do not mutate older applied migrations: explicitly replace the legacy RPC.
-- Factory tenant activation remains behind separate real-DB readiness gates.

CREATE OR REPLACE FUNCTION public.platform_bootstrap_dishbee_pilot()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path=''
AS $function$
BEGIN
  RAISE EXCEPTION USING
    ERRCODE='42501',
    MESSAGE='legacy_dishbee_pilot_disabled',
    DETAIL='Use an authenticated, read-only preview and the verified Dishbee landlord draft-tenant handover.';
END
$function$;

REVOKE ALL ON FUNCTION public.platform_bootstrap_dishbee_pilot()
  FROM PUBLIC, anon, authenticated, service_role;

-- Read-only diagnostics for a platform admin. This never inserts an
-- organisation, creates an active tenant, queues a job or contacts Dishbee.
CREATE OR REPLACE FUNCTION public.platform_preview_dishbee_pilot()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path=''
AS $function$
DECLARE
  v_candidates jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='platform_admin_required';
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'factorySlug', candidate.factory_slug,
        'dishbeeSlug', candidate.dishbee_slug,
        'factoryTenantId', t.id,
        'factoryTenantStatus', t.status,
        'organisationSlug', o.slug,
        'dishbeeBindingCount', (
          SELECT count(*)
          FROM public.product_connections pc
          WHERE pc.tenant_id=t.id
            AND pc.product_key='dishbee'
            AND nullif(pc.external_tenant_id,'') IS NOT NULL
        ),
        'safeToActivate', false
      ) ORDER BY candidate.factory_slug
    ),
    '[]'::jsonb
  )
  INTO v_candidates
  FROM (
    VALUES
      ('cafe1-st-albans','cafe-1-st-albans'),
      ('cafe1-luton','cafe-1-luton'),
      ('mealdeck','mealdeck')
  ) AS candidate(factory_slug,dishbee_slug)
  LEFT JOIN public.tenants t ON t.slug=candidate.factory_slug
  LEFT JOIN public.organisations o ON o.id=t.organisation_id;

  RETURN jsonb_build_object(
    'mode','read_only',
    'action','verify_source_import_ownership_rls_and_dishbee_binding',
    'createsTenants',false,
    'activatesProviders',false,
    'safeToActivate',false,
    'candidates',v_candidates
  );
END
$function$;

-- Defaults for SECURITY DEFINER are permissive unless explicitly revoked.
REVOKE ALL ON FUNCTION public.platform_preview_dishbee_pilot()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.platform_preview_dishbee_pilot()
  TO authenticated;

-- 20261014113000_crm_source_sync.sql
-- Add source-scoped uniqueness to CRM opportunity and activity receipt ingestion.
-- Null source keys remain permitted for manually created CRM records.

CREATE UNIQUE INDEX IF NOT EXISTS crm_opportunities_source_external_uq
 ON public.crm_opportunities(tenant_id,source_product_key,external_ref)
 WHERE source_product_key IS NOT NULL AND external_ref IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS crm_activities_source_external_uq
 ON public.crm_activities(tenant_id,source_product_key,external_ref)
 WHERE source_product_key IS NOT NULL AND external_ref IS NOT NULL;

-- 20260916160000_procurement_readiness.sql
-- Procurement readiness uses the existing RRCI workspace and paid/trial entitlement.
-- RegulaOS retains ownership of authoritative obligations; these are scoped evidence records.

CREATE TABLE public.procurement_packs (
 id text PRIMARY KEY, version text NOT NULL, title text NOT NULL, description text NOT NULL,
 caution text NOT NULL, source_checked_on date NOT NULL, requirements jsonb NOT NULL
 CHECK(jsonb_typeof(requirements)='array')
);
CREATE TABLE public.procurement_assessments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES public.rrci_workspaces(id),
 pack_id text NOT NULL REFERENCES public.procurement_packs(id), pack_version text NOT NULL,
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 3 AND 160),
 legal_entity text NOT NULL CHECK(length(btrim(legal_entity)) BETWEEN 2 AND 200),
 scope text NOT NULL CHECK(length(btrim(scope)) BETWEEN 10 AND 2000),
 buyer text NOT NULL CHECK(length(btrim(buyer)) BETWEEN 2 AND 200),
 country text NOT NULL CHECK(length(btrim(country)) BETWEEN 2 AND 100),
 created_by uuid NOT NULL REFERENCES auth.users(id), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(id,workspace_id)
);
CREATE TABLE public.procurement_requirements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assessment_id uuid NOT NULL, workspace_id uuid NOT NULL,
 template jsonb NOT NULL CHECK(jsonb_typeof(template)='object'),
 status text NOT NULL DEFAULT 'not_started' CHECK(status IN ('not_started','in_progress','evidence_ready','reviewed','not_applicable')),
 owner_name text NOT NULL DEFAULT '' CHECK(length(owner_name)<=120), due_date date,
 evidence_title text NOT NULL DEFAULT '' CHECK(length(evidence_title)<=200),
 evidence_url text NOT NULL DEFAULT '' CHECK(length(evidence_url)<=1500 AND (evidence_url='' OR evidence_url ~ '^https://[^/@[:space:]]+([/?#][^[:space:]]*)?$')),
 issuer text NOT NULL DEFAULT '' CHECK(length(issuer)<=200), reference text NOT NULL DEFAULT '' CHECK(length(reference)<=200),
 valid_until date, notes text NOT NULL DEFAULT '' CHECK(length(notes)<=4000),
 review_reason text NOT NULL DEFAULT '' CHECK(length(review_reason)<=2000),
 reviewed_by uuid REFERENCES auth.users(id), reviewed_at timestamptz,
 version integer NOT NULL DEFAULT 1,
 FOREIGN KEY(assessment_id,workspace_id) REFERENCES public.procurement_assessments(id,workspace_id),
 CHECK(status NOT IN ('reviewed','not_applicable') OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND length(btrim(review_reason))>=10)),
 CHECK(status<>'reviewed' OR (length(btrim(evidence_title))>0 AND length(evidence_url)>0)),
 CHECK(status<>'reviewed' OR template->>'kind'='readiness' OR (length(btrim(issuer))>0 AND length(btrim(reference))>0))
);
CREATE TABLE public.procurement_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, assessment_id uuid NOT NULL, workspace_id uuid NOT NULL,
 actor uuid NOT NULL REFERENCES auth.users(id), action text NOT NULL, detail jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(assessment_id,workspace_id) REFERENCES public.procurement_assessments(id,workspace_id)
);
CREATE INDEX ON public.procurement_assessments(workspace_id,created_at DESC);
CREATE INDEX ON public.procurement_requirements(workspace_id,assessment_id);
CREATE INDEX ON public.procurement_audit(workspace_id,id DESC);
CREATE FUNCTION public.procurement_can(_workspace uuid,_permission text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.rrci_has_access(_workspace) AND EXISTS(
 SELECT 1 FROM public.rrci_members WHERE workspace_id=_workspace AND user_id=auth.uid()
 AND CASE _permission WHEN 'read' THEN true WHEN 'write' THEN role IN ('editor','admin')
 WHEN 'approve' THEN role IN ('reviewer','admin') WHEN 'audit' THEN role IN ('reviewer','admin') ELSE false END);
$$;
REVOKE ALL ON FUNCTION public.procurement_can(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.procurement_can(uuid,text) TO authenticated;
ALTER TABLE public.procurement_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.procurement_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.procurement_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.procurement_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.procurement_packs,public.procurement_assessments,public.procurement_requirements,public.procurement_audit FROM anon,authenticated;
GRANT SELECT ON public.procurement_packs,public.procurement_assessments,public.procurement_requirements,public.procurement_audit TO authenticated;
GRANT ALL ON public.procurement_packs,public.procurement_assessments,public.procurement_requirements,public.procurement_audit TO service_role;
GRANT USAGE,SELECT ON SEQUENCE public.procurement_audit_id_seq TO service_role;
CREATE POLICY "read starter packs" ON public.procurement_packs FOR SELECT TO authenticated USING(true);
CREATE POLICY "read own readiness assessments" ON public.procurement_assessments FOR SELECT TO authenticated USING(public.procurement_can(workspace_id,'read'));
CREATE POLICY "read own readiness evidence" ON public.procurement_requirements FOR SELECT TO authenticated USING(public.procurement_can(workspace_id,'read'));
CREATE POLICY "read own readiness audit" ON public.procurement_audit FOR SELECT TO authenticated USING(public.procurement_can(workspace_id,'audit'));

CREATE FUNCTION public.create_procurement_assessment(_workspace uuid,_pack text,_name text,_entity text,_scope text,_buyer text,_country text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.procurement_packs; a uuid;
BEGIN
 IF NOT public.procurement_can(_workspace,'write') THEN RAISE EXCEPTION 'Readiness access denied'; END IF;
 SELECT * INTO STRICT p FROM public.procurement_packs WHERE id=_pack;
 INSERT INTO public.procurement_assessments(workspace_id,pack_id,pack_version,name,legal_entity,scope,buyer,country,created_by)
 VALUES(_workspace,p.id,p.version,btrim(_name),btrim(_entity),btrim(_scope),btrim(_buyer),btrim(_country),auth.uid()) RETURNING id INTO a;
 INSERT INTO public.procurement_requirements(assessment_id,workspace_id,template)
 SELECT a,_workspace,value FROM jsonb_array_elements(p.requirements);
 INSERT INTO public.procurement_audit(assessment_id,workspace_id,actor,action,detail)
 VALUES(a,_workspace,auth.uid(),'assessment.created',jsonb_build_object('pack',p.id,'version',p.version));
 RETURN a;
END; $$;

CREATE FUNCTION public.save_procurement_requirement(_id uuid,_version integer,_changes jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.procurement_requirements; updated public.procurement_requirements;
BEGIN
 SELECT * INTO r FROM public.procurement_requirements WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR NOT public.procurement_can(r.workspace_id,'write') THEN RAISE EXCEPTION 'Readiness access denied'; END IF;
 IF _version IS NULL OR r.version<>_version THEN RAISE EXCEPTION 'This item changed. Reload before saving.'; END IF;
 IF jsonb_typeof(_changes) IS DISTINCT FROM 'object' OR _changes->>'status' IS NULL OR _changes->>'status' NOT IN ('not_started','in_progress','evidence_ready')
 OR EXISTS(SELECT 1 FROM jsonb_object_keys(_changes) k WHERE k NOT IN ('status','owner_name','due_date','evidence_title','evidence_url','issuer','reference','valid_until','notes'))
 THEN RAISE EXCEPTION 'Invalid evidence update'; END IF;
 UPDATE public.procurement_requirements SET status=_changes->>'status',
 owner_name=coalesce(btrim(_changes->>'owner_name'),''),due_date=nullif(_changes->>'due_date','')::date,
 evidence_title=coalesce(btrim(_changes->>'evidence_title'),''),evidence_url=coalesce(btrim(_changes->>'evidence_url'),''),
 issuer=coalesce(btrim(_changes->>'issuer'),''),reference=coalesce(btrim(_changes->>'reference'),''),
 valid_until=nullif(_changes->>'valid_until','')::date,notes=coalesce(btrim(_changes->>'notes'),''),
 reviewed_by=NULL,reviewed_at=NULL,review_reason='',version=version+1 WHERE id=_id RETURNING * INTO updated;
 IF updated.status='evidence_ready' AND (updated.evidence_title='' OR updated.evidence_url='') THEN RAISE EXCEPTION 'Add an evidence title and secure link before review'; END IF;
 INSERT INTO public.procurement_audit(assessment_id,workspace_id,actor,action,detail)
 VALUES(r.assessment_id,r.workspace_id,auth.uid(),'evidence.saved',jsonb_build_object('requirement',_id,'before',to_jsonb(r),'after',to_jsonb(updated)));
END; $$;

CREATE FUNCTION public.review_procurement_requirement(_id uuid,_version integer,_decision text,_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.procurement_requirements;
BEGIN
 SELECT * INTO r FROM public.procurement_requirements WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR NOT public.procurement_can(r.workspace_id,'approve') THEN RAISE EXCEPTION 'Reviewer access required'; END IF;
 IF _version IS NULL OR r.version<>_version THEN RAISE EXCEPTION 'This item changed. Reload before reviewing.'; END IF;
 IF _decision IS NULL OR _decision NOT IN ('reviewed','not_applicable','in_progress') OR _reason IS NULL OR length(btrim(_reason)) NOT BETWEEN 10 AND 2000 THEN RAISE EXCEPTION 'Choose a review decision and give a reason of at least 10 characters'; END IF;
 IF _decision='not_applicable' AND coalesce((r.template->>'mandatory')::boolean,false) THEN RAISE EXCEPTION 'This assessment milestone cannot be excluded'; END IF;
 IF _decision='reviewed' AND (r.status<>'evidence_ready' OR r.evidence_title='' OR r.evidence_url='' OR r.valid_until < (now() AT TIME ZONE 'UTC')::date) THEN RAISE EXCEPTION 'Current evidence must be submitted before internal review'; END IF;
 IF _decision='reviewed' AND r.template->>'key'='aramco-ccc-plus-15' AND r.valid_until IS NULL THEN RAISE EXCEPTION 'Record the CCC+ certificate expiry date'; END IF;
 IF _decision='reviewed' AND r.template->>'kind'<>'readiness' AND (r.issuer='' OR r.reference='') THEN RAISE EXCEPTION 'Record the actual issuer or buyer and reference'; END IF;
 UPDATE public.procurement_requirements SET status=_decision,review_reason=btrim(_reason),reviewed_by=auth.uid(),reviewed_at=now(),version=version+1 WHERE id=_id;
 INSERT INTO public.procurement_audit(assessment_id,workspace_id,actor,action,detail)
 VALUES(r.assessment_id,r.workspace_id,auth.uid(),'requirement.reviewed',jsonb_build_object('requirement',_id,'previous_status',r.status,'decision',_decision,'reason',btrim(_reason),'version',r.version+1));
END; $$;

CREATE FUNCTION public.add_procurement_requirement(_assessment uuid,_template jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.procurement_assessments; item uuid;
BEGIN
 SELECT * INTO a FROM public.procurement_assessments WHERE id=_assessment;
 IF NOT FOUND OR NOT public.procurement_can(a.workspace_id,'write') THEN RAISE EXCEPTION 'Readiness access denied'; END IF;
 IF jsonb_typeof(_template) IS DISTINCT FROM 'object'
 OR coalesce(length(btrim(_template->>'title')),0) NOT BETWEEN 3 AND 200
 OR coalesce(_template->>'kind','') NOT IN ('readiness','registration','certification','buyer_decision')
 OR coalesce(length(btrim(_template->>'applies_when')),0) NOT BETWEEN 3 AND 1000
 OR coalesce(length(btrim(_template->>'guidance')),0) NOT BETWEEN 3 AND 2000
 OR coalesce(length(btrim(_template->>'evidence')),0) NOT BETWEEN 3 AND 1000
 OR coalesce(_template->>'source_url','') !~ '^https://[^/@[:space:]]+([/?#][^[:space:]]*)?$'
 OR length(_template->>'source_url')>1500 THEN RAISE EXCEPTION 'Provide a complete requirement and secure source link'; END IF;
 INSERT INTO public.procurement_requirements(assessment_id,workspace_id,template)
 VALUES(a.id,a.workspace_id,jsonb_build_object('key',gen_random_uuid()::text,'category','Buyer-specific','title',_template->>'title','kind',_template->>'kind',
 'applies_when',_template->>'applies_when','guidance',_template->>'guidance','evidence',_template->>'evidence','source_url',_template->>'source_url')) RETURNING id INTO item;
 INSERT INTO public.procurement_audit(assessment_id,workspace_id,actor,action,detail)
 VALUES(a.id,a.workspace_id,auth.uid(),'requirement.added',jsonb_build_object('requirement',item,'template',_template));
 RETURN item;
END; $$;

CREATE FUNCTION public.record_procurement_export(_assessment uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.procurement_assessments;
BEGIN
 SELECT * INTO a FROM public.procurement_assessments WHERE id=_assessment;
 IF NOT FOUND OR NOT public.procurement_can(a.workspace_id,'read') THEN RAISE EXCEPTION 'Readiness access denied'; END IF;
 INSERT INTO public.procurement_audit(assessment_id,workspace_id,actor,action,detail)
 VALUES(a.id,a.workspace_id,auth.uid(),'dossier.exported','{"format":"json","private_evidence_links":false}'::jsonb);
END; $$;

REVOKE ALL ON FUNCTION public.create_procurement_assessment(uuid,text,text,text,text,text,text),public.save_procurement_requirement(uuid,integer,jsonb),public.review_procurement_requirement(uuid,integer,text,text),public.add_procurement_requirement(uuid,jsonb),public.record_procurement_export(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_procurement_assessment(uuid,text,text,text,text,text,text),public.save_procurement_requirement(uuid,integer,jsonb),public.review_procurement_requirement(uuid,integer,text,text),public.add_procurement_requirement(uuid,jsonb),public.record_procurement_export(uuid) TO authenticated;

-- Versioned starter packs; existing assessments retain snapshots.
INSERT INTO public.procurement_packs(id,version,title,description,caution,source_checked_on,requirements) VALUES ('aramco-ccc-plus','2026-09-16.1','Aramco CCC+ cybersecurity','Priority pathway for CCC+ preparation, on-site assessment and certificate evidence.','Confirm the route with Aramco or an authorised audit firm. This is a preparation checklist, not the complete SACS-210 control register. Add every applicable control before review. Core assessment milestones cannot be excluded. Only an authorised firm issues CCC+.','2026-09-16','[{"key": "aramco-ccc-plus-01", "title": "Confirmed CCC+ classification", "category": "Scope", "kind": "readiness", "mandatory": true, "applies_when": "Confirmed CCC+ engagement; technical controls follow the agreed classification and scope.", "guidance": "Obtain written classification and CCC+ route confirmation. Resolve Network Connectivity guidance with the assessor.", "evidence": "Classification and route confirmation", "source_url": "https://www.aramco.com/en/what-we-do/suppliers/supplier-resources/cybersecurity-compliance-certificate-program"}, {"key": "aramco-ccc-plus-02", "title": "Complete scoped control register", "category": "Scope", "kind": "readiness", "mandatory": true, "applies_when": "Confirmed CCC+ engagement; technical controls follow the agreed classification and scope.", "guidance": "Map every applicable SACS-210 control, including all overlapping classifications, into this assessment.", "evidence": "Assessor-reviewed coverage matrix", "source_url": "https://www.aramco.com/-/media/downloads/working-with-us/ccc/sacs-210-third-party-cybersecurity-standard.pdf"}, {"key": "aramco-ccc-plus-03", "title": "Governance and accountable owners", "category": "Governance", "kind": "readiness", "mandatory": true, "applies_when": "Confirmed CCC+ engagement; technical controls follow the agreed classification and scope.", "guidance": "Assign implementation and evidence owners.", "evidence": "Approved policies and responsibilities", "source_url": "https://www.aramco.com/-/media/downloads/working-with-us/ccc/sacs-210-third-party-cybersecurity-standard.pdf"}, {"key": "aramco-ccc-plus-04", "title": "Asset and data boundary", "category": "Identify", "kind": "readiness", "mandatory": true, "applies_when": "Confirmed CCC+ engagement; technical controls follow the agreed classification and scope.", "guidance": "Document systems, locations, services and data.", "evidence": "Current inventories and diagrams", "source_url": "https://www.aramco.com/-/media/downloads/working-with-us/ccc/sacs-210-third-party-cybersecurity-standard.pdf"}, {"key": "aramco-ccc-plus-05", "title": "Identity and privileged access", "category": "Protect", "kind": "readiness", "mandatory": true, "applies_when": "Confirmed CCC+ engagement; technical controls follow the agreed classification and scope.", "guidance": "Gather access, MFA and account-review evidence.", "evidence": "Configurations and review records", "source_url": "https://www.aramco.com/-/media/downloads/working-with-us/ccc/sacs-210-third-party-cybersecurity-standard.pdf"}, {"key": "aramco-ccc-plus-06", "title": "Endpoint, email and network protection", "category": "Protect", "kind": "readiness", "mandatory": true, "applies_when": "Confirmed CCC+ engagement; technical controls follow the agreed classification and scope.", "guidance": "Evidence the safeguards applicable to your environment.", "evidence": "Dated technical evidence", "source_url": "https://www.aramco.com/-/media/downloads/working-with-us/ccc/sacs-210-third-party-cybersecurity-standard.pdf"}, {"key": "aramco-ccc-plus-07", "title": "Vulnerability and patch handling", "category": "Protect", "kind": "readiness", "mandatory": true, "applies_when": "Confirmed CCC+ engagement; technical controls follow the agreed classification and scope.", "guidance": "Track findings and remediation.", "evidence": "Test results and closure records", "source_url": "https://www.aramco.com/-/media/downloads/working-with-us/ccc/sacs-210-third-party-cybersecurity-standard.pdf"}, {"key": "aramco-ccc-plus-08", "title": "Data protection and lifecycle", "category": "Protect", "kind": "readiness", "mandatory": true, "applies_when": "Confirmed CCC+ engagement; technical controls follow the agreed classification and scope.", "guidance": "Evidence handling, encryption and disposal controls.", "evidence": "Operating records", "source_url": "https://www.aramco.com/-/media/downloads/working-with-us/ccc/sacs-210-third-party-cybersecurity-standard.pdf"}, {"key": "aramco-ccc-plus-09", "title": "Monitoring and incident preparedness", "category": "Detect and respond", "kind": "readiness", "mandatory": true, "applies_when": "Confirmed CCC+ engagement; technical controls follow the agreed classification and scope.", "guidance": "Demonstrate monitoring and incident processes.", "evidence": "Logs and exercise evidence", "source_url": "https://www.aramco.com/-/media/downloads/working-with-us/ccc/sacs-210-third-party-cybersecurity-standard.pdf"}, {"key": "aramco-ccc-plus-10", "title": "Recovery and service continuity", "category": "Recover", "kind": "readiness", "mandatory": true, "applies_when": "Confirmed CCC+ engagement; technical controls follow the agreed classification and scope.", "guidance": "Demonstrate applicable recovery arrangements.", "evidence": "Restore and exercise results", "source_url": "https://www.aramco.com/-/media/downloads/working-with-us/ccc/sacs-210-third-party-cybersecurity-standard.pdf"}, {"key": "aramco-ccc-plus-11", "title": "Additional classification controls", "category": "Scope", "kind": "readiness", "mandatory": false, "applies_when": "Confirmed CCC+ engagement; technical controls follow the agreed classification and scope.", "guidance": "Add applicable cloud, software, network, managed-service or OT controls.", "evidence": "Mapped technical evidence", "source_url": "https://www.aramco.com/-/media/downloads/working-with-us/ccc/sacs-210-third-party-cybersecurity-standard.pdf"}, {"key": "aramco-ccc-plus-12", "title": "Authorised audit firm engagement", "category": "Assessment", "kind": "readiness", "mandatory": true, "applies_when": "Confirmed CCC+ engagement; technical controls follow the agreed classification and scope.", "guidance": "Verify the firm against Aramco’s current authorised list and agree the assessment scope.", "evidence": "Engagement and authorisation check", "source_url": "https://www.aramco.com/en/what-we-do/suppliers/supplier-resources/cybersecurity-compliance-certificate-program"}, {"key": "aramco-ccc-plus-13", "title": "On-site assessment preparation", "category": "Assessment", "kind": "readiness", "mandatory": true, "applies_when": "Confirmed CCC+ engagement; technical controls follow the agreed classification and scope.", "guidance": "Arrange site access, staff availability and evidence access with the appointed assessor.", "evidence": "Agreed on-site assessment plan", "source_url": "https://www.aramco.com/en/what-we-do/suppliers/supplier-resources/cybersecurity-compliance-certificate-program"}, {"key": "aramco-ccc-plus-14", "title": "Assessor findings and closure", "category": "Assessment", "kind": "readiness", "mandatory": true, "applies_when": "Confirmed CCC+ engagement; technical controls follow the agreed classification and scope.", "guidance": "Record the actual findings; obtain assessor confirmation of the outcome.", "evidence": "Assessor findings and closure record", "source_url": "https://www.aramco.com/en/what-we-do/suppliers/supplier-resources/cybersecurity-compliance-certificate-program"}, {"key": "aramco-ccc-plus-15", "title": "Issued CCC+ certificate and report", "category": "Certification", "kind": "certification", "mandatory": true, "applies_when": "Confirmed CCC+ engagement; technical controls follow the agreed classification and scope.", "guidance": "Record the authorised firm’s issued CCC+ and report; preparation never counts as issuance.", "evidence": "CCC+ certificate, report, scope, issuer and expiry", "source_url": "https://www.aramco.com/en/what-we-do/suppliers/supplier-resources/cybersecurity-compliance-certificate-program"}, {"key": "aramco-ccc-plus-16", "title": "Submission and renewal", "category": "Maintenance", "kind": "readiness", "mandatory": true, "applies_when": "Confirmed CCC+ engagement; technical controls follow the agreed classification and scope.", "guidance": "Record submission and track expiry and scope changes.", "evidence": "Submission receipt and renewal plan", "source_url": "https://www.aramco.com/en/what-we-do/suppliers/supplier-resources/cybersecurity-compliance-certificate-program"}]');
INSERT INTO public.procurement_packs(id,version,title,description,caution,source_checked_on,requirements) VALUES ('uk-government','2026-09-16.1','UK government procurement','Prepare a supplier record and the evidence requested by the specific UK public-sector buyer.','Choose the applicable procurement regime, including Scotland and transitional procurements. Registration does not confer universal approval. Tender requirements take precedence.','2026-09-16','[{"key": "uk-government-01", "title": "Procurement regime and tender scope", "category": "Scope", "kind": "readiness", "applies_when": "Every target opportunity", "guidance": "Identify the authority, jurisdiction, procurement date and applicable regime.", "evidence": "Tender reference and scope decision", "source_url": "https://www.gov.uk/government/publications/procurement-act-2023-guidance-documents-plan-phase/guidance-devolved-contracting-authorities-html"}, {"key": "uk-government-02", "title": "Find a Tender supplier record", "category": "Registration", "kind": "registration", "applies_when": "Where the procurement uses the central digital platform", "guidance": "Prepare the organisation record and confirm the current sharing process.", "evidence": "Supplier identifier and dated registration confirmation", "source_url": "https://www.gov.uk/government/collections/information-and-guidance-for-suppliers"}, {"key": "uk-government-03", "title": "Ownership and exclusion declarations", "category": "Eligibility", "kind": "readiness", "applies_when": "As required by the procurement", "guidance": "Review connected persons, exclusion questions and supporting records.", "evidence": "Approved declarations and ownership chart", "source_url": "https://www.gov.uk/government/collections/information-and-guidance-for-suppliers"}, {"key": "uk-government-04", "title": "Financial standing and insurance", "category": "Commercial", "kind": "readiness", "applies_when": "According to the tender and contract stage", "guidance": "Record the requested financial evidence and insurance limits; confirm when cover must be held.", "evidence": "Accounts, financial review and insurance evidence", "source_url": "https://www.gov.uk/government/collections/information-and-guidance-for-suppliers"}, {"key": "uk-government-05", "title": "Cyber Essentials scope", "category": "Security", "kind": "certification", "applies_when": "Where the buyer requires Cyber Essentials or Plus", "guidance": "Confirm the current scheme and covered systems. Record an issued certificate only after assessment.", "evidence": "Certificate, scope and expiry date", "source_url": "https://www.ncsc.gov.uk/cyberessentials/resources"}, {"key": "uk-government-06", "title": "Privacy and information handling", "category": "Data", "kind": "readiness", "applies_when": "Where the service processes protected or personal information", "guidance": "Map data flows, hosting, retention and the buyer’s contractual protections.", "evidence": "Data map and approved contractual response", "source_url": "https://www.gov.uk/government/collections/information-and-guidance-for-suppliers"}, {"key": "uk-government-07", "title": "Quality, safety and professional competence", "category": "Delivery", "kind": "readiness", "applies_when": "Where specified for the service or goods", "guidance": "List required standards, licences, staff qualifications and relevant experience.", "evidence": "Scoped certificates, qualifications and references", "source_url": "https://www.gov.uk/government/collections/information-and-guidance-for-suppliers"}, {"key": "uk-government-08", "title": "Social value and environmental commitments", "category": "Sustainability", "kind": "readiness", "applies_when": "Where included in the current procurement documents", "guidance": "Confirm current policy applicability, requested measures and reporting obligations.", "evidence": "Tender-specific commitments and delivery plan", "source_url": "https://www.gov.uk/government/collections/information-and-guidance-for-suppliers"}, {"key": "uk-government-09", "title": "Supply-chain and ethical requirements", "category": "Supply chain", "kind": "readiness", "applies_when": "Where required by law or contract", "guidance": "Review subcontractors, anti-bribery and modern-slavery obligations for this engagement.", "evidence": "Due diligence and policy evidence", "source_url": "https://www.gov.uk/government/collections/information-and-guidance-for-suppliers"}, {"key": "uk-government-10", "title": "Tender-specific acceptance", "category": "Buyer decision", "kind": "buyer_decision", "applies_when": "Every bid or framework application", "guidance": "Record the buyer’s actual decision and its limits separately from preparation.", "evidence": "Buyer decision notice and reference", "source_url": "https://www.gov.uk/government/collections/information-and-guidance-for-suppliers"}]');
INSERT INTO public.procurement_packs(id,version,title,description,caution,source_checked_on,requirements) VALUES ('saudi-aramco','2026-09-16.1','Saudi Aramco supplier readiness','Prepare registration, supplier classification, cybersecurity evidence and assessor handover.','Use the registration route for the supplier’s location and the current Aramco classification. The CCC page differs between its table and FAQ for Network Connectivity: confirm CCC/CCC+ with Aramco or an authorised assessor. This pack is not the full SACS-210 control set.','2026-09-16','[{"key": "saudi-aramco-01", "title": "Supplier location and registration route", "category": "Scope", "kind": "readiness", "applies_when": "Every supplier", "guidance": "Confirm the Aramco entity and location-specific onboarding route.", "evidence": "Documented route and supplier scope", "source_url": "https://www.aramco.com/en/what-we-do/suppliers/become-a-supplier"}, {"key": "saudi-aramco-02", "title": "Entity and statutory records", "category": "Registration", "kind": "registration", "applies_when": "According to the applicable regional registration checklist", "guidance": "Collect current incorporation, ownership, tax and other requested records.", "evidence": "Regional checklist and current records", "source_url": "https://www.aramco.com/en/what-we-do/suppliers/become-a-supplier"}, {"key": "saudi-aramco-03", "title": "Authorised contacts and business profile", "category": "Registration", "kind": "readiness", "applies_when": "As requested during onboarding", "guidance": "Prepare signatory authority, bank relationship and company profile evidence.", "evidence": "Authorisation and company records", "source_url": "https://www.aramco.com/en/what-we-do/suppliers/become-a-supplier"}, {"key": "saudi-aramco-04", "title": "Supplier code and conduct", "category": "Governance", "kind": "readiness", "applies_when": "As required by the onboarding process", "guidance": "Arrange acknowledgement and supporting internal responsibilities.", "evidence": "Code acknowledgement and owner", "source_url": "https://www.aramco.com/en/what-we-do/suppliers/become-a-supplier"}, {"key": "saudi-aramco-05", "title": "Third-party classification confirmation", "category": "Cybersecurity", "kind": "readiness", "applies_when": "Aramco third-party cybersecurity assessment", "guidance": "Obtain the proponent classification and confirm the applicable assessment route.", "evidence": "Classification template and confirmation letter", "source_url": "https://www.aramco.com/en/what-we-do/suppliers/supplier-resources/cybersecurity-compliance-certificate-program"}, {"key": "saudi-aramco-06", "title": "SACS-210 control implementation", "category": "Cybersecurity", "kind": "readiness", "applies_when": "Controls applicable to confirmed classification", "guidance": "Add each applicable current control as a buyer-specific requirement and close evidence gaps.", "evidence": "Scoped control register and dated evidence", "source_url": "https://www.aramco.com/en/what-we-do/suppliers/supplier-resources/cybersecurity-compliance-certificate-program"}, {"key": "saudi-aramco-07", "title": "Authorised assessor and CCC / CCC+", "category": "Certification", "kind": "certification", "applies_when": "According to confirmed classification", "guidance": "Use an authorised audit firm; record the issued certificate and its scope.", "evidence": "Issued certificate and compliance report", "source_url": "https://www.aramco.com/en/what-we-do/suppliers/supplier-resources/cybersecurity-compliance-certificate-program"}, {"key": "saudi-aramco-08", "title": "Local content and technical qualification", "category": "Qualification", "kind": "readiness", "applies_when": "Where required for the supplier category or contract", "guidance": "Confirm applicable local-content, technical, quality and safety requirements with the buyer.", "evidence": "Buyer requirements and qualification evidence", "source_url": "https://www.aramco.com/en/what-we-do/suppliers/become-a-supplier"}, {"key": "saudi-aramco-09", "title": "Certificate renewal and scope change", "category": "Maintenance", "kind": "readiness", "applies_when": "After certification and when services change", "guidance": "Track expiry; obtain assessor advice when the classification changes.", "evidence": "Renewal plan and scope-change review", "source_url": "https://www.aramco.com/en/what-we-do/suppliers/supplier-resources/cybersecurity-compliance-certificate-program"}, {"key": "saudi-aramco-10", "title": "Aramco qualification decision", "category": "Buyer decision", "kind": "buyer_decision", "applies_when": "When registration or qualification is decided", "guidance": "Record the actual decision; registration and qualification do not promise an order.", "evidence": "Supplier reference and buyer decision", "source_url": "https://www.aramco.com/en/what-we-do/suppliers/become-a-supplier"}]');
INSERT INTO public.procurement_packs(id,version,title,description,caution,source_checked_on,requirements) VALUES ('us-federal','2026-09-16.1','US federal procurement','Prepare federal supplier registration and a contract-specific compliance matrix.','Federal requirements vary by agency, solicitation, data and prime/subcontractor role. Check current FAR/DFARS clauses and deviations. CMMC, FedRAMP and export controls are conditional, not universal badges.','2026-09-16','[{"key": "us-federal-01", "title": "Agency, solicitation and supplier role", "category": "Scope", "kind": "readiness", "applies_when": "Every target opportunity", "guidance": "Identify agency, scope, prime/subcontractor role and incorporated requirements.", "evidence": "Solicitation and clause register", "source_url": "https://www.acquisition.gov/browse/index/far"}, {"key": "us-federal-02", "title": "SAM registration and Unique Entity ID", "category": "Registration", "kind": "registration", "applies_when": "Where federal award rules require registration", "guidance": "Confirm active registration, entity validation and renewal obligations.", "evidence": "Entity registration and identifier", "source_url": "https://sam.gov/entity-registration"}, {"key": "us-federal-03", "title": "Representations and certifications", "category": "Eligibility", "kind": "readiness", "applies_when": "As required by the solicitation", "guidance": "Have an authorised officer review the applicable representations.", "evidence": "Dated submitted representations", "source_url": "https://www.acquisition.gov/browse/index/far"}, {"key": "us-federal-04", "title": "Exclusions, responsibility and eligibility", "category": "Eligibility", "kind": "readiness", "applies_when": "As required by the procurement", "guidance": "Verify exclusions, restrictions and any claimed programme eligibility.", "evidence": "Dated checks and eligibility evidence", "source_url": "https://sam.gov/entity-registration"}, {"key": "us-federal-05", "title": "Federal information safeguarding", "category": "Security", "kind": "readiness", "applies_when": "Where contract clauses cover federal information", "guidance": "Classify the information and map the safeguards required by the actual clauses.", "evidence": "Data scope and implementation evidence", "source_url": "https://www.acquisition.gov/browse/index/far"}, {"key": "us-federal-06", "title": "DoD cyber and CMMC assessment route", "category": "Security", "kind": "certification", "applies_when": "Where applicable DoD clauses require it", "guidance": "Confirm the current clause, deviation and assessment route before claiming status. Do not assume a rollout deadline.", "evidence": "Scoped assessment record and required affirmation", "source_url": "https://www.acq.osd.mil/dpap/dars/dfars_far_overhaul_class_deviations.html"}, {"key": "us-federal-07", "title": "Federal cloud security status", "category": "Cloud", "kind": "certification", "applies_when": "Cloud services within the current FedRAMP scope", "guidance": "Confirm the offering’s own applicable status; a hosting provider’s status does not automatically cover the application.", "evidence": "Official offering record and boundary", "source_url": "https://www.fedramp.gov/2026/scope/"}, {"key": "us-federal-08", "title": "Supply-chain, origin and export restrictions", "category": "Supply chain", "kind": "readiness", "applies_when": "Where incorporated or legally applicable", "guidance": "Review sourcing, restricted equipment, country-of-origin and export requirements.", "evidence": "Product provenance and specialist review", "source_url": "https://www.acquisition.gov/browse/index/far"}, {"key": "us-federal-09", "title": "Labour, accessibility and subcontract flow-downs", "category": "Delivery", "kind": "readiness", "applies_when": "Where the solicitation requires them", "guidance": "Map the obligations applying to the workforce, deliverables and subcontractors.", "evidence": "Clause response and subcontract matrix", "source_url": "https://www.acquisition.gov/browse/index/far"}, {"key": "us-federal-10", "title": "Agency award or acceptance", "category": "Buyer decision", "kind": "buyer_decision", "applies_when": "When the agency issues a decision", "guidance": "Record the actual procurement decision and scope. SAM registration alone is not approval.", "evidence": "Agency decision and contract reference", "source_url": "https://sam.gov/entity-registration"}]');
INSERT INTO public.procurement_packs(id,version,title,description,caution,source_checked_on,requirements) VALUES ('investment-banking','2026-09-16.1','Investment-bank supplier readiness','Prepare for bank vendor onboarding, security questionnaires and third-party due diligence.','This pack covers supplying services to banks, not authorisation to conduct regulated investment banking. Each bank has its own due diligence and contract. ISO certificates and SOC reports support review but do not establish universal bank approval.','2026-09-16','[{"key": "investment-banking-01", "title": "Bank, service and risk classification", "category": "Scope", "kind": "readiness", "applies_when": "Every bank engagement", "guidance": "Confirm service scope, jurisdictions, access and criticality with procurement.", "evidence": "Buyer questionnaire and service boundary", "source_url": "https://www.goldmansachs.com/our-firm/our-vendor-program"}, {"key": "investment-banking-02", "title": "Corporate, financial and ethical due diligence", "category": "Governance", "kind": "readiness", "applies_when": "As requested by the bank", "guidance": "Prepare ownership, financial, sanctions, conflicts and supplier-conduct evidence.", "evidence": "Reviewed corporate due-diligence pack", "source_url": "https://www.goldmansachs.com/our-firm/our-vendor-program"}, {"key": "investment-banking-03", "title": "Information-security control response", "category": "Security", "kind": "readiness", "applies_when": "For systems and information in the bank’s scope", "guidance": "Map buyer controls to operating evidence and accountable owners.", "evidence": "Completed control matrix", "source_url": "https://jpmorganchase.com/supplierdiversity/oversight"}, {"key": "investment-banking-04", "title": "Identity, access and personnel controls", "category": "Security", "kind": "readiness", "applies_when": "For relevant staff and system access", "guidance": "Document access reviews, onboarding, screening and training required by the bank.", "evidence": "Access and personnel control evidence", "source_url": "https://jpmorganchase.com/supplierdiversity/oversight"}, {"key": "investment-banking-05", "title": "Testing, vulnerability and incident response", "category": "Security", "kind": "readiness", "applies_when": "As required by the bank’s service scope", "guidance": "Prepare test findings, remediation and incident-handling evidence.", "evidence": "Test report and incident plan", "source_url": "https://jpmorganchase.com/supplierdiversity/oversight"}, {"key": "investment-banking-06", "title": "Privacy, hosting and subcontractors", "category": "Data", "kind": "readiness", "applies_when": "Where bank information or delegated services are involved", "guidance": "Disclose data locations and subcontractors; confirm buyer consent and protections.", "evidence": "Data-flow and subcontractor register", "source_url": "https://jpmorganchase.com/supplierdiversity/oversight"}, {"key": "investment-banking-07", "title": "Continuity, recovery and exit", "category": "Resilience", "kind": "readiness", "applies_when": "According to service criticality and contract", "guidance": "Prepare tested recovery and an executable exit approach.", "evidence": "Exercise results and exit plan", "source_url": "https://jpmorganchase.com/supplierdiversity/oversight"}, {"key": "investment-banking-08", "title": "Independent assurance evidence", "category": "Assurance", "kind": "certification", "applies_when": "Where the buyer asks for ISO, SOC or other assurance", "guidance": "Record the actual issuer, period, scope and exceptions. SOC 2 is an attestation report.", "evidence": "Scoped certificate or assurance report", "source_url": "https://www.goldmansachs.com/our-firm/our-vendor-program"}, {"key": "investment-banking-09", "title": "AI service disclosure and governance", "category": "AI", "kind": "readiness", "applies_when": "When providing AI-enabled services", "guidance": "Confirm the bank’s AI provider requirements and document intended use and oversight.", "evidence": "AI inventory and buyer-specific response", "source_url": "https://www.jpmorganchase.com/about/suppliers"}, {"key": "investment-banking-10", "title": "Bank onboarding and acceptance decision", "category": "Buyer decision", "kind": "buyer_decision", "applies_when": "When the bank completes its review", "guidance": "Record only the bank’s actual acceptance for the defined entity and service.", "evidence": "Written acceptance and vendor reference", "source_url": "https://www.goldmansachs.com/our-firm/our-vendor-program"}]');

-- 20261024201227_product_research_projects.sql
CREATE SCHEMA IF NOT EXISTS product_research_private;
REVOKE ALL ON SCHEMA product_research_private FROM PUBLIC;
GRANT USAGE ON SCHEMA product_research_private TO authenticated;

CREATE TABLE public.product_research_projects (
 id uuid PRIMARY KEY,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 120),
 revision integer NOT NULL CHECK(revision > 0),
 dossier jsonb NOT NULL CHECK(jsonb_typeof(dossier) = 'object' AND octet_length(dossier::text) <= 1000000),
 updated_by uuid NOT NULL REFERENCES auth.users(id),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id)
);
CREATE INDEX product_research_tenant_updated_idx ON public.product_research_projects(tenant_id,updated_at DESC,id);
CREATE TABLE public.product_research_revisions (
 project_id uuid NOT NULL,
 tenant_id uuid NOT NULL,
 revision integer NOT NULL CHECK(revision > 0),
 request_id uuid NOT NULL,
 name text NOT NULL,
 dossier jsonb NOT NULL,
 saved_by uuid NOT NULL REFERENCES auth.users(id),
 saved_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(project_id,revision),
 UNIQUE(project_id,request_id),
 FOREIGN KEY(project_id,tenant_id) REFERENCES public.product_research_projects(id,tenant_id) ON DELETE CASCADE
);
ALTER TABLE public.product_research_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_research_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_research_projects,public.product_research_revisions FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.product_research_projects,public.product_research_revisions TO authenticated;
CREATE POLICY research_projects_read ON public.product_research_projects FOR SELECT TO authenticated
 USING(EXISTS(SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=product_research_projects.tenant_id AND m.user_id=(SELECT auth.uid())));
CREATE POLICY research_revisions_read ON public.product_research_revisions FOR SELECT TO authenticated
 USING(EXISTS(SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=product_research_revisions.tenant_id AND m.user_id=(SELECT auth.uid())));

-- Private definer: the only write path. No direct client writes to history or metadata.
CREATE FUNCTION product_research_private.save_project(_tenant uuid,_project uuid,_expected integer,_request uuid,_name text,_dossier jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.product_research_projects; prior public.product_research_revisions; next_revision integer;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=_tenant AND m.user_id=auth.uid() AND m.role::text IN('owner','admin','agent')) THEN
  RAISE EXCEPTION 'Research write access required' USING ERRCODE='42501';
 END IF;
 IF _project IS NULL OR _request IS NULL OR _expected IS NULL OR _expected<0 OR _name IS NULL OR length(btrim(_name)) NOT BETWEEN 1 AND 120 OR _dossier IS NULL OR jsonb_typeof(_dossier)<>'object' OR octet_length(_dossier::text)>1000000 THEN
  RAISE EXCEPTION 'Invalid research project';
 END IF;
 IF (_dossier->>'version') IS DISTINCT FROM '1' OR jsonb_typeof(_dossier->'sources') IS DISTINCT FROM 'array' OR jsonb_typeof(_dossier->'observations') IS DISTINCT FROM 'array' OR jsonb_typeof(_dossier->'features') IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'Invalid research dossier';
 END IF;
 IF jsonb_array_length(_dossier->'sources')>100 OR jsonb_array_length(_dossier->'observations')>300 OR jsonb_array_length(_dossier->'features')>150 THEN RAISE EXCEPTION 'Research dossier exceeds record limits'; END IF;
 -- Serialises both first creation and updates; lock key is independent of the caller tenant.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(_project::text,0));
 SELECT * INTO p FROM public.product_research_projects WHERE id=_project;
 IF FOUND AND p.tenant_id<>_tenant THEN RAISE EXCEPTION 'Research project unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO prior FROM public.product_research_revisions WHERE project_id=_project AND request_id=_request;
 IF FOUND THEN
  IF prior.saved_by<>auth.uid() OR prior.name<>btrim(_name) OR prior.dossier<>_dossier THEN RAISE EXCEPTION 'Request key already used with different content'; END IF;
  RETURN jsonb_build_object('id',_project,'revision',prior.revision,'replayed',true);
 END IF;
 IF p.id IS NULL THEN
  IF _expected<>0 THEN RAISE EXCEPTION 'Research revision conflict' USING ERRCODE='40001'; END IF;
  next_revision:=1;
  INSERT INTO public.product_research_projects(id,tenant_id,name,revision,dossier,updated_by) VALUES(_project,_tenant,btrim(_name),next_revision,_dossier,auth.uid());
 ELSE
  IF p.revision<>_expected THEN RAISE EXCEPTION 'Research revision conflict' USING ERRCODE='40001'; END IF;
  next_revision:=p.revision+1;
  UPDATE public.product_research_projects SET name=btrim(_name),revision=next_revision,dossier=_dossier,updated_by=auth.uid(),updated_at=now() WHERE id=_project;
 END IF;
 INSERT INTO public.product_research_revisions(project_id,tenant_id,revision,request_id,name,dossier,saved_by) VALUES(_project,_tenant,next_revision,_request,btrim(_name),_dossier,auth.uid());
 RETURN jsonb_build_object('id',_project,'revision',next_revision,'replayed',false);
END $$;
REVOKE ALL ON FUNCTION product_research_private.save_project(uuid,uuid,integer,uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION product_research_private.save_project(uuid,uuid,integer,uuid,text,jsonb) TO authenticated;
CREATE FUNCTION public.save_product_research_project(_tenant uuid,_project uuid,_expected integer,_request uuid,_name text,_dossier jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT product_research_private.save_project(_tenant,_project,_expected,_request,_name,_dossier);
$$;
REVOKE ALL ON FUNCTION public.save_product_research_project(uuid,uuid,integer,uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_product_research_project(uuid,uuid,integer,uuid,text,jsonb) TO authenticated;

-- 20261024205930_product_research_reviews.sql
-- Reviews are append-only, tied to an exact saved revision and authenticated identity.
CREATE TABLE public.product_research_reviews (
 project_id uuid NOT NULL,
 tenant_id uuid NOT NULL,
 revision integer NOT NULL,
 reviewer_id uuid NOT NULL REFERENCES auth.users(id),
 decision text NOT NULL CHECK(decision IN ('reviewed','changes_requested')),
 note text NOT NULL CHECK(length(btrim(note)) BETWEEN 1 AND 2000),
 reviewed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(project_id,revision,reviewer_id),
 FOREIGN KEY(project_id,tenant_id) REFERENCES public.product_research_projects(id,tenant_id) ON DELETE CASCADE,
 FOREIGN KEY(project_id,revision) REFERENCES public.product_research_revisions(project_id,revision) ON DELETE CASCADE
);
ALTER TABLE public.product_research_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_research_reviews FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.product_research_reviews TO authenticated;
CREATE POLICY research_reviews_read ON public.product_research_reviews FOR SELECT TO authenticated
 USING(EXISTS(SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=product_research_reviews.tenant_id AND m.user_id=(SELECT auth.uid())));
CREATE FUNCTION product_research_private.review_project(_tenant uuid,_project uuid,_revision integer,_decision text,_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.product_research_projects; prior public.product_research_reviews;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=_tenant AND m.user_id=auth.uid() AND m.role::text IN('owner','admin')) THEN
  RAISE EXCEPTION 'Research review access required' USING ERRCODE='42501';
 END IF;
 IF _revision IS NULL OR _revision<1 OR _decision IS NULL OR _decision NOT IN('reviewed','changes_requested') OR _note IS NULL OR length(btrim(_note)) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Invalid research review'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(_project::text,0));
 SELECT * INTO p FROM public.product_research_projects WHERE id=_project AND tenant_id=_tenant;
 IF NOT FOUND THEN RAISE EXCEPTION 'Research project unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO prior FROM public.product_research_reviews WHERE project_id=_project AND revision=_revision AND reviewer_id=auth.uid();
 IF FOUND THEN
  IF prior.decision<>_decision OR prior.note<>btrim(_note) THEN RAISE EXCEPTION 'Review already recorded. Save a new revision to request another review.'; END IF;
  RETURN jsonb_build_object('revision',_revision,'replayed',true);
 END IF;
 IF p.revision<>_revision THEN RAISE EXCEPTION 'Research revision conflict' USING ERRCODE='40001'; END IF;
 INSERT INTO public.product_research_reviews(project_id,tenant_id,revision,reviewer_id,decision,note) VALUES(_project,_tenant,_revision,auth.uid(),_decision,btrim(_note));
 RETURN jsonb_build_object('revision',_revision,'replayed',false);
END $$;
REVOKE ALL ON FUNCTION product_research_private.review_project(uuid,uuid,integer,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION product_research_private.review_project(uuid,uuid,integer,text,text) TO authenticated;
CREATE FUNCTION public.review_product_research_project(_tenant uuid,_project uuid,_revision integer,_decision text,_note text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT product_research_private.review_project(_tenant,_project,_revision,_decision,_note);
$$;
REVOKE ALL ON FUNCTION public.review_product_research_project(uuid,uuid,integer,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.review_product_research_project(uuid,uuid,integer,text,text) TO authenticated;
-- Isolate AI tables from legacy commerce and messaging definitions.
CREATE TABLE IF NOT EXISTS public.intelligence_jobs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 job_type text NOT NULL,
 subject_type text NOT NULL,
 subject_id text NOT NULL,
 source_event_id uuid REFERENCES public.platform_events(id) ON DELETE SET NULL,
 priority text NOT NULL DEFAULT 'normal' CHECK(priority IN('low','normal','high','urgent')),
 status text NOT NULL DEFAULT 'queued' CHECK(status IN('queued','processing','waiting_review','completed','failed','cancelled')),
 input jsonb NOT NULL DEFAULT '{}'::jsonb,
 requirements jsonb NOT NULL DEFAULT '{}'::jsonb,
 provider_key text,
 model text,
 worker_key_id text,
 result jsonb NOT NULL DEFAULT '{}'::jsonb,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0),
 next_attempt_at timestamptz NOT NULL DEFAULT now(),
 locked_at timestamptz,
 started_at timestamptz,
 completed_at timestamptz,
 last_error text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS intelligence_jobs_event_type_uq ON public.intelligence_jobs(tenant_id,product_key,job_type,source_event_id) WHERE source_event_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS intelligence_jobs_claim_idx ON public.intelligence_jobs(status,next_attempt_at,priority,created_at);

CREATE TABLE IF NOT EXISTS public.ai_use_cases(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 use_case_key text NOT NULL,
 name text NOT NULL,
 owner_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 purpose text NOT NULL,
 data_classes text[] NOT NULL DEFAULT '{}',
 allowed_tools text[] NOT NULL DEFAULT '{}',
 provider_route jsonb NOT NULL DEFAULT '{}'::jsonb,
 monthly_budget_minor bigint,
 budget_currency text CHECK(budget_currency IS NULL OR budget_currency ~ '^[A-Z]{3}$'),
 risk_level text NOT NULL DEFAULT 'review' CHECK(risk_level IN('low','review','high','prohibited')),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','assessed','approved','pilot','suspended','retired')),
 revision integer NOT NULL DEFAULT 1,
 assessment jsonb NOT NULL DEFAULT '{}'::jsonb,
 evidence_refs text[] NOT NULL DEFAULT '{}',
 approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 approved_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,product_key,use_case_key)
);

CREATE TABLE IF NOT EXISTS public.ai_agent_runs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 use_case_id uuid REFERENCES public.ai_use_cases(id) ON DELETE SET NULL,
 profile text NOT NULL,
 goal text NOT NULL,
 status text NOT NULL DEFAULT 'queued' CHECK(status IN('queued','running','waiting_review','completed','failed','cancelled','stale')),
 input_version text,
 provider_key text,
 model text,
 max_steps integer NOT NULL DEFAULT 8 CHECK(max_steps BETWEEN 1 AND 32),
 current_step integer NOT NULL DEFAULT 0,
 token_usage jsonb NOT NULL DEFAULT '{}'::jsonb,
 result jsonb NOT NULL DEFAULT '{}'::jsonb,
 initiated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.ai_agent_steps(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 run_id uuid NOT NULL REFERENCES public.ai_agent_runs(id) ON DELETE CASCADE,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 step_no integer NOT NULL,
 step_type text NOT NULL CHECK(step_type IN('model','tool','observation','proposal','final')),
 tool_key text,
 request jsonb NOT NULL DEFAULT '{}'::jsonb,
 response jsonb NOT NULL DEFAULT '{}'::jsonb,
 source_refs text[] NOT NULL DEFAULT '{}',
 status text NOT NULL DEFAULT 'complete' CHECK(status IN('queued','running','complete','failed')),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(run_id,step_no)
);

CREATE TABLE IF NOT EXISTS public.ai_action_proposals(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 run_id uuid REFERENCES public.ai_agent_runs(id) ON DELETE SET NULL,
 action_key text NOT NULL,
 target_type text NOT NULL,
 target_id text,
 payload jsonb NOT NULL DEFAULT '{}'::jsonb,
 rationale text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','approved','rejected','executed','failed','cancelled')),
 proposed_by text NOT NULL DEFAULT 'ai',
 reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 reviewed_at timestamptz,
 executed_at timestamptz,
 execution_result jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);


insert into public.service_catalogue(service_key,name,description,family,owner_product_key,billable,provisioning_mode,status)
values ('omniqora.intelligence-runtime','Intelligence Runtime','Reviewed, budgeted job admission','ai','omniqora',true,'manual','beta')
on conflict do nothing;
insert into public.service_dependencies(service_key,depends_on_service_key) values ('omniqora.intelligence-runtime','omniqora.ai') on conflict do nothing;
insert into public.product_services(product_key,service_key,default_enabled,required)
 values('omniqora','omniqora.intelligence-runtime',false,false) on conflict do nothing;
do $$ declare t text; begin
 foreach t in array array['intelligence_jobs','ai_use_cases','ai_agent_runs','ai_agent_steps','ai_action_proposals'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 execute format('create policy factory_read on public.%I for select to authenticated using(public.is_tenant_member(tenant_id,auth.uid()))',t);
 end loop;
end $$;
grant select(id,tenant_id,product_key,profile,status,initiated_by,current_step,max_steps,created_at,updated_at,completed_at) on public.ai_agent_runs to authenticated;
grant select(run_id,tenant_id,step_no,step_type,status,created_at) on public.ai_agent_steps to authenticated;
grant select(id,tenant_id,product_key,status,subject_type,subject_id,attempts,started_at,completed_at,updated_at,created_at) on public.intelligence_jobs to authenticated;
-- 20261012180000_mcp_budgeted_ai_factory_v2.sql
-- Omniqora AI Factory phase 2: approved-setup MCP requests and atomic
-- budgeted agent job creation. An MCP shortlist is NOT a usable connection.
-- All model prices require independently reviewed provider evidence.

CREATE TABLE public.mcp_setup_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE RESTRICT,
 registry_name text NOT NULL CHECK(length(registry_name) BETWEEN 3 AND 160 AND registry_name ~ '^[A-Za-z0-9._/-]+$'),
 registry_version text NOT NULL CHECK(length(registry_version) BETWEEN 1 AND 80),
 reason text NOT NULL CHECK(length(reason) BETWEEN 10 AND 500),
 status text NOT NULL DEFAULT 'requested' CHECK(status IN('requested','shortlisted','rejected','revoked')),
 requested_by uuid NOT NULL REFERENCES auth.users(id),
 reviewed_by uuid REFERENCES auth.users(id),
 review_note text,
 reviewed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,product_key,registry_name,registry_version)
);
CREATE INDEX mcp_setup_requests_admin_idx ON public.mcp_setup_requests(status,created_at DESC);

CREATE TABLE public.ai_reviewed_model_rates (
 provider_key text NOT NULL REFERENCES public.provider_catalogue(provider_key),
 model_key text NOT NULL,
 rate_version text NOT NULL,
 currency text NOT NULL CHECK(currency ~ '^(GBP|EUR|USD)$'),
 input_minor_per_million bigint NOT NULL CHECK(input_minor_per_million>=0),
 cached_input_minor_per_million bigint CHECK(cached_input_minor_per_million>=0),
 output_minor_per_million bigint NOT NULL CHECK(output_minor_per_million>=0),
 minimum_risk_grade text NOT NULL CHECK(minimum_risk_grade IN('standard','sensitive','regulated')),
 supported_regions text[] NOT NULL DEFAULT '{}',
 evaluation_passed boolean NOT NULL DEFAULT false,
 evidence_url text NOT NULL CHECK(evidence_url ~ '^https://' AND length(evidence_url)<=700),
 verified_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','approved','revoked')),
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 PRIMARY KEY(provider_key,model_key,rate_version,currency)
);
CREATE INDEX ai_reviewed_rates_selection_idx ON public.ai_reviewed_model_rates(provider_key,model_key,currency,status,verified_at DESC);

CREATE TABLE public.ai_spend_budgets (
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key),
 period_month date NOT NULL,
 currency text NOT NULL CHECK(currency ~ '^(GBP|EUR|USD)$'),
 limit_minor bigint NOT NULL CHECK(limit_minor>=0 AND limit_minor<=1000000000),
 reserved_minor bigint NOT NULL DEFAULT 0 CHECK(reserved_minor>=0),
 spent_minor bigint NOT NULL DEFAULT 0 CHECK(spent_minor>=0),
 updated_by uuid REFERENCES auth.users(id),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,product_key,period_month,currency)
);

CREATE TABLE public.ai_budgeted_run_reservations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key),
 run_id uuid NOT NULL UNIQUE REFERENCES public.ai_agent_runs(id) ON DELETE RESTRICT,
 use_case_id uuid NOT NULL REFERENCES public.ai_use_cases(id) ON DELETE RESTRICT,
 period_month date NOT NULL,
 currency text NOT NULL CHECK(currency ~ '^(GBP|EUR|USD)$'),
 reserved_minor bigint NOT NULL CHECK(reserved_minor>0),
 actual_minor bigint,
 provider_key text NOT NULL,
 model_key text NOT NULL,
 rate_version text NOT NULL,
 idempotency_key uuid NOT NULL,
 request_hash text NOT NULL,
 status text NOT NULL DEFAULT 'reserved' CHECK(status IN('reserved','settled','released','overage')),
 provider_receipt_ref text,
 created_at timestamptz NOT NULL DEFAULT now(),
 settled_at timestamptz,
 UNIQUE(tenant_id,product_key,idempotency_key),
 FOREIGN KEY (tenant_id,product_key,period_month,currency)
  REFERENCES public.ai_spend_budgets(tenant_id,product_key,period_month,currency)
);
CREATE INDEX ai_budgeted_reservation_scope_idx ON public.ai_budgeted_run_reservations(tenant_id,product_key,period_month,status);

-- Browser roles can READ scoped metadata but cannot forge verification, reviews,
-- tariff approvals, budget reservations or actual spend receipts.
DO $$ DECLARE tab text; BEGIN
 FOREACH tab IN ARRAY ARRAY['mcp_setup_requests','ai_reviewed_model_rates','ai_spend_budgets','ai_budgeted_run_reservations'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',tab);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',tab);
  EXECUTE format('GRANT ALL ON public.%I TO service_role',tab);
 END LOOP;
END $$;

GRANT SELECT ON public.mcp_setup_requests,public.ai_spend_budgets,public.ai_budgeted_run_reservations TO authenticated;
GRANT SELECT ON public.ai_reviewed_model_rates TO authenticated;

CREATE POLICY "mcp request scoped read" ON public.mcp_setup_requests
 FOR SELECT TO authenticated USING (
  public.is_platform_admin(auth.uid()) OR EXISTS(
   SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=mcp_setup_requests.tenant_id
    AND m.user_id=auth.uid() AND m.role IN ('owner','admin'))
 );
CREATE POLICY "ai reviewed price read" ON public.ai_reviewed_model_rates
 FOR SELECT TO authenticated USING(status='approved');
CREATE POLICY "ai budget scoped read" ON public.ai_spend_budgets
 FOR SELECT TO authenticated USING(public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid()));
CREATE POLICY "ai reservation scoped read" ON public.ai_budgeted_run_reservations
 FOR SELECT TO authenticated USING(public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid()));

CREATE OR REPLACE FUNCTION public.request_mcp_setup(
 _tenant uuid,_product text,_name text,_version text,_reason text
) RETURNS public.mcp_setup_requests
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rec public.mcp_setup_requests;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 IF NOT(public.is_platform_admin(auth.uid()) OR EXISTS(
  SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=_tenant AND m.user_id=auth.uid()
    AND m.role IN('owner','admin'))) THEN RAISE EXCEPTION 'Tenant administrator required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.tenant_products p WHERE p.tenant_id=_tenant
    AND p.product_key=_product AND p.status='active') THEN
  RAISE EXCEPTION 'An active tenant product is required';
 END IF;
 IF _name IS NULL OR length(_name) NOT BETWEEN 3 AND 160 OR _name !~ '^[A-Za-z0-9._/-]+$'
   OR _version IS NULL OR length(_version) NOT BETWEEN 1 AND 80
   OR _reason IS NULL OR length(trim(_reason)) NOT BETWEEN 10 AND 500 THEN
  RAISE EXCEPTION 'Invalid MCP setup request';
 END IF;
 INSERT INTO public.mcp_setup_requests(tenant_id,product_key,registry_name,registry_version,reason,requested_by)
 VALUES(_tenant,_product,_name,_version,trim(_reason),auth.uid())
 ON CONFLICT(tenant_id,product_key,registry_name,registry_version) DO NOTHING
 RETURNING * INTO rec;
 IF rec.id IS NULL THEN
  SELECT * INTO STRICT rec FROM public.mcp_setup_requests
    WHERE tenant_id=_tenant AND product_key=_product AND registry_name=_name AND registry_version=_version;
 END IF;
 RETURN rec;
END $$;

CREATE OR REPLACE FUNCTION public.review_mcp_setup(
 _request uuid,_decision text,_note text
) RETURNS public.mcp_setup_requests
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rec public.mcp_setup_requests;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_platform_admin(auth.uid()) THEN
  RAISE EXCEPTION 'Platform approval required'; END IF;
 IF _decision NOT IN('shortlisted','rejected','revoked') OR
  _note IS NULL OR length(trim(_note)) NOT BETWEEN 16 AND 1500 THEN
  RAISE EXCEPTION 'Reviewed decision and evidence note required'; END IF;
 SELECT * INTO STRICT rec FROM public.mcp_setup_requests WHERE id=_request FOR UPDATE;
 IF rec.requested_by=auth.uid() THEN RAISE EXCEPTION 'Independent reviewer required'; END IF;
 IF rec.status NOT IN('requested','shortlisted') THEN RAISE EXCEPTION 'MCP request is closed'; END IF;
 UPDATE public.mcp_setup_requests
  SET status=_decision,review_note=trim(_note),reviewed_by=auth.uid(),reviewed_at=now()
  WHERE id=_request RETURNING * INTO rec;
 -- shortlisted = eligible for secure OAuth/credential setup; never 'connected'
 RETURN rec;
END $$;

CREATE OR REPLACE FUNCTION public.configure_ai_spend_budget(
 _tenant uuid,_product text,_currency text,_limit bigint
) RETURNS public.ai_spend_budgets
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE month_start date; rec public.ai_spend_budgets;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 IF NOT(public.is_platform_admin(auth.uid()) OR EXISTS(
  SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=_tenant AND m.user_id=auth.uid()
    AND m.role IN('owner','admin'))) THEN RAISE EXCEPTION 'Tenant administrator required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.tenant_products WHERE tenant_id=_tenant AND product_key=_product AND status='active') THEN
  RAISE EXCEPTION 'An active tenant product is required'; END IF;
 IF _currency NOT IN('GBP','USD','EUR') OR _limit IS NULL OR _limit<0 OR _limit>1000000000 THEN
  RAISE EXCEPTION 'Invalid AI spend limit'; END IF;
 month_start:=date_trunc('month',now() AT TIME ZONE 'UTC')::date;
 INSERT INTO public.ai_spend_budgets(tenant_id,product_key,period_month,currency,limit_minor,updated_by)
 VALUES(_tenant,_product,month_start,_currency,_limit,auth.uid())
 ON CONFLICT DO NOTHING;
 SELECT * INTO STRICT rec FROM public.ai_spend_budgets
 WHERE tenant_id=_tenant AND product_key=_product AND period_month=month_start AND currency=_currency FOR UPDATE;
 IF _limit<rec.reserved_minor+rec.spent_minor THEN
  RAISE EXCEPTION 'Limit cannot fall below reserved and incurred charges'; END IF;
 UPDATE public.ai_spend_budgets SET limit_minor=_limit,updated_by=auth.uid(),updated_at=now()
 WHERE tenant_id=_tenant AND product_key=_product AND period_month=month_start AND currency=_currency RETURNING * INTO rec;
 RETURN rec;
END $$;

-- Atomic budget reservation, AI run creation and queue insertion. Every failure
-- rolls back all three. Does NOT itself execute an AI model or MCP tool.
CREATE OR REPLACE FUNCTION public.queue_budgeted_ai_agent(
 _tenant uuid,_product text,_use_case uuid,_profile text,_goal text,
 _provider text,_model text,_currency text,_input_tokens bigint,
 _cached_tokens bigint,_output_tokens bigint,_tool_ceiling bigint,
 _max_steps integer,_idempotency uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 member_role text; uc public.ai_use_cases; tariff public.ai_reviewed_model_rates;
 account public.ai_spend_budgets; existing public.ai_budgeted_run_reservations;
 new_run uuid; new_job uuid; new_reservation uuid; estimate bigint; h text; month_start date;
 risk_required integer; risk_supported integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 SELECT role INTO member_role FROM public.tenant_members WHERE tenant_id=_tenant AND user_id=auth.uid();
 IF COALESCE(member_role,'') NOT IN('owner','admin','agent') AND NOT public.is_platform_admin(auth.uid()) THEN
  RAISE EXCEPTION 'Tenant agent access required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.tenant_products WHERE tenant_id=_tenant AND product_key=_product AND status='active') THEN
  RAISE EXCEPTION 'Active tenant SaaS required'; END IF;
 IF NOT public.has_tenant_entitlement(_tenant,'omniqora.intelligence-runtime') THEN
  RAISE EXCEPTION 'AI runtime entitlement required'; END IF;
 IF _currency NOT IN('GBP','USD','EUR') OR _idempotency IS NULL OR
    _goal IS NULL OR length(trim(_goal)) NOT BETWEEN 4 AND 5000 OR
    _profile NOT IN('discovery','finance','technical','compliance','product','transaction','accounting','tax','operations') OR
    _max_steps NOT BETWEEN 1 AND 32 OR
    _input_tokens IS NULL OR _input_tokens NOT BETWEEN 0 AND 10000000 OR
    _cached_tokens IS NULL OR _cached_tokens<0 OR _cached_tokens>_input_tokens OR
    _output_tokens IS NULL OR _output_tokens NOT BETWEEN 0 AND 10000000 OR
    _tool_ceiling IS NULL OR _tool_ceiling NOT BETWEEN 0 AND 100000000 THEN
  RAISE EXCEPTION 'Invalid bounded AI budget request';
 END IF;
 SELECT * INTO STRICT uc FROM public.ai_use_cases
  WHERE id=_use_case AND tenant_id=_tenant AND product_key=_product;
 IF uc.status NOT IN('approved','pilot') OR uc.approved_by IS NULL THEN
  RAISE EXCEPTION 'Independently approved AI use case required'; END IF;
 IF COALESCE(uc.provider_route->>'factoryBlueprint','')='' THEN
  RAISE EXCEPTION 'Use the approved agent factory blueprint'; END IF;
 IF EXISTS(SELECT 1 FROM public.ai_use_cases WHERE id=_use_case AND owner_user_id=approved_by) THEN
  RAISE EXCEPTION 'Independent AI use-case approval required'; END IF;
 h:=md5(concat_ws('|',_use_case::text,_profile,trim(_goal),_provider,_model,_currency,
                  _input_tokens::text,_cached_tokens::text,_output_tokens::text,_tool_ceiling::text,_max_steps::text));
 SELECT * INTO existing FROM public.ai_budgeted_run_reservations
  WHERE tenant_id=_tenant AND product_key=_product AND idempotency_key=_idempotency;
 IF existing.id IS NOT NULL THEN
  IF existing.request_hash<>h THEN RAISE EXCEPTION 'Idempotency payload changed'; END IF;
  RETURN jsonb_build_object('runId',existing.run_id,'reservationId',existing.id,'reservedMinor',existing.reserved_minor,
   'currency',existing.currency,'status',existing.status,'alreadyExists',true);
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.provider_bindings b WHERE b.tenant_id=_tenant AND b.product_key=_product
  AND b.provider_key=_provider AND b.environment='production' AND b.status='active'
  AND b.last_verified_at>=now()-interval '24 hours') THEN
  RAISE EXCEPTION 'Fresh production provider verification required'; END IF;
 SELECT * INTO tariff FROM public.ai_reviewed_model_rates WHERE provider_key=_provider
  AND model_key=_model AND currency=_currency AND status='approved' AND evaluation_passed
  AND verified_at<=now() AND verified_at>=now()-interval '30 days'
  ORDER BY verified_at DESC,rate_version DESC LIMIT 1;
 IF tariff.rate_version IS NULL THEN RAISE EXCEPTION 'No current evaluated model price'; END IF;
 IF COALESCE(array_length(tariff.supported_regions,1),0)>0 AND NOT
  ((SELECT country_code FROM public.tenants WHERE id=_tenant)=ANY(tariff.supported_regions)) THEN
  RAISE EXCEPTION 'Model not approved for tenant country'; END IF;
 risk_required:=CASE WHEN uc.risk_level='high' THEN 3 WHEN uc.risk_level='review' THEN 2 ELSE 1 END;
 risk_supported:=CASE tariff.minimum_risk_grade WHEN 'regulated' THEN 3 WHEN 'sensitive' THEN 2 ELSE 1 END;
 IF risk_supported<risk_required THEN RAISE EXCEPTION 'Model risk rating insufficient'; END IF;
 estimate:=ceil((_input_tokens-_cached_tokens)::numeric*tariff.input_minor_per_million/1000000)::bigint
  +ceil(_cached_tokens::numeric*COALESCE(tariff.cached_input_minor_per_million,tariff.input_minor_per_million)/1000000)::bigint
  +ceil(_output_tokens::numeric*tariff.output_minor_per_million/1000000)::bigint+_tool_ceiling;
 IF estimate<=0 THEN RAISE EXCEPTION 'A positive verified reservation is required'; END IF;
 IF estimate>100000000 THEN RAISE EXCEPTION 'Maximum AI run charge ceiling exceeded'; END IF;
 month_start:=date_trunc('month',now() AT TIME ZONE 'UTC')::date;
 SELECT * INTO account FROM public.ai_spend_budgets
  WHERE tenant_id=_tenant AND product_key=_product AND period_month=month_start AND currency=_currency FOR UPDATE;
 IF account.tenant_id IS NULL THEN RAISE EXCEPTION 'No monthly AI budget has been approved'; END IF;
 IF account.spent_minor+account.reserved_minor+estimate>account.limit_minor THEN
  RAISE EXCEPTION 'AI monthly budget exceeded'; END IF;
 IF uc.monthly_budget_minor IS NOT NULL AND
  (SELECT COALESCE(sum(CASE WHEN status='reserved' THEN reserved_minor ELSE COALESCE(actual_minor,0) END),0)
   FROM public.ai_budgeted_run_reservations WHERE tenant_id=_tenant AND product_key=_product
    AND use_case_id=_use_case AND period_month=month_start AND status<>'released')+estimate>uc.monthly_budget_minor THEN
  RAISE EXCEPTION 'AI use-case monthly budget exceeded'; END IF;
 UPDATE public.ai_spend_budgets SET reserved_minor=reserved_minor+estimate,updated_at=now()
  WHERE tenant_id=_tenant AND product_key=_product AND period_month=month_start AND currency=_currency;
 INSERT INTO public.ai_agent_runs(tenant_id,product_key,use_case_id,profile,goal,
  status,max_steps,provider_key,model,input_version,initiated_by)
 VALUES(_tenant,_product,_use_case,_profile,trim(_goal),'queued',_max_steps,_provider,_model,
        'factory-budget-v1',auth.uid()) RETURNING id INTO new_run;
 INSERT INTO public.ai_budgeted_run_reservations
  (tenant_id,product_key,run_id,use_case_id,period_month,currency,reserved_minor,provider_key,
   model_key,rate_version,idempotency_key,request_hash)
 VALUES(_tenant,_product,new_run,_use_case,month_start,_currency,estimate,_provider,_model,
  tariff.rate_version,_idempotency,h) RETURNING id INTO new_reservation;
 INSERT INTO public.intelligence_jobs(tenant_id,product_key,job_type,subject_type,subject_id,
  priority,status,input,requirements)
 VALUES(_tenant,_product,'agent.run','ai_agent_run',new_run::text,'normal','queued',
  jsonb_build_object('runId',new_run,'profile',_profile,'goal',trim(_goal),'maxSteps',_max_steps,
   'providerKey',_provider,'model',_model),
  jsonb_build_object('budgetReservationId',new_reservation,'rateVersion',tariff.rate_version,
   'reservedMinor',estimate,'currency',_currency,'allowUnverifiedMcp',false,
   'allowedTools',uc.allowed_tools,'approvalForWrites',true,'sourcePermissionsRequired',true))
 RETURNING id INTO new_job;
 RETURN jsonb_build_object('runId',new_run,'jobId',new_job,'reservationId',new_reservation,
  'reservedMinor',estimate,'currency',_currency,'status','queued','alreadyExists',false);
END $$;

-- Only the trusted server worker/service role may settle actual charge receipts.
-- An over-budget provider charge remains visible as 'overage', rather than
-- silently pretending the approved reservation was sufficient.
CREATE OR REPLACE FUNCTION public.settle_budgeted_ai_agent(
 _run uuid,_actual_minor bigint,_receipt_ref text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE res public.ai_budgeted_run_reservations;spent bigint;new_status text;
BEGIN
 IF _actual_minor IS NULL OR _actual_minor<0 OR _actual_minor>1000000000 OR
    _receipt_ref IS NULL OR length(trim(_receipt_ref)) NOT BETWEEN 6 AND 200 THEN
  RAISE EXCEPTION 'Invalid model provider billing receipt'; END IF;
 SELECT * INTO STRICT res FROM public.ai_budgeted_run_reservations WHERE run_id=_run FOR UPDATE;
 IF res.status<>'reserved' THEN
  IF res.provider_receipt_ref=_receipt_ref AND res.actual_minor=_actual_minor THEN
   RETURN jsonb_build_object('runId',_run,'status',res.status,'actualMinor',res.actual_minor,'alreadyExists',true);
  END IF;
  RAISE EXCEPTION 'Reservation was already reconciled';
 END IF;
 PERFORM 1 FROM public.ai_spend_budgets WHERE tenant_id=res.tenant_id AND product_key=res.product_key
  AND period_month=res.period_month AND currency=res.currency FOR UPDATE;
 new_status:=CASE WHEN _actual_minor>res.reserved_minor THEN 'overage' ELSE 'settled' END;
 UPDATE public.ai_budgeted_run_reservations
  SET actual_minor=_actual_minor,status=new_status,provider_receipt_ref=trim(_receipt_ref),settled_at=now()
  WHERE id=res.id;
 UPDATE public.ai_spend_budgets
  SET reserved_minor=reserved_minor-res.reserved_minor,spent_minor=spent_minor+_actual_minor,updated_at=now()
  WHERE tenant_id=res.tenant_id AND product_key=res.product_key AND period_month=res.period_month AND currency=res.currency;
 RETURN jsonb_build_object('runId',_run,'status',new_status,'actualMinor',_actual_minor,'alreadyExists',false);
END $$;

-- Cancel only work that has not started; processing or billed work cannot
-- free an unspent reservation without a worker-side usage receipt.
CREATE OR REPLACE FUNCTION public.cancel_budgeted_ai_agent(
 _tenant uuid,_run uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $budget_cancel$
DECLARE res public.ai_budgeted_run_reservations;
  item public.ai_agent_runs;
  job public.intelligence_jobs;
  role_name text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 SELECT * INTO STRICT res FROM public.ai_budgeted_run_reservations
  WHERE tenant_id=_tenant AND run_id=_run FOR UPDATE;
 SELECT * INTO STRICT item FROM public.ai_agent_runs
  WHERE tenant_id=_tenant AND id=_run FOR UPDATE;
 SELECT role INTO role_name FROM public.tenant_members WHERE tenant_id=_tenant AND user_id=auth.uid();
 IF item.initiated_by IS DISTINCT FROM auth.uid() AND COALESCE(role_name,'') NOT IN('owner','admin')
    AND NOT public.is_platform_admin(auth.uid()) THEN
  RAISE EXCEPTION 'Agent task cancellation not permitted'; END IF;
 IF res.status='released' AND item.status='cancelled' THEN
  RETURN jsonb_build_object('runId',_run,'releasedMinor',0,'alreadyCancelled',true); END IF;
 IF res.status<>'reserved' OR item.status<>'queued' OR
  EXISTS(SELECT 1 FROM public.ai_agent_steps WHERE run_id=_run) THEN
  RAISE EXCEPTION 'Agent has started or has incurred charges; request worker-side cancellation'; END IF;
 SELECT * INTO STRICT job FROM public.intelligence_jobs
  WHERE tenant_id=_tenant AND product_key=res.product_key AND subject_type='ai_agent_run'
   AND subject_id=_run::text FOR UPDATE;
 IF job.status<>'queued' THEN RAISE EXCEPTION 'Job is no longer safely cancellable'; END IF;
 PERFORM 1 FROM public.ai_spend_budgets WHERE tenant_id=res.tenant_id AND product_key=res.product_key
  AND period_month=res.period_month AND currency=res.currency FOR UPDATE;
 UPDATE public.intelligence_jobs SET status='cancelled',updated_at=now(),completed_at=now()
  WHERE id=job.id;
 UPDATE public.ai_agent_runs SET status='cancelled',updated_at=now(),completed_at=now()
  WHERE id=_run;
 UPDATE public.ai_budgeted_run_reservations SET status='released',settled_at=now(),actual_minor=0
  WHERE id=res.id;
 UPDATE public.ai_spend_budgets SET reserved_minor=reserved_minor-res.reserved_minor,updated_at=now()
  WHERE tenant_id=res.tenant_id AND product_key=res.product_key AND period_month=res.period_month AND currency=res.currency;
 RETURN jsonb_build_object('runId',_run,'releasedMinor',res.reserved_minor,'alreadyCancelled',false);
END $budget_cancel$;

REVOKE ALL ON FUNCTION public.request_mcp_setup(uuid,text,text,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.review_mcp_setup(uuid,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.configure_ai_spend_budget(uuid,text,text,bigint) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.queue_budgeted_ai_agent(uuid,text,uuid,text,text,text,text,text,bigint,bigint,bigint,bigint,integer,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.settle_budgeted_ai_agent(uuid,bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.request_mcp_setup(uuid,text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_mcp_setup(uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.configure_ai_spend_budget(uuid,text,text,bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.queue_budgeted_ai_agent(uuid,text,uuid,text,text,text,text,text,bigint,bigint,bigint,bigint,integer,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.settle_budgeted_ai_agent(uuid,bigint,text) TO service_role;
REVOKE ALL ON FUNCTION public.cancel_budgeted_ai_agent(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.cancel_budgeted_ai_agent(uuid,uuid) TO authenticated;

-- 20261018110000_ai_workforce_phase3.sql
-- Omniqora AI Workforce Phase 3: governed employee configurations only.
-- Deliberately no model calls, live MCP/OAuth links, executable schedules, or new run ledger.

INSERT INTO public.service_catalogue
 (service_key,name,description,family,owner_product_key,billable,provisioning_mode,status,metadata)
VALUES
 ('omniqora.ai-workforce','Omniqora AI Workforce',
  'Tenant-scoped AI employee configuration and independent review; execution not enabled.',
  'ai','omniqora',true,'manual','beta',
  '{"release":"phase3","executionEnabled":false,"triggersEnabled":false}'::jsonb)
ON CONFLICT(service_key) DO NOTHING;

INSERT INTO public.product_services(product_key,service_key,default_enabled,required,metadata)
VALUES ('omniqora','omniqora.ai-workforce',false,false,'{"executionEnabled":false}'::jsonb)
ON CONFLICT(product_key,service_key) DO NOTHING;

CREATE TABLE public.ai_employees (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL,
 product_key text NOT NULL,
 blueprint_key text NOT NULL CHECK (blueprint_key ~ '^[a-z0-9][a-z0-9._-]{2,119}$'),
 display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 3 AND 120),
 role_title text NOT NULL CHECK (length(btrim(role_title)) BETWEEN 3 AND 120),
 status text NOT NULL DEFAULT 'draft'
   CHECK(status IN ('draft','pending_review','approved_configuration','paused','retired')),
 profile jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(profile)='object'),
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 created_by uuid NOT NULL REFERENCES auth.users(id),
 last_edited_by uuid NOT NULL REFERENCES auth.users(id),
 reviewed_by uuid REFERENCES auth.users(id),
 reviewed_at timestamptz,
 review_note text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (tenant_id,product_key)
   REFERENCES public.tenant_products(tenant_id,product_key) ON DELETE CASCADE,
 UNIQUE(id,tenant_id,product_key)
);
CREATE INDEX ai_employees_scope_idx ON public.ai_employees(tenant_id,product_key,updated_at DESC);

CREATE TABLE public.ai_employee_revisions (
 employee_id uuid NOT NULL,
 tenant_id uuid NOT NULL,
 product_key text NOT NULL,
 revision integer NOT NULL CHECK(revision>0),
 profile jsonb NOT NULL,
 created_by uuid NOT NULL REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(employee_id,revision),
 FOREIGN KEY (employee_id,tenant_id,product_key)
   REFERENCES public.ai_employees(id,tenant_id,product_key) ON DELETE CASCADE
);
CREATE INDEX ai_employee_revisions_scope_idx ON public.ai_employee_revisions(tenant_id,product_key,employee_id,revision DESC);

CREATE TABLE public.ai_employee_audit_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 employee_id uuid NOT NULL,
 tenant_id uuid NOT NULL,
 product_key text NOT NULL,
 event_key text NOT NULL CHECK(event_key IN
  ('created','profile_saved','review_requested','approved_configuration','returned_for_edit',
   'paused','resumed','retired','preview_created')),
 actor_id uuid NOT NULL REFERENCES auth.users(id),
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 note text CHECK(note IS NULL OR length(note)<=1000),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (employee_id,tenant_id,product_key)
   REFERENCES public.ai_employees(id,tenant_id,product_key) ON DELETE CASCADE
);
CREATE INDEX ai_employee_events_scope_idx ON public.ai_employee_audit_events(tenant_id,product_key,employee_id,created_at DESC);

CREATE TABLE public.ai_employee_previews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 employee_id uuid NOT NULL,
 tenant_id uuid NOT NULL,
 product_key text NOT NULL,
 revision integer NOT NULL CHECK(revision>0),
 result jsonb NOT NULL CHECK(jsonb_typeof(result)='object'),
 created_by uuid NOT NULL REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (employee_id,tenant_id,product_key)
   REFERENCES public.ai_employees(id,tenant_id,product_key) ON DELETE CASCADE
);
CREATE INDEX ai_employee_previews_scope_idx ON public.ai_employee_previews(tenant_id,product_key,employee_id,created_at DESC);

-- New references on the canonical run ledger, never a competing execution ledger.
-- No Phase 3 path creates a model job or populates this field.
ALTER TABLE public.ai_agent_runs ADD COLUMN IF NOT EXISTS ai_employee_id uuid;
DO $constraint$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='ai_agent_runs_employee_scope_fk') THEN
  ALTER TABLE public.ai_agent_runs ADD CONSTRAINT ai_agent_runs_employee_scope_fk
   FOREIGN KEY (ai_employee_id,tenant_id,product_key)
   REFERENCES public.ai_employees(id,tenant_id,product_key) ON DELETE SET NULL (ai_employee_id);
 END IF;
END $constraint$;
CREATE INDEX IF NOT EXISTS ai_agent_runs_employee_idx
 ON public.ai_agent_runs(tenant_id,product_key,ai_employee_id,created_at DESC)
 WHERE ai_employee_id IS NOT NULL;

-- Configuration is visible only to tenant owners/admins (not general users/agents).
-- Authenticated users have SELECT only; ALL state changes go through checked RPCs.
DO $security$
DECLARE tab text;
BEGIN
 FOREACH tab IN ARRAY ARRAY['ai_employees','ai_employee_revisions',
                             'ai_employee_audit_events','ai_employee_previews'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',tab);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',tab);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',tab);
  EXECUTE format('GRANT ALL ON public.%I TO service_role',tab);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated',tab);
  EXECUTE format($p$CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (
    public.is_platform_admin(auth.uid()) OR EXISTS(
      SELECT 1 FROM public.tenant_members m
      WHERE m.tenant_id=%I.tenant_id AND m.user_id=auth.uid()
        AND m.role IN ('owner','admin'))
  )$p$,'ai workforce admin read '||tab,tab,tab);
 END LOOP;
END $security$;

-- Fail-closed, server-derived tenant/product/role/entitlement guard.
-- Exposed to no browser caller, used only by SECURITY DEFINER mutations.
CREATE FUNCTION public.ai_workforce_require_admin(_tenant uuid,_product text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $guard$
DECLARE member_role text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 SELECT m.role::text INTO member_role FROM public.tenant_members m
 WHERE m.tenant_id=_tenant AND m.user_id=auth.uid();
 IF COALESCE(member_role,'') NOT IN ('owner','admin')
   AND NOT public.is_platform_admin(auth.uid()) THEN
  RAISE EXCEPTION 'AI Workforce tenant administrator required';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.tenant_products p WHERE p.tenant_id=_tenant
     AND p.product_key=_product AND p.status='active') THEN
  RAISE EXCEPTION 'Active tenant product required';
 END IF;
 IF NOT public.has_tenant_entitlement(_tenant,'omniqora.ai-workforce') THEN
  RAISE EXCEPTION 'AI Workforce entitlement required';
 END IF;
END $guard$;

CREATE FUNCTION public.create_ai_employee_draft(
 _tenant uuid,_product text,_blueprint text,_name text,_role text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $create$
DECLARE result uuid;
BEGIN
 PERFORM public.ai_workforce_require_admin(_tenant,_product);
 IF _blueprint IS NULL OR _blueprint !~ '^[a-z0-9][a-z0-9._-]{2,119}$'
   OR length(btrim(COALESCE(_name,''))) NOT BETWEEN 3 AND 120
   OR length(btrim(COALESCE(_role,''))) NOT BETWEEN 3 AND 120 THEN
  RAISE EXCEPTION 'Invalid AI employee draft';
 END IF;
 INSERT INTO public.ai_employees
  (tenant_id,product_key,blueprint_key,display_name,role_title,created_by,last_edited_by)
 VALUES (_tenant,_product,_blueprint,btrim(_name),btrim(_role),auth.uid(),auth.uid())
 RETURNING id INTO result;
 INSERT INTO public.ai_employee_audit_events
  (employee_id,tenant_id,product_key,event_key,actor_id)
 VALUES (result,_tenant,_product,'created',auth.uid());
 RETURN result;
END $create$;

-- Store only versioned requests for capabilities and schedules.
-- Their existence NEVER grants a tool, installs an MCP server or enables a trigger.
CREATE FUNCTION public.save_ai_employee_profile(
 _tenant uuid,_product text,_employee uuid,_name text,_role text,_profile jsonb)
RETURNS public.ai_employees
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $save$
DECLARE e public.ai_employees; ret public.ai_employees;
 p jsonb; elem jsonb; k text; trigger_type text; trigger_value text;
BEGIN
 PERFORM public.ai_workforce_require_admin(_tenant,_product);
 SELECT * INTO STRICT e FROM public.ai_employees
 WHERE id=_employee AND tenant_id=_tenant AND product_key=_product FOR UPDATE;
 IF e.status='retired' THEN RAISE EXCEPTION 'Retired AI employees cannot be edited'; END IF;
 IF length(btrim(COALESCE(_name,''))) NOT BETWEEN 3 AND 120 OR
    length(btrim(COALESCE(_role,''))) NOT BETWEEN 3 AND 120 THEN
  RAISE EXCEPTION 'Invalid AI employee name or role';
 END IF;
 IF _profile IS NULL OR jsonb_typeof(_profile)<>'object' OR
    length(_profile::text)>30000 THEN
  RAISE EXCEPTION 'Invalid AI employee profile';
 END IF;
 IF jsonb_typeof(_profile->'goal') IS DISTINCT FROM 'string'
    OR length(btrim(_profile->>'goal')) NOT BETWEEN 10 AND 1500
    OR jsonb_typeof(_profile->'businessContext') IS DISTINCT FROM 'string'
    OR length(_profile->>'businessContext')>6000
    OR jsonb_typeof(_profile->'instructions') IS DISTINCT FROM 'string'
    OR length(_profile->>'instructions')>6000 THEN
  RAISE EXCEPTION 'Invalid employee goal, context or instructions';
 END IF;
 FOREACH k IN ARRAY ARRAY['tasks','sopRefs','capabilities'] LOOP
  IF jsonb_typeof(_profile->k) IS DISTINCT FROM 'array' THEN
   RAISE EXCEPTION 'Invalid AI employee profile list: %',k;
  END IF;
 END LOOP;
 IF jsonb_array_length(_profile->'tasks') NOT BETWEEN 1 AND 20 OR
    jsonb_array_length(_profile->'sopRefs')>20 OR
    jsonb_array_length(_profile->'capabilities')>30 THEN
  RAISE EXCEPTION 'AI employee profile item limit exceeded';
 END IF;
 FOR elem IN SELECT value FROM jsonb_array_elements(_profile->'tasks') LOOP
  IF jsonb_typeof(elem)<>'string' OR length(btrim(elem #>> '{}')) NOT BETWEEN 4 AND 350 THEN
   RAISE EXCEPTION 'Invalid AI employee task';
  END IF;
 END LOOP;
 FOR elem IN SELECT value FROM jsonb_array_elements(_profile->'sopRefs') LOOP
  IF jsonb_typeof(elem)<>'string' OR length(elem #>> '{}') NOT BETWEEN 3 AND 300 THEN
   RAISE EXCEPTION 'Invalid SOP reference';
  END IF;
 END LOOP;
 FOR elem IN SELECT value FROM jsonb_array_elements(_profile->'capabilities') LOOP
  IF jsonb_typeof(elem)<>'string' OR (elem #>> '{}') !~ '^[a-z0-9][a-z0-9._-]{1,99}$' THEN
   RAISE EXCEPTION 'Invalid requested capability';
  END IF;
 END LOOP;
 IF jsonb_typeof(_profile->'trigger') IS DISTINCT FROM 'object' THEN
  RAISE EXCEPTION 'Invalid proposed trigger';
 END IF;
 trigger_type:=_profile->'trigger'->>'type';
 trigger_value:=COALESCE(_profile->'trigger'->>'value','');
 IF trigger_type IS NULL OR trigger_type NOT IN ('manual','daily','weekly','event') OR length(trigger_value)>120 THEN
  RAISE EXCEPTION 'Unsupported proposed trigger';
 END IF;
 IF trigger_type='event' AND trigger_value !~ '^[a-z0-9][a-z0-9._-]{2,119}$' THEN
  RAISE EXCEPTION 'Invalid event trigger key';
 END IF;
 -- Reject attempts to smuggle arbitrary new keys or an enabled action in JSON.
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(_profile) AS keys(field_name)
   WHERE field_name NOT IN('goal','tasks','businessContext','instructions',
                    'sopRefs','capabilities','trigger')) THEN
  RAISE EXCEPTION 'Unsupported AI employee profile field';
 END IF;
 p:=jsonb_build_object(
  'goal',btrim(_profile->>'goal'),
  'tasks',_profile->'tasks',
  'businessContext',_profile->>'businessContext',
  'instructions',_profile->>'instructions',
  'sopRefs',_profile->'sopRefs',
  'capabilities',_profile->'capabilities',
  'trigger',jsonb_build_object('type',trigger_type,'value',trigger_value,'enabled',false)
 );
 UPDATE public.ai_employees
 SET display_name=btrim(_name),role_title=btrim(_role),profile=p,
  revision=e.revision+1,status='draft',reviewed_by=NULL,reviewed_at=NULL,
  review_note=NULL,last_edited_by=auth.uid(),updated_at=now()
 WHERE id=e.id RETURNING * INTO ret;
 INSERT INTO public.ai_employee_revisions(employee_id,tenant_id,product_key,revision,profile,created_by)
 VALUES (ret.id,_tenant,_product,ret.revision,p,auth.uid());
 INSERT INTO public.ai_employee_audit_events
  (employee_id,tenant_id,product_key,event_key,actor_id,revision)
 VALUES (ret.id,_tenant,_product,'profile_saved',auth.uid(),ret.revision);
 RETURN ret;
END $save$;

CREATE FUNCTION public.transition_ai_employee(
 _tenant uuid,_product text,_employee uuid,_action text,_note text DEFAULT NULL)
RETURNS public.ai_employees
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $transition$
DECLARE e public.ai_employees; ret public.ai_employees; target text; event text;
BEGIN
 PERFORM public.ai_workforce_require_admin(_tenant,_product);
 SELECT * INTO STRICT e FROM public.ai_employees
 WHERE id=_employee AND tenant_id=_tenant AND product_key=_product FOR UPDATE;
 IF length(COALESCE(_note,''))>1000 THEN RAISE EXCEPTION 'Review note too long'; END IF;
 CASE _action
  WHEN 'submit' THEN
   IF e.status<>'draft' OR e.revision=0 THEN RAISE EXCEPTION 'Save a draft before review'; END IF;
   target:='pending_review'; event:='review_requested';
  WHEN 'approve' THEN
   IF e.status<>'pending_review' OR
      auth.uid() IN (e.created_by,e.last_edited_by) THEN
    RAISE EXCEPTION 'Independent reviewer required';
   END IF;
   target:='approved_configuration'; event:='approved_configuration';
  WHEN 'reject' THEN
   IF e.status<>'pending_review' OR
      auth.uid() IN (e.created_by,e.last_edited_by) OR
      length(btrim(COALESCE(_note,'')))<12 THEN
    RAISE EXCEPTION 'Independent return-for-edit review with reason required';
   END IF;
   target:='draft'; event:='returned_for_edit';
  WHEN 'pause' THEN
   IF e.status<>'approved_configuration' THEN RAISE EXCEPTION 'Only approved configurations can pause'; END IF;
   target:='paused'; event:='paused';
  WHEN 'resume' THEN
   IF e.status<>'paused' THEN RAISE EXCEPTION 'Only paused configurations can resume'; END IF;
   target:='approved_configuration'; event:='resumed';
  WHEN 'retire' THEN
   IF e.status='retired' THEN RAISE EXCEPTION 'Already retired'; END IF;
   target:='retired'; event:='retired';
  ELSE RAISE EXCEPTION 'Unknown AI employee transition';
 END CASE;
 UPDATE public.ai_employees
 SET status=target,
     reviewed_by=CASE WHEN _action='approve' THEN auth.uid()
       WHEN _action='reject' THEN NULL ELSE reviewed_by END,
     reviewed_at=CASE WHEN _action='approve' THEN now()
       WHEN _action='reject' THEN NULL ELSE reviewed_at END,
     review_note=CASE WHEN _action IN('approve','reject') THEN NULLIF(btrim(_note),'')
       ELSE review_note END,
     updated_at=now()
 WHERE id=e.id RETURNING * INTO ret;
 INSERT INTO public.ai_employee_audit_events
  (employee_id,tenant_id,product_key,event_key,actor_id,revision,note)
 VALUES (e.id,_tenant,_product,event,auth.uid(),e.revision,NULLIF(btrim(_note),''));
 RETURN ret;
END $transition$;

-- Deterministic configuration preview: NO LLM, NO job, NO MCP, NO outbound requests.
CREATE FUNCTION public.preview_ai_employee(_tenant uuid,_product text,_employee uuid)
RETURNS public.ai_employee_previews
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $preview$
DECLARE e public.ai_employees; result public.ai_employee_previews; checks jsonb;
BEGIN
 PERFORM public.ai_workforce_require_admin(_tenant,_product);
 SELECT * INTO STRICT e FROM public.ai_employees
 WHERE id=_employee AND tenant_id=_tenant AND product_key=_product;
 IF e.revision=0 THEN RAISE EXCEPTION 'Save the employee profile first'; END IF;
 checks:=jsonb_build_array(
  jsonb_build_object('key','goal_present','passed',
    length(btrim(COALESCE(e.profile->>'goal','')))>=10),
  jsonb_build_object('key','tasks_present','passed',
    jsonb_array_length(COALESCE(e.profile->'tasks','[]'::jsonb))>0),
  jsonb_build_object('key','instructions_recorded','passed',
    length(btrim(COALESCE(e.profile->>'instructions','')))>0),
  jsonb_build_object('key','independent_review','passed',e.status IN('approved_configuration','paused')),
  jsonb_build_object('key','live_connectors_verified','passed',false),
  jsonb_build_object('key','worker_execution_verified','passed',false)
 );
 INSERT INTO public.ai_employee_previews
  (employee_id,tenant_id,product_key,revision,result,created_by)
 VALUES (e.id,_tenant,_product,e.revision,jsonb_build_object(
  'mode','configuration_preview_only','executed',false,'modelCalls',0,
  'toolCalls',0,'scheduleEnabled',false,'canExecute',false,
  'checks',checks,'reviewStatus',e.status),auth.uid())
 RETURNING * INTO result;
 INSERT INTO public.ai_employee_audit_events
  (employee_id,tenant_id,product_key,event_key,actor_id,revision)
 VALUES (e.id,_tenant,_product,'preview_created',auth.uid(),e.revision);
 RETURN result;
END $preview$;

REVOKE ALL ON FUNCTION public.ai_workforce_require_admin(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ai_workforce_require_admin(uuid,text) TO service_role;
REVOKE ALL ON FUNCTION public.create_ai_employee_draft(uuid,text,text,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.save_ai_employee_profile(uuid,text,uuid,text,text,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.transition_ai_employee(uuid,text,uuid,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.preview_ai_employee(uuid,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_ai_employee_draft(uuid,text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_ai_employee_profile(uuid,text,uuid,text,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_ai_employee(uuid,text,uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.preview_ai_employee(uuid,text,uuid) TO authenticated;

-- 20261018130000_ai_workforce_tasks_access_preflight.sql
-- AI Workforce Phase 4A — governed employee work orders & connector ACCESS PROPOSALS.
-- Inert by construction. No models, payments, external tools, worker or schedules.
-- Stacked on the Phase 3 AI Workforce migration.

CREATE TABLE public.ai_employee_tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL,
 product_key text NOT NULL,
 employee_id uuid NOT NULL,
 request_key uuid NOT NULL,
 title text NOT NULL CHECK (length(btrim(title)) BETWEEN 4 AND 180),
 objective text NOT NULL CHECK (length(btrim(objective)) BETWEEN 10 AND 3000),
 output_spec text NOT NULL CHECK (length(btrim(output_spec)) BETWEEN 4 AND 1000),
 acceptance_criteria text NOT NULL CHECK (length(btrim(acceptance_criteria)) BETWEEN 8 AND 1800),
 requested_capabilities text[] NOT NULL DEFAULT '{}'::text[] CHECK (cardinality(requested_capabilities)<=20),
 proposed_trigger jsonb NOT NULL DEFAULT '{"type":"manual","value":"","enabled":false}'::jsonb
    CHECK (jsonb_typeof(proposed_trigger)='object' AND proposed_trigger->'enabled'='false'::jsonb),
 status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','pending_review','approved_brief','returned','cancelled')),
 employee_revision integer NOT NULL DEFAULT 0 CHECK(employee_revision>=0),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>=1),
 created_by uuid NOT NULL REFERENCES auth.users(id),
 last_edited_by uuid NOT NULL REFERENCES auth.users(id),
 reviewed_by uuid REFERENCES auth.users(id),
 reviewed_at timestamptz,
 review_note text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (employee_id,tenant_id,product_key)
   REFERENCES public.ai_employees(id,tenant_id,product_key) ON DELETE CASCADE,
 UNIQUE (id,tenant_id,product_key),
 UNIQUE (tenant_id,product_key,request_key)
);
CREATE INDEX ai_employee_tasks_board_idx
 ON public.ai_employee_tasks(tenant_id,product_key,employee_id,status,updated_at DESC);

CREATE TABLE public.ai_employee_task_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL,
 product_key text NOT NULL,
 employee_id uuid NOT NULL,
 task_id uuid NOT NULL,
 event_type text NOT NULL CHECK (event_type IN (
  'created','updated','submitted','approved_brief','returned','cancelled','preflight')),
 actor_id uuid NOT NULL REFERENCES auth.users(id),
 detail jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(detail)='object'),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (task_id,tenant_id,product_key)
   REFERENCES public.ai_employee_tasks(id,tenant_id,product_key) ON DELETE CASCADE,
 FOREIGN KEY (employee_id,tenant_id,product_key)
   REFERENCES public.ai_employees(id,tenant_id,product_key) ON DELETE CASCADE
);
CREATE INDEX ai_employee_task_events_idx
 ON public.ai_employee_task_events(tenant_id,product_key,task_id,created_at DESC);

CREATE TABLE public.ai_employee_access_proposals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL,
 product_key text NOT NULL,
 employee_id uuid NOT NULL,
 capability_key text NOT NULL CHECK (capability_key ~ '^[a-z0-9][a-z0-9._-]{1,99}$'),
 provider_key text NOT NULL CHECK (provider_key ~ '^[a-z0-9][a-z0-9._-]{1,99}$'),
 rationale text NOT NULL CHECK (length(btrim(rationale)) BETWEEN 12 AND 900),
 status text NOT NULL DEFAULT 'requested'
  CHECK (status IN ('requested','shortlisted_metadata','declined','revoked')),
 requested_by uuid NOT NULL REFERENCES auth.users(id),
 reviewed_by uuid REFERENCES auth.users(id),
 reviewed_at timestamptz,
 review_note text,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY (employee_id,tenant_id,product_key)
   REFERENCES public.ai_employees(id,tenant_id,product_key) ON DELETE CASCADE,
 UNIQUE (tenant_id,product_key,employee_id,provider_key,capability_key)
);
CREATE INDEX ai_employee_access_proposals_idx
 ON public.ai_employee_access_proposals(tenant_id,product_key,employee_id,status,created_at DESC);

-- No broad browser write permissions, and no anonymous access. Read only to
-- tenant owner/admin or platform admin. SECURITY DEFINER functions check again.
DO $security$
DECLARE tab text;
BEGIN
 FOREACH tab IN ARRAY ARRAY['ai_employee_tasks','ai_employee_task_events','ai_employee_access_proposals'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',tab);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',tab);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',tab);
  EXECUTE format('GRANT ALL ON public.%I TO service_role',tab);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated',tab);
  EXECUTE format($p$CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (
     public.is_platform_admin(auth.uid()) OR EXISTS(
       SELECT 1 FROM public.tenant_members m
       WHERE m.tenant_id=%I.tenant_id AND m.user_id=auth.uid()
         AND m.role IN('owner','admin'))
    )$p$, 'ai workforce p4 read '||tab,tab,tab);
 END LOOP;
END $security$;

-- Database validates the proposed schedule as INERT metadata, never cron code.
CREATE FUNCTION public.ai_workforce_check_trigger(_trigger jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $trigger$
DECLARE kind text; value text;
BEGIN
 IF _trigger IS NULL OR jsonb_typeof(_trigger)<>'object' OR
    jsonb_typeof(_trigger->'enabled') IS DISTINCT FROM 'boolean' OR
    _trigger->>'enabled'<>'false' THEN
  RAISE EXCEPTION 'Executable trigger proposal forbidden';
 END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(_trigger) AS x(key)
           WHERE x.key NOT IN('type','value','enabled')) THEN
  RAISE EXCEPTION 'Unrecognized trigger property';
 END IF;
 kind:=_trigger->>'type';
 value:=COALESCE(_trigger->>'value','');
 IF kind IS NULL OR jsonb_typeof(_trigger->'value') IS DISTINCT FROM 'string' OR
     length(value)>120 THEN
  RAISE EXCEPTION 'Invalid trigger proposal';
 END IF;
 IF NOT (
  (kind='manual' AND value='') OR
  (kind='daily' AND value ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') OR
  (kind='weekly' AND value ~ '^(MON|TUE|WED|THU|FRI|SAT|SUN) ([01][0-9]|2[0-3]):[0-5][0-9]$') OR
  (kind='event' AND value ~ '^[a-z0-9][a-z0-9._-]{2,119}$')
 ) THEN
  RAISE EXCEPTION 'Unsupported or unsafe trigger proposal';
 END IF;
 RETURN jsonb_build_object('type',kind,'value',value,'enabled',false);
END $trigger$;

CREATE FUNCTION public.ai_workforce_check_task_capabilities(
 _employee uuid,_tenant uuid,_product text,_caps text[])
RETURNS text[] LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $caps$
DECLARE e public.ai_employees; item text;
BEGIN
 SELECT * INTO STRICT e FROM public.ai_employees
  WHERE id=_employee AND tenant_id=_tenant AND product_key=_product;
 IF _caps IS NULL OR cardinality(_caps)>20 THEN
  RAISE EXCEPTION 'Invalid requested task capabilities';
 END IF;
 FOREACH item IN ARRAY _caps LOOP
  IF item IS NULL OR item !~ '^[a-z0-9][a-z0-9._-]{1,99}$' OR
     NOT (COALESCE(e.profile->'capabilities','[]'::jsonb) ? item) THEN
    RAISE EXCEPTION 'Task capability was not proposed in employee profile';
  END IF;
 END LOOP;
 RETURN ARRAY(SELECT DISTINCT x FROM unnest(_caps) x ORDER BY x);
END $caps$;

-- Idempotent task creation. A changed request with reused ID is rejected.
CREATE FUNCTION public.create_ai_employee_task(
 _tenant uuid,_product text,_employee uuid,_request_key uuid,
 _title text,_objective text,_output_spec text,_criteria text,
 _capabilities text[],_trigger jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $create$
DECLARE
 e public.ai_employees; existing public.ai_employee_tasks; result uuid;
 caps text[]; trig jsonb; name text; goal text; output_text text; criteria_text text;
BEGIN
 PERFORM public.ai_workforce_require_admin(_tenant,_product);
 SELECT * INTO STRICT e FROM public.ai_employees
   WHERE id=_employee AND tenant_id=_tenant AND product_key=_product;
 IF e.status='retired' OR e.revision=0 THEN
  RAISE EXCEPTION 'Save a non-retired employee profile first';
 END IF;
 IF _request_key IS NULL OR
    length(btrim(COALESCE(_title,''))) NOT BETWEEN 4 AND 180 OR
    length(btrim(COALESCE(_objective,''))) NOT BETWEEN 10 AND 3000 OR
    length(btrim(COALESCE(_output_spec,''))) NOT BETWEEN 4 AND 1000 OR
    length(btrim(COALESCE(_criteria,''))) NOT BETWEEN 8 AND 1800 THEN
  RAISE EXCEPTION 'Invalid employee task request';
 END IF;
 name:=btrim(_title);goal:=btrim(_objective);
 output_text:=btrim(_output_spec);criteria_text:=btrim(_criteria);
 caps:=public.ai_workforce_check_task_capabilities(_employee,_tenant,_product,_capabilities);
 trig:=public.ai_workforce_check_trigger(_trigger);
 SELECT * INTO existing FROM public.ai_employee_tasks
   WHERE tenant_id=_tenant AND product_key=_product AND request_key=_request_key;
 IF existing.id IS NOT NULL THEN
  IF existing.employee_id<>_employee OR existing.title<>name OR
    existing.objective<>goal OR existing.output_spec<>output_text OR
    existing.acceptance_criteria<>criteria_text OR
    existing.requested_capabilities<>caps OR existing.proposed_trigger<>trig THEN
   RAISE EXCEPTION 'Task idempotency payload changed';
  END IF;
  RETURN existing.id;
 END IF;
 INSERT INTO public.ai_employee_tasks
  (tenant_id,product_key,employee_id,request_key,title,objective,output_spec,
   acceptance_criteria,requested_capabilities,proposed_trigger,created_by,last_edited_by)
 VALUES (_tenant,_product,_employee,_request_key,name,goal,output_text,
   criteria_text,caps,trig,auth.uid(),auth.uid())
 ON CONFLICT(tenant_id,product_key,request_key) DO NOTHING
 RETURNING id INTO result;
 IF result IS NULL THEN
   SELECT * INTO STRICT existing FROM public.ai_employee_tasks
   WHERE tenant_id=_tenant AND product_key=_product AND request_key=_request_key;
   IF existing.employee_id<>_employee OR existing.title<>name OR
      existing.objective<>goal OR existing.output_spec<>output_text OR
      existing.acceptance_criteria<>criteria_text OR
      existing.requested_capabilities<>caps OR existing.proposed_trigger<>trig THEN
     RAISE EXCEPTION 'Task idempotency payload changed';
   END IF;
   RETURN existing.id;
 END IF;
 INSERT INTO public.ai_employee_task_events
  (tenant_id,product_key,employee_id,task_id,event_type,actor_id)
 VALUES (_tenant,_product,_employee,result,'created',auth.uid());
 RETURN result;
END $create$;

-- Revision-aware edits. A returned brief can be corrected and resubmitted.
-- Editing an approved brief revokes the old approval and resets to draft.
CREATE FUNCTION public.revise_ai_employee_task(
 _tenant uuid,_product text,_employee uuid,_task uuid,_expected_revision integer,
 _title text,_objective text,_output_spec text,_criteria text,
 _capabilities text[],_trigger jsonb)
RETURNS public.ai_employee_tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $revise$
DECLARE
 e public.ai_employees; t public.ai_employee_tasks; result public.ai_employee_tasks;
 caps text[]; trig jsonb;
BEGIN
 PERFORM public.ai_workforce_require_admin(_tenant,_product);
 SELECT * INTO STRICT e FROM public.ai_employees
  WHERE id=_employee AND tenant_id=_tenant AND product_key=_product FOR UPDATE;
 SELECT * INTO STRICT t FROM public.ai_employee_tasks
  WHERE id=_task AND employee_id=_employee AND tenant_id=_tenant AND product_key=_product FOR UPDATE;
 IF e.status='retired' OR t.status NOT IN('draft','returned','approved_brief') THEN
   RAISE EXCEPTION 'This employee task cannot be revised';
 END IF;
 IF t.revision<>_expected_revision THEN
   RAISE EXCEPTION 'Task has been edited elsewhere: refresh before saving';
 END IF;
 IF length(btrim(COALESCE(_title,''))) NOT BETWEEN 4 AND 180 OR
    length(btrim(COALESCE(_objective,''))) NOT BETWEEN 10 AND 3000 OR
    length(btrim(COALESCE(_output_spec,''))) NOT BETWEEN 4 AND 1000 OR
    length(btrim(COALESCE(_criteria,''))) NOT BETWEEN 8 AND 1800 THEN
   RAISE EXCEPTION 'Invalid revised task brief';
 END IF;
 caps:=public.ai_workforce_check_task_capabilities(_employee,_tenant,_product,_capabilities);
 trig:=public.ai_workforce_check_trigger(_trigger);
 UPDATE public.ai_employee_tasks
 SET title=btrim(_title),objective=btrim(_objective),output_spec=btrim(_output_spec),
     acceptance_criteria=btrim(_criteria),requested_capabilities=caps,
     proposed_trigger=trig,status='draft',employee_revision=0,revision=t.revision+1,
     last_edited_by=auth.uid(),reviewed_by=NULL,reviewed_at=NULL,review_note=NULL,updated_at=now()
 WHERE id=t.id RETURNING * INTO result;
 INSERT INTO public.ai_employee_task_events
 (tenant_id,product_key,employee_id,task_id,event_type,actor_id,detail)
 VALUES(_tenant,_product,_employee,_task,'updated',auth.uid(),
        jsonb_build_object('revision',result.revision,'reviewReset',true));
 RETURN result;
END $revise$;

-- Task review is administrative approval of a written brief, NOT approval
-- to execute a model or third-party action.
CREATE FUNCTION public.transition_ai_employee_task(
 _tenant uuid,_product text,_employee uuid,_task uuid,_action text,_note text DEFAULT NULL)
RETURNS public.ai_employee_tasks LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $transition$
DECLARE e public.ai_employees; t public.ai_employee_tasks; result public.ai_employee_tasks;
 next_status text; ev text; review_id uuid; review_time timestamptz; captured_revision integer;
BEGIN
 PERFORM public.ai_workforce_require_admin(_tenant,_product);
 SELECT * INTO STRICT e FROM public.ai_employees
  WHERE id=_employee AND tenant_id=_tenant AND product_key=_product FOR UPDATE;
 SELECT * INTO STRICT t FROM public.ai_employee_tasks
  WHERE id=_task AND employee_id=_employee AND tenant_id=_tenant AND product_key=_product FOR UPDATE;
 IF length(COALESCE(_note,''))>1000 THEN RAISE EXCEPTION 'Note exceeds limit'; END IF;
 CASE _action
  WHEN 'submit' THEN
   IF t.status<>'draft' OR e.status<>'approved_configuration' THEN
    RAISE EXCEPTION 'Approved employee configuration and draft brief required';
   END IF;
   next_status:='pending_review';ev:='submitted';
   captured_revision:=e.revision;review_id:=NULL;review_time:=NULL;
  WHEN 'approve' THEN
   IF t.status<>'pending_review' OR e.status<>'approved_configuration' OR
      t.employee_revision<>e.revision OR
      auth.uid() IN(t.created_by,t.last_edited_by) THEN
    RAISE EXCEPTION 'Independent task review of current employee revision required';
   END IF;
   next_status:='approved_brief';ev:='approved_brief';
   captured_revision:=t.employee_revision;review_id:=auth.uid();review_time:=now();
  WHEN 'return' THEN
   IF t.status<>'pending_review' OR
      auth.uid() IN(t.created_by,t.last_edited_by) OR
      length(btrim(COALESCE(_note,'')))<12 THEN
    RAISE EXCEPTION 'Independent review and return reason required';
   END IF;
   next_status:='returned';ev:='returned';
   captured_revision:=t.employee_revision;review_id:=NULL;review_time:=NULL;
  WHEN 'cancel' THEN
   IF t.status='cancelled' THEN RAISE EXCEPTION 'Task already cancelled'; END IF;
   next_status:='cancelled';ev:='cancelled';
   captured_revision:=t.employee_revision;review_id:=t.reviewed_by;review_time:=t.reviewed_at;
  ELSE RAISE EXCEPTION 'Unknown AI task transition';
 END CASE;
 UPDATE public.ai_employee_tasks SET
   status=next_status,employee_revision=captured_revision,
   reviewed_by=review_id,reviewed_at=review_time,
   review_note=CASE WHEN _action IN('approve','return') THEN NULLIF(btrim(_note),'') ELSE review_note END,
   updated_at=now()
 WHERE id=t.id RETURNING * INTO result;
 INSERT INTO public.ai_employee_task_events
   (tenant_id,product_key,employee_id,task_id,event_type,actor_id,
    detail)
 VALUES (_tenant,_product,_employee,_task,ev,auth.uid(),
    jsonb_build_object('employeeRevision',captured_revision,
       'note',COALESCE(NULLIF(btrim(_note),''),'')));
 RETURN result;
END $transition$;

CREATE FUNCTION public.request_ai_employee_access_review(
 _tenant uuid,_product text,_employee uuid,_capability text,_provider text,_rationale text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $request$
DECLARE result uuid;e public.ai_employees;
BEGIN
 PERFORM public.ai_workforce_require_admin(_tenant,_product);
 SELECT * INTO STRICT e FROM public.ai_employees
  WHERE id=_employee AND tenant_id=_tenant AND product_key=_product;
 IF e.status='retired' OR e.revision=0 THEN
  RAISE EXCEPTION 'Employee profile required to request access';
 END IF;
 IF _capability IS NULL OR _capability !~ '^[a-z0-9][a-z0-9._-]{1,99}$' OR
    _provider IS NULL OR _provider !~ '^[a-z0-9][a-z0-9._-]{1,99}$' OR
    length(btrim(COALESCE(_rationale,''))) NOT BETWEEN 12 AND 900 THEN
  RAISE EXCEPTION 'Invalid capability/proposed provider request';
 END IF;
 IF NOT(COALESCE(e.profile->'capabilities','[]'::jsonb) ? _capability) THEN
  RAISE EXCEPTION 'Capability must be present in the approved employee blueprint proposal';
 END IF;
 INSERT INTO public.ai_employee_access_proposals
 (tenant_id,product_key,employee_id,capability_key,provider_key,rationale,requested_by)
 VALUES (_tenant,_product,_employee,_capability,_provider,btrim(_rationale),auth.uid())
 ON CONFLICT(tenant_id,product_key,employee_id,provider_key,capability_key) DO NOTHING
 RETURNING id INTO result;
 IF result IS NULL THEN
  SELECT id INTO STRICT result FROM public.ai_employee_access_proposals
  WHERE tenant_id=_tenant AND product_key=_product AND employee_id=_employee
    AND provider_key=_provider AND capability_key=_capability;
 END IF;
 RETURN result;
END $request$;

CREATE FUNCTION public.review_ai_employee_access_proposal(
 _tenant uuid,_product text,_proposal uuid,_decision text,_note text)
RETURNS public.ai_employee_access_proposals
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $review$
DECLARE rec public.ai_employee_access_proposals; out_row public.ai_employee_access_proposals;
BEGIN
 PERFORM public.ai_workforce_require_admin(_tenant,_product);
 SELECT * INTO STRICT rec FROM public.ai_employee_access_proposals
 WHERE id=_proposal AND tenant_id=_tenant AND product_key=_product FOR UPDATE;
 IF _decision NOT IN('shortlisted_metadata','declined','revoked') OR
    length(btrim(COALESCE(_note,''))) NOT BETWEEN 12 AND 900 THEN
  RAISE EXCEPTION 'Invalid access proposal review';
 END IF;
 IF _decision IN('shortlisted_metadata','declined') AND
    (rec.status<>'requested' OR auth.uid()=rec.requested_by) THEN
  RAISE EXCEPTION 'Independent access proposal reviewer required';
 END IF;
 IF _decision='revoked' AND rec.status<>'shortlisted_metadata' THEN
  RAISE EXCEPTION 'Only a shortlisted metadata proposal can be revoked';
 END IF;
 UPDATE public.ai_employee_access_proposals
 SET status=_decision,reviewed_by=auth.uid(),reviewed_at=now(),review_note=btrim(_note)
 WHERE id=rec.id RETURNING * INTO out_row;
 RETURN out_row;
END $review$;

-- Read-only deterministic preflight. This DOES NOT queue or execute the task.
CREATE FUNCTION public.preflight_ai_employee_task(
 _tenant uuid,_product text,_employee uuid,_task uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $preflight$
DECLARE e public.ai_employees;t public.ai_employee_tasks; uc public.ai_use_cases;
 is_runtime boolean; has_budget boolean; missing_access integer;
 blockers jsonb:='[]'::jsonb; details jsonb; readiness jsonb;
BEGIN
 PERFORM public.ai_workforce_require_admin(_tenant,_product);
 SELECT * INTO STRICT e FROM public.ai_employees
 WHERE id=_employee AND tenant_id=_tenant AND product_key=_product;
 SELECT * INTO STRICT t FROM public.ai_employee_tasks
 WHERE id=_task AND employee_id=_employee AND tenant_id=_tenant AND product_key=_product;
 SELECT * INTO uc FROM public.ai_use_cases
 WHERE tenant_id=_tenant AND product_key=_product AND use_case_key=e.blueprint_key;
 is_runtime:=public.has_tenant_entitlement(_tenant,'omniqora.intelligence-runtime');
 SELECT EXISTS(SELECT 1 FROM public.ai_spend_budgets b
  WHERE b.tenant_id=_tenant AND b.product_key=_product AND
   b.period_month=date_trunc('month',now() AT TIME ZONE 'UTC')::date AND
   b.limit_minor > b.reserved_minor + b.spent_minor) INTO has_budget;
 SELECT count(*) INTO missing_access FROM unnest(t.requested_capabilities) AS c(key)
 WHERE NOT EXISTS (
  SELECT 1 FROM public.ai_employee_access_proposals p
  WHERE p.employee_id=e.id AND p.tenant_id=_tenant AND p.product_key=_product
    AND p.capability_key=c.key AND p.status='shortlisted_metadata');
 IF e.status<>'approved_configuration' THEN blockers:=blockers||'"employee_not_approved"'::jsonb; END IF;
 IF t.status<>'approved_brief' THEN blockers:=blockers||'"task_brief_not_approved"'::jsonb; END IF;
 IF t.employee_revision<>e.revision THEN blockers:=blockers||'"employee_profile_changed"'::jsonb; END IF;
 IF uc.id IS NULL OR uc.status NOT IN('approved','pilot') OR
    uc.approved_by IS NULL OR uc.owner_user_id IS NOT DISTINCT FROM uc.approved_by THEN
   blockers:=blockers||'"approved_agent_use_case_missing"'::jsonb;
 END IF;
 IF NOT is_runtime THEN blockers:=blockers||'"ai_runtime_not_entitled"'::jsonb; END IF;
 IF NOT has_budget THEN blockers:=blockers||'"ai_budget_unavailable"'::jsonb; END IF;
 IF missing_access>0 THEN blockers:=blockers||'"access_metadata_review_pending"'::jsonb; END IF;
 blockers:=blockers||'["employee_execution_not_deployed","capability_grants_not_verified"]'::jsonb;
 details:=jsonb_build_object(
  'employeeApproved',e.status='approved_configuration',
  'taskBriefApproved',t.status='approved_brief',
  'employeeRevisionCurrent',t.employee_revision=e.revision,
  'useCaseIndependentlyApproved',COALESCE(uc.status IN('approved','pilot') AND
    uc.approved_by IS NOT NULL AND uc.owner_user_id IS DISTINCT FROM uc.approved_by,false),
  'runtimeEntitled',is_runtime,
  'budgetHasUnreservedHeadroom',has_budget,
  'pendingMetadataReviewCount',missing_access,
  'workerCertified',false,
  'capabilityGrantsLive',false,
  'scheduleEnabled',false);
 readiness:=jsonb_build_object(
  'mode','read_only_preflight','taskId',t.id,'employeeId',e.id,
  'employeeRevision',e.revision,'canExecute',false,'modelCalls',0,
  'toolCalls',0,'queuedJobs',0,'blockers',blockers,'checks',details);
 INSERT INTO public.ai_employee_task_events
 (tenant_id,product_key,employee_id,task_id,event_type,actor_id,detail)
 VALUES (_tenant,_product,_employee,_task,'preflight',auth.uid(),
   jsonb_build_object('blockers',blockers,'checks',details,'canExecute',false));
 RETURN readiness;
END $preflight$;

-- Existing generic ai_agent_runs allows tenant write access. Stop browser
-- attribution forgery and even privileged accidental linking until a later
-- independently certified workforce worker replaces this fail-closed guard.
CREATE FUNCTION public.block_unverified_ai_employee_run_link()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $guard$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.ai_employee_id IS NOT NULL THEN
    RAISE EXCEPTION 'AI employee run linkage disabled until certified workforce worker';
  END IF;
 ELSIF NEW.ai_employee_id IS DISTINCT FROM OLD.ai_employee_id THEN
    RAISE EXCEPTION 'AI employee run linkage disabled until certified workforce worker';
 END IF;
 RETURN NEW;
END $guard$;
CREATE TRIGGER ai_workforce_run_link_locked
 BEFORE INSERT OR UPDATE OF ai_employee_id ON public.ai_agent_runs
 FOR EACH ROW EXECUTE FUNCTION public.block_unverified_ai_employee_run_link();

-- Guard helpers cannot be called from browser.
REVOKE ALL ON FUNCTION public.ai_workforce_check_trigger(jsonb) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.ai_workforce_check_task_capabilities(uuid,uuid,text,text[]) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.block_unverified_ai_employee_run_link() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ai_workforce_check_trigger(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.ai_workforce_check_task_capabilities(uuid,uuid,text,text[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.block_unverified_ai_employee_run_link() TO service_role;
DO $grants$
BEGIN
 REVOKE ALL ON FUNCTION public.create_ai_employee_task(uuid,text,uuid,uuid,text,text,text,text,text[],jsonb) FROM PUBLIC,anon;
 REVOKE ALL ON FUNCTION public.revise_ai_employee_task(uuid,text,uuid,uuid,integer,text,text,text,text,text[],jsonb) FROM PUBLIC,anon;
 REVOKE ALL ON FUNCTION public.transition_ai_employee_task(uuid,text,uuid,uuid,text,text) FROM PUBLIC,anon;
 REVOKE ALL ON FUNCTION public.request_ai_employee_access_review(uuid,text,uuid,text,text,text) FROM PUBLIC,anon;
 REVOKE ALL ON FUNCTION public.review_ai_employee_access_proposal(uuid,text,uuid,text,text) FROM PUBLIC,anon;
 REVOKE ALL ON FUNCTION public.preflight_ai_employee_task(uuid,text,uuid,uuid) FROM PUBLIC,anon;
 GRANT EXECUTE ON FUNCTION public.create_ai_employee_task(uuid,text,uuid,uuid,text,text,text,text,text[],jsonb) TO authenticated;
 GRANT EXECUTE ON FUNCTION public.revise_ai_employee_task(uuid,text,uuid,uuid,integer,text,text,text,text,text[],jsonb) TO authenticated;
 GRANT EXECUTE ON FUNCTION public.transition_ai_employee_task(uuid,text,uuid,uuid,text,text) TO authenticated;
 GRANT EXECUTE ON FUNCTION public.request_ai_employee_access_review(uuid,text,uuid,text,text,text) TO authenticated;
 GRANT EXECUTE ON FUNCTION public.review_ai_employee_access_proposal(uuid,text,uuid,text,text) TO authenticated;
 GRANT EXECUTE ON FUNCTION public.preflight_ai_employee_task(uuid,text,uuid,uuid) TO authenticated;
END $grants$;

-- 20261021083000_ai_workforce_shadow_teams_v5a.sql
-- Omniqora AI Workforce Phase 5A — human-approved sequential shadow teams.
-- No model calls, tool grants, customer-data retrieval or executable team queue.

CREATE TABLE public.ai_workforce_shadow_teams (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL,
 product_key text NOT NULL,
 team_name text NOT NULL CHECK(length(btrim(team_name)) BETWEEN 3 AND 120),
 mission_purpose text NOT NULL CHECK(length(btrim(mission_purpose)) BETWEEN 12 AND 1200),
 status text NOT NULL DEFAULT 'draft'
  CHECK(status IN('draft','pending_review','approved_plan','paused','retired')),
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 created_by uuid NOT NULL REFERENCES auth.users(id),
 last_edited_by uuid NOT NULL REFERENCES auth.users(id),
 reviewed_by uuid REFERENCES auth.users(id),
 reviewed_at timestamptz,
 review_note text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,product_key)
  REFERENCES public.tenant_products(tenant_id,product_key) ON DELETE CASCADE,
 UNIQUE(id,tenant_id,product_key)
);
CREATE INDEX workforce_shadow_teams_scope_idx
 ON public.ai_workforce_shadow_teams(tenant_id,product_key,updated_at DESC);

CREATE TABLE public.ai_workforce_shadow_steps (
 team_id uuid NOT NULL,
 tenant_id uuid NOT NULL,
 product_key text NOT NULL,
 position integer NOT NULL CHECK(position BETWEEN 1 AND 8),
 employee_id uuid NOT NULL,
 step_role text NOT NULL CHECK(step_role IN('lead','analyst','researcher','reviewer','reporter')),
 instructions text NOT NULL CHECK(length(btrim(instructions)) BETWEEN 10 AND 1000),
 expected_output text NOT NULL CHECK(length(btrim(expected_output)) BETWEEN 10 AND 1000),
 execution_mode text NOT NULL DEFAULT 'shadow_only' CHECK(execution_mode='shadow_only'),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(team_id,position),
 UNIQUE(team_id,employee_id),
 FOREIGN KEY(team_id,tenant_id,product_key)
  REFERENCES public.ai_workforce_shadow_teams(id,tenant_id,product_key) ON DELETE CASCADE,
 FOREIGN KEY(employee_id,tenant_id,product_key)
  REFERENCES public.ai_employees(id,tenant_id,product_key) ON DELETE CASCADE
);
CREATE INDEX workforce_shadow_steps_scope_idx
 ON public.ai_workforce_shadow_steps(tenant_id,product_key,team_id,position);

CREATE TABLE public.ai_workforce_shadow_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL,
 product_key text NOT NULL,
 team_id uuid NOT NULL,
 event_key text NOT NULL CHECK(event_key IN
  ('created','plan_saved','review_requested','approved_plan',
   'returned','paused','resumed','retired','previewed')),
 actor_id uuid NOT NULL REFERENCES auth.users(id),
 revision integer NOT NULL,
 note text CHECK(note IS NULL OR length(note)<=1000),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(team_id,tenant_id,product_key)
  REFERENCES public.ai_workforce_shadow_teams(id,tenant_id,product_key) ON DELETE CASCADE
);
CREATE INDEX workforce_shadow_events_scope_idx
 ON public.ai_workforce_shadow_events(tenant_id,product_key,team_id,created_at DESC);

DO $rls$ DECLARE tbl text;
BEGIN
 FOREACH tbl IN ARRAY ARRAY['ai_workforce_shadow_teams','ai_workforce_shadow_steps',
                           'ai_workforce_shadow_events'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',tbl);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',tbl);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',tbl);
  EXECUTE format('GRANT ALL ON public.%I TO service_role',tbl);
  EXECUTE format('GRANT SELECT ON public.%I TO authenticated',tbl);
  EXECUTE format($p$CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (
   public.is_platform_admin(auth.uid()) OR EXISTS(
     SELECT 1 FROM public.tenant_members m WHERE m.tenant_id=%I.tenant_id
      AND m.user_id=auth.uid() AND m.role IN('owner','admin'))
  )$p$,'shadow team admin read '||tbl,tbl,tbl);
 END LOOP;
END $rls$;

CREATE FUNCTION public.create_ai_workforce_shadow_team(
 _tenant uuid,_product text,_name text,_purpose text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $create$
DECLARE team uuid;
BEGIN
 PERFORM public.ai_workforce_require_admin(_tenant,_product);
 IF length(btrim(COALESCE(_name,''))) NOT BETWEEN 3 AND 120 OR
    length(btrim(COALESCE(_purpose,''))) NOT BETWEEN 12 AND 1200 THEN
  RAISE EXCEPTION 'Invalid AI team mission details';
 END IF;
 INSERT INTO public.ai_workforce_shadow_teams(
  tenant_id,product_key,team_name,mission_purpose,created_by,last_edited_by)
 VALUES(_tenant,_product,btrim(_name),btrim(_purpose),auth.uid(),auth.uid())
 RETURNING id INTO team;
 INSERT INTO public.ai_workforce_shadow_events(
  tenant_id,product_key,team_id,event_key,actor_id,revision)
 VALUES(_tenant,_product,team,'created',auth.uid(),0);
 RETURN team;
END $create$;

-- A sequential plan has a bounded, unambiguous order. Parallel execution,
-- dynamic dependency graphs, webhooks and model/tool permissions are absent.
CREATE FUNCTION public.save_ai_workforce_shadow_plan(
 _tenant uuid,_product text,_team uuid,_steps jsonb)
RETURNS public.ai_workforce_shadow_teams
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $save$
DECLARE t public.ai_workforce_shadow_teams;result public.ai_workforce_shadow_teams;
 item jsonb; position_no integer:=0; member_id uuid; member_status text;
 member_ids uuid[]:='{}'::uuid[]; r text; instruction text; output_text text;
BEGIN
 PERFORM public.ai_workforce_require_admin(_tenant,_product);
 SELECT * INTO STRICT t FROM public.ai_workforce_shadow_teams
 WHERE id=_team AND tenant_id=_tenant AND product_key=_product FOR UPDATE;
 IF t.status='retired' THEN RAISE EXCEPTION 'Retired teams cannot be revised'; END IF;
 IF _steps IS NULL OR jsonb_typeof(_steps) IS DISTINCT FROM 'array' OR
    jsonb_array_length(_steps) NOT BETWEEN 2 AND 8 OR length(_steps::text)>20000 THEN
  RAISE EXCEPTION 'AI shadow plan must contain two to eight distinct members';
 END IF;
 -- Validate entire input BEFORE removing existing steps.
 FOR item IN SELECT value FROM jsonb_array_elements(_steps) LOOP
  position_no:=position_no+1;
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR
   EXISTS(SELECT 1 FROM jsonb_object_keys(item) AS x(k)
    WHERE x.k NOT IN('employeeId','role','instructions','expectedOutput')) OR
   COALESCE(item->>'employeeId','') !~
     '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
   OR jsonb_typeof(item->'role') IS DISTINCT FROM 'string'
   OR jsonb_typeof(item->'instructions') IS DISTINCT FROM 'string'
   OR jsonb_typeof(item->'expectedOutput') IS DISTINCT FROM 'string' THEN
   RAISE EXCEPTION 'Unsupported or unbounded shadow team step';
  END IF;
  member_id:=(item->>'employeeId')::uuid;
  IF member_id=ANY(member_ids) THEN
   RAISE EXCEPTION 'Shadow team requires distinct AI employees';
  END IF;
  member_ids:=array_append(member_ids,member_id);
  r:=item->>'role';instruction:=btrim(item->>'instructions');
  output_text:=btrim(item->>'expectedOutput');
  IF r NOT IN('lead','analyst','researcher','reviewer','reporter') OR
    (position_no=1 AND r<>'lead') OR
    length(instruction) NOT BETWEEN 10 AND 1000 OR
    length(output_text) NOT BETWEEN 10 AND 1000 THEN
   RAISE EXCEPTION 'Invalid human-supervised team role or deliverable';
  END IF;
  SELECT status INTO member_status FROM public.ai_employees
   WHERE id=member_id AND tenant_id=_tenant AND product_key=_product;
  IF member_status IS DISTINCT FROM 'approved_configuration' THEN
   RAISE EXCEPTION 'AI team member must be an approved, unpaused employee configuration';
  END IF;
 END LOOP;
 DELETE FROM public.ai_workforce_shadow_steps WHERE team_id=t.id
  AND tenant_id=_tenant AND product_key=_product;
 position_no:=0;
 FOR item IN SELECT value FROM jsonb_array_elements(_steps) LOOP
  position_no:=position_no+1;
  INSERT INTO public.ai_workforce_shadow_steps(
   team_id,tenant_id,product_key,position,employee_id,
   step_role,instructions,expected_output)
  VALUES(t.id,_tenant,_product,position_no,(item->>'employeeId')::uuid,
   item->>'role',btrim(item->>'instructions'),btrim(item->>'expectedOutput'));
 END LOOP;
 UPDATE public.ai_workforce_shadow_teams SET revision=t.revision+1,status='draft',
  reviewed_by=NULL,reviewed_at=NULL,review_note=NULL,
  last_edited_by=auth.uid(),updated_at=now()
 WHERE id=t.id RETURNING * INTO result;
 INSERT INTO public.ai_workforce_shadow_events(
  tenant_id,product_key,team_id,event_key,actor_id,revision)
 VALUES(_tenant,_product,t.id,'plan_saved',auth.uid(),result.revision);
 RETURN result;
END $save$;

CREATE FUNCTION public.transition_ai_workforce_shadow_team(
 _tenant uuid,_product text,_team uuid,_action text,_note text DEFAULT NULL)
RETURNS public.ai_workforce_shadow_teams
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $transition$
DECLARE t public.ai_workforce_shadow_teams;result public.ai_workforce_shadow_teams;
 new_status text;event text;reviewer uuid;reviewed_time timestamptz;
 invalid_members integer;step_count integer;
BEGIN
 PERFORM public.ai_workforce_require_admin(_tenant,_product);
 SELECT * INTO STRICT t FROM public.ai_workforce_shadow_teams
  WHERE id=_team AND tenant_id=_tenant AND product_key=_product FOR UPDATE;
 IF length(COALESCE(_note,''))>1000 THEN RAISE EXCEPTION 'Review note too long'; END IF;
 SELECT count(*) INTO step_count FROM public.ai_workforce_shadow_steps
 WHERE team_id=t.id AND tenant_id=_tenant AND product_key=_product;
 SELECT count(*) INTO invalid_members FROM public.ai_workforce_shadow_steps s
 JOIN public.ai_employees e ON e.id=s.employee_id AND e.tenant_id=s.tenant_id
  AND e.product_key=s.product_key
 WHERE s.team_id=t.id AND s.tenant_id=_tenant AND s.product_key=_product
  AND e.status<>'approved_configuration';
 CASE _action
  WHEN 'submit' THEN
   IF t.status<>'draft' OR t.revision<1 OR
     step_count NOT BETWEEN 2 AND 8 OR invalid_members>0 THEN
    RAISE EXCEPTION 'Save an approved-member team plan before independent review';
   END IF;
   new_status:='pending_review';event:='review_requested';
  WHEN 'approve' THEN
   IF t.status<>'pending_review' OR step_count NOT BETWEEN 2 AND 8 OR invalid_members>0 OR
    auth.uid() IN(t.created_by,t.last_edited_by) THEN
    RAISE EXCEPTION 'Independent reviewer and current employee approvals required';
   END IF;
   new_status:='approved_plan';event:='approved_plan';
  WHEN 'return' THEN
   IF t.status<>'pending_review' OR auth.uid() IN(t.created_by,t.last_edited_by)
    OR length(btrim(COALESCE(_note,'')))<12 THEN
    RAISE EXCEPTION 'Independent correction reason required';
   END IF;
   new_status:='draft';event:='returned';
  WHEN 'pause' THEN
   IF t.status<>'approved_plan' THEN RAISE EXCEPTION 'Only approved team plans can pause'; END IF;
   new_status:='paused';event:='paused';
  WHEN 'resume' THEN
   IF t.status<>'paused' OR step_count NOT BETWEEN 2 AND 8 OR invalid_members>0 THEN
    RAISE EXCEPTION 'Cannot resume team with unapproved members';
   END IF;
   new_status:='approved_plan';event:='resumed';
  WHEN 'retire' THEN
   IF t.status='retired' THEN RAISE EXCEPTION 'Already retired'; END IF;
   new_status:='retired';event:='retired';
  ELSE RAISE EXCEPTION 'Unrecognised shadow team transition';
 END CASE;
 reviewer:=CASE WHEN _action='approve' THEN auth.uid()
  WHEN _action='return' THEN NULL ELSE t.reviewed_by END;
 reviewed_time:=CASE WHEN _action='approve' THEN now()
  WHEN _action='return' THEN NULL ELSE t.reviewed_at END;
 UPDATE public.ai_workforce_shadow_teams
 SET status=new_status,reviewed_by=reviewer,reviewed_at=reviewed_time,
 review_note=CASE WHEN _action IN('approve','return') THEN NULLIF(btrim(_note),'')
   ELSE review_note END,updated_at=now()
 WHERE id=t.id RETURNING * INTO result;
 INSERT INTO public.ai_workforce_shadow_events(
  tenant_id,product_key,team_id,event_key,actor_id,revision,note)
 VALUES(_tenant,_product,t.id,event,auth.uid(),t.revision,NULLIF(btrim(_note),''));
 RETURN result;
END $transition$;

CREATE FUNCTION public.preview_ai_workforce_shadow_team(
 _tenant uuid,_product text,_team uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $preview$
DECLARE t public.ai_workforce_shadow_teams;
 steps jsonb;inactive integer;res jsonb;
BEGIN
 PERFORM public.ai_workforce_require_admin(_tenant,_product);
 SELECT * INTO STRICT t FROM public.ai_workforce_shadow_teams
 WHERE id=_team AND tenant_id=_tenant AND product_key=_product;
 SELECT COALESCE(jsonb_agg(
  jsonb_build_object(
   'position',s.position,'role',s.step_role,'employeeId',s.employee_id,
   'employeeName',e.display_name,'expectedOutput',s.expected_output,
   'requiresHumanReview',true,'execute',false)
  ORDER BY s.position),'[]'::jsonb),
  count(*) FILTER(WHERE e.status<>'approved_configuration')
 INTO steps,inactive
 FROM public.ai_workforce_shadow_steps s
 JOIN public.ai_employees e ON e.id=s.employee_id AND e.tenant_id=s.tenant_id
  AND e.product_key=s.product_key
 WHERE s.team_id=t.id AND s.tenant_id=_tenant AND s.product_key=_product;
 res:=jsonb_build_object(
  'teamId',t.id,'revision',t.revision,'status',t.status,
  'mode','sequential_shadow_only','canExecute',false,'modelCalls',0,
  'toolCalls',0,'customerActions',0,'scheduled',false,
  'stepCount',jsonb_array_length(steps),'inactiveMembers',inactive,
  'steps',steps,'humanReviewRequired',true);
 INSERT INTO public.ai_workforce_shadow_events(
  tenant_id,product_key,team_id,event_key,actor_id,revision)
 VALUES(_tenant,_product,t.id,'previewed',auth.uid(),t.revision);
 RETURN res;
END $preview$;

REVOKE ALL ON FUNCTION public.create_ai_workforce_shadow_team(uuid,text,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.save_ai_workforce_shadow_plan(uuid,text,uuid,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.transition_ai_workforce_shadow_team(uuid,text,uuid,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.preview_ai_workforce_shadow_team(uuid,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_ai_workforce_shadow_team(uuid,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_ai_workforce_shadow_plan(uuid,text,uuid,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_ai_workforce_shadow_team(uuid,text,uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.preview_ai_workforce_shadow_team(uuid,text,uuid) TO authenticated;
-- Recorded evidence only. No OAuth calls, credentials or webhook payloads.
create table public.factory_reviews(
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 product_key text not null references public.product_catalogue(product_key),
 case_id uuid not null unique references public.cases(id) on delete cascade,
 requested_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(), primary key(tenant_id,product_key));
alter table public.factory_reviews enable row level security;
revoke all on public.factory_reviews from public,anon,authenticated;
grant select on public.factory_reviews to service_role;

create function public.factory_workspace_summary(p_tenant uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.has_tenant_role(p_tenant,auth.uid(),array['owner','admin']::public.app_role[])
 then raise exception 'Workspace administrator required' using errcode='42501'; end if;
 return jsonb_build_object(
 'products',coalesce((select jsonb_agg(jsonb_build_object(
 'key',p.product_key,'name',p.name,'catalogue',p.status,'assignment',coalesce(t.status,'unassigned'),
 'review',c.status,'required',coalesce(deps.required,0),'missing',coalesce(deps.missing,0),
 'verified',exists(select from public.product_connections b where b.tenant_id=p_tenant
   and b.product_key=p.product_key and b.status='connected' and b.last_verified_at<=now()
   and nullif(b.external_tenant_id,'') is not null and b.external_tenant_id=t.external_tenant_id),
 'channels',(select count(*) from public.whatsapp_channels w where w.tenant_id=p_tenant
   and w.product_key=case p.product_key when 'unipathway' then 'unipathways' when 'all-road-aid' then 'motoresq' else p.product_key end
   and w.status='configured' and w.external_tenant_id=t.external_tenant_id),
 'units',(select count(*) from public.usage_events u where u.tenant_id=p_tenant and u.product_key=p.product_key and u.occurred_at>=now()-interval '30 days')
 ) order by p.name,p.product_key)
 from public.product_catalogue p left join public.tenant_products t on t.product_key=p.product_key and t.tenant_id=p_tenant
 left join public.factory_reviews r on r.product_key=p.product_key and r.tenant_id=p_tenant
 left join public.cases c on c.id=r.case_id and c.tenant_id=p_tenant
 left join lateral (
   with recursive needed(k) as (
    select ps.service_key from public.product_services ps where ps.product_key=p.product_key and ps.required
    union select d.depends_on_service_key from public.service_dependencies d join needed n on n.k=d.service_key where d.required
   )
   select count(*) required,count(*) filter(where not exists(
    select from public.tenant_services s where s.tenant_id=p_tenant and s.service_key=n.k
    and (s.status='active' or (s.status='trial' and s.valid_until is not null))
    and s.valid_from<=now() and (s.valid_until is null or s.valid_until>now()))) missing from needed n
 ) deps on true
 where p.status in ('active','beta') or t.tenant_id is not null or p.product_key in ('eventplanr','unipathway','dulcis','skillfinch','xpertjobs')
 ),'[]'::jsonb),
 'providers',(select count(*) from public.provider_bindings where tenant_id=p_tenant and environment='production' and status='active' and last_verified_at<=now()),
 'workflows',(select count(*) from public.automation_workflows where tenant_id=p_tenant and status='active'),
 'pipelines',(select count(*) from public.crm_pipelines where tenant_id=p_tenant and is_active),
 'reception',(select count(*) from public.order_intake_channels where tenant_id=p_tenant and enabled and provider='twilio'),
 'bi',(select count(*) from public.bi_powerbi_connections where tenant_id=p_tenant and user_id=auth.uid() and expires_at>now()),
 'agents',(select count(*) from public.ai_employees where tenant_id=p_tenant and status='approved_configuration'),
 'issues',(select count(*) from public.provisioning_jobs where tenant_id=p_tenant and status in ('failed','blocked')),
 'checked',now());
end $$;
revoke all on function public.factory_workspace_summary(uuid) from public,anon;
grant execute on function public.factory_workspace_summary(uuid) to authenticated;

-- One durable, audited case per workspace/product. No automatic provisioning.
create function public.factory_request_review(p_tenant uuid,p_product text)
returns uuid language plpgsql security definer set search_path='' as $$
declare ticket uuid; label text;
begin
 if auth.uid() is null or not public.has_tenant_role(p_tenant,auth.uid(),array['owner','admin']::public.app_role[])
 then raise exception 'Workspace administrator required' using errcode='42501'; end if;
 select name into strict label from public.product_catalogue where product_key=p_product
 and (status in ('active','beta') or product_key in ('eventplanr','unipathway','dulcis','skillfinch','xpertjobs'));
 perform pg_advisory_xact_lock(hashtextextended(p_tenant::text||':'||p_product,0));
 select case_id into ticket from public.factory_reviews where tenant_id=p_tenant and product_key=p_product;
 if found then return ticket; end if;
 insert into public.cases(tenant_id,title,priority,status) values(p_tenant,'Review integration for '||label,'normal','new') returning id into ticket;
 insert into public.factory_reviews(tenant_id,product_key,case_id,requested_by) values(p_tenant,p_product,ticket,auth.uid());
 insert into public.audit_log(tenant_id,actor,action,entity,entity_id,payload)
 values(p_tenant,auth.uid(),'factory.review.request','case',ticket::text,jsonb_build_object('product',p_product));
 return ticket;
end $$;
revoke all on function public.factory_request_review(uuid,text) from public,anon;
grant execute on function public.factory_request_review(uuid,text) to authenticated;
