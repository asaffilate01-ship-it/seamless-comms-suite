-- Forward-only hardening after verified Practice baseline. No live activation.
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF to_regprocedure('public.run_scoped_practice_batch(uuid,text,uuid,integer)') IS NULL
 OR to_regclass('public.customer_portal_users') IS NULL
 OR to_regprocedure('public.growth_recompute_customer_metrics(uuid)') IS NULL
 OR to_regprocedure('public.practice_commit_portal_document(uuid,uuid,uuid,text,text,bigint,text,text)') IS NOT NULL
 THEN RAISE EXCEPTION 'Check Practice lifecycle baseline'; END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.growth_recompute_customer_metrics(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.growth_recompute_customer_metrics(uuid) TO authenticated,service_role;

-- Customer portal membership is shared: require active assignment for active
-- membership writes, not a Practice entitlement for unrelated products.
CREATE FUNCTION practice_private.active_portal_product(_tenant uuid,_product text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS (SELECT 1 FROM public.tenant_products p JOIN public.tenants t ON t.id=p.tenant_id
 WHERE p.tenant_id=_tenant AND p.product_key=_product AND p.status='active' AND t.status='active')
$$;
REVOKE ALL ON FUNCTION practice_private.active_portal_product(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION practice_private.active_portal_product(uuid,text) TO authenticated,service_role;
CREATE POLICY "portal active product insert" ON public.customer_portal_users AS RESTRICTIVE
 FOR INSERT TO authenticated WITH CHECK(status<>'active' OR practice_private.active_portal_product(tenant_id,product_key));
CREATE POLICY "portal active product update" ON public.customer_portal_users AS RESTRICTIVE
 FOR UPDATE TO authenticated WITH CHECK(status<>'active' OR practice_private.active_portal_product(tenant_id,product_key));

-- Object storage is separate. The trusted server verifies bytes before upload;
-- the SQL commit atomically creates the record, version, link, response and audit.
-- _actor is the identity from the authenticated SERVER session, never user input.
CREATE FUNCTION public.practice_commit_portal_document(
 _request uuid,_actor uuid,_document uuid,_name text,_mime text,_size bigint,_sha text,_response text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.practice_document_requests%rowtype; path text; existing public.document_records%rowtype;
BEGIN
 IF _actor IS NULL OR _document IS NULL OR _name IS NULL OR length(_name) NOT BETWEEN 1 AND 240
 OR _name ~ '[[:cntrl:]/]' OR position(chr(92) in _name)>0
 OR _mime IS NULL OR _mime NOT IN('application/pdf','image/png','image/jpeg','text/csv')
 OR _size IS NULL OR _size NOT BETWEEN 1 AND 5242880 OR _sha IS NULL OR _sha !~ '^[0-9a-f]{64}$'
 OR COALESCE(length(trim(_response)),0)>10000 THEN RAISE EXCEPTION 'Invalid file metadata'; END IF;
 SELECT * INTO r FROM public.practice_document_requests WHERE id=_request FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Practice document request unavailable'; END IF;
 PERFORM 1 FROM public.tenant_products p JOIN public.tenants t ON t.id=p.tenant_id
 JOIN public.product_services ps ON ps.product_key=p.product_key AND ps.service_key='omniqora.practice-delivery'
 JOIN public.tenant_services ts ON ts.tenant_id=p.tenant_id AND ts.service_key=ps.service_key
 WHERE p.tenant_id=r.tenant_id AND p.product_key=r.product_key AND p.status='active' AND t.status='active'
 AND ts.valid_from<=now() AND (ts.status='active' OR (ts.status='trial' AND ts.valid_until IS NOT NULL))
 AND (ts.valid_until IS NULL OR ts.valid_until>now()) FOR SHARE OF t,p,ps,ts;
 IF NOT FOUND THEN RAISE EXCEPTION 'Active practice assignment required'; END IF;
 PERFORM 1 FROM public.practice_client_portal_access a JOIN public.customer_portal_users u
 ON u.tenant_id=a.tenant_id AND u.product_key=a.product_key AND u.user_id=a.user_id
 WHERE a.tenant_id=r.tenant_id AND a.product_key=r.product_key AND a.client_id=r.client_id
 AND a.user_id=_actor AND a.status='active' AND u.status='active'
 AND a.portal_role IN('client_owner','client_contributor') FOR SHARE OF a,u;
 IF NOT FOUND THEN RAISE EXCEPTION 'Client portal write access required'; END IF;
 path:=r.tenant_id::text||'/'||r.client_id::text||'/'||r.id::text||'/'||_document::text;
 SELECT * INTO existing FROM public.document_records WHERE id=_document;
 IF FOUND THEN
  IF existing.tenant_id=r.tenant_id AND existing.product_key=r.product_key AND existing.subject_type='practice_document_request'
  AND existing.subject_id=r.id::text AND existing.created_by=_actor AND existing.title=_name AND existing.status='active'
  AND EXISTS(SELECT 1 FROM public.document_versions v WHERE v.document_id=_document AND v.tenant_id=r.tenant_id
    AND v.version=1 AND v.storage_ref='practice-client-documents:'||path AND v.checksum_sha256=_sha AND v.size_bytes=_size AND v.mime_type=_mime)
  AND EXISTS(SELECT 1 FROM public.practice_request_documents l WHERE l.request_id=r.id AND l.tenant_id=r.tenant_id AND l.document_id=_document)
  THEN RETURN _document; END IF;
  RAISE EXCEPTION 'Practice upload retry conflict';
 END IF;
 IF r.status NOT IN('outstanding','rejected') THEN RAISE EXCEPTION 'Open practice request required'; END IF;
 INSERT INTO public.document_records(id,tenant_id,product_key,subject_type,subject_id,document_type,title,status,current_version,metadata,created_by)
 VALUES(_document,r.tenant_id,r.product_key,'practice_document_request',r.id::text,'client_upload',_name,'active',1,
 jsonb_build_object('practiceRequestId',r.id,'clientId',r.client_id,'source','client_portal'),_actor);
 INSERT INTO public.document_versions(document_id,tenant_id,version,storage_ref,mime_type,size_bytes,checksum_sha256,metadata,created_by)
 VALUES(_document,r.tenant_id,1,'practice-client-documents:'||path,_mime,_size,_sha,jsonb_build_object('fileName',_name,'bucket','practice-client-documents','storagePath',path),_actor);
 INSERT INTO public.practice_request_documents(tenant_id,request_id,document_id,submitted_by,status)
 VALUES(r.tenant_id,r.id,_document,_actor,'submitted');
 UPDATE public.practice_document_requests SET status='submitted',response_note=NULLIF(trim(_response),''),
 submitted_by=_actor,submitted_at=now(),reviewed_by=NULL,reviewed_at=NULL,updated_at=now() WHERE id=r.id;
 INSERT INTO public.practice_work_audit(tenant_id,product_key,actor_user_id,actor_kind,operation,entity_type,entity_id)
 VALUES(r.tenant_id,r.product_key,_actor,'client','request.submit','document_request',r.id::text);
 RETURN _document;
END $$;
REVOKE ALL ON FUNCTION public.practice_commit_portal_document(uuid,uuid,uuid,text,text,bigint,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.practice_commit_portal_document(uuid,uuid,uuid,text,text,bigint,text,text) TO service_role;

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
 IF _document IS NOT NULL THEN RAISE EXCEPTION 'Use the authorised private upload workflow'; END IF;
 IF COALESCE(length(trim(_response)),0) NOT BETWEEN 1 AND 10000 THEN RAISE EXCEPTION 'Response note required (1–10000 characters)'; END IF;
 UPDATE public.practice_document_requests
 SET status='submitted',response_note=NULLIF(trim(_response),''),submitted_by=auth.uid(),submitted_at=now(),reviewed_by=NULL,reviewed_at=NULL,updated_at=now()
 WHERE id=r.id;
 INSERT INTO public.practice_work_audit(tenant_id,product_key,actor_user_id,actor_kind,operation,entity_type,entity_id)
 VALUES(r.tenant_id,r.product_key,auth.uid(),'client','request.submit','document_request',r.id::text);
END $$;
REVOKE ALL ON FUNCTION public.practice_portal_respond_request(uuid,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.practice_portal_respond_request(uuid,text,uuid) TO authenticated,service_role;

-- Review changes request and current attachment statuses together.
CREATE FUNCTION public.practice_review_document_request(_request uuid,_expected text,_decision text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.practice_document_requests%rowtype;
BEGIN
 SELECT * INTO r FROM public.practice_document_requests WHERE id=_request FOR UPDATE;
 IF NOT FOUND OR auth.uid() IS NULL THEN RAISE EXCEPTION 'Practice request unavailable'; END IF;
 IF NOT practice_private.scope_enabled(r.tenant_id,r.product_key) THEN RAISE EXCEPTION 'Active practice assignment required'; END IF;
 IF NOT (public.is_platform_admin(auth.uid()) OR public.can_write(r.tenant_id,auth.uid())) THEN RAISE EXCEPTION 'Practice review denied'; END IF;
 IF _expected IS DISTINCT FROM r.status OR _decision IS NULL OR NOT (
  (r.status='submitted' AND _decision IN('accepted','rejected','waived')) OR
  (r.status IN('outstanding','rejected') AND _decision='waived')
 ) THEN RAISE EXCEPTION 'Request changed or invalid review decision'; END IF;
 UPDATE public.practice_document_requests SET status=_decision,reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now() WHERE id=r.id;
 UPDATE public.practice_request_documents SET status=CASE WHEN _decision='waived' THEN 'superseded' ELSE _decision END
 WHERE request_id=r.id AND tenant_id=r.tenant_id AND status='submitted';
 INSERT INTO public.practice_work_audit(tenant_id,product_key,actor_user_id,actor_kind,operation,entity_type,entity_id)
 VALUES(r.tenant_id,r.product_key,auth.uid(),'user','request.'||_decision,'document_request',r.id::text);
END $$;
REVOKE ALL ON FUNCTION public.practice_review_document_request(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.practice_review_document_request(uuid,text,text) TO authenticated,service_role;
REVOKE UPDATE,DELETE ON public.practice_document_requests FROM authenticated;
CREATE POLICY "practice request initial state" ON public.practice_document_requests AS RESTRICTIVE
 FOR INSERT TO authenticated WITH CHECK(status='outstanding' AND submitted_by IS NULL AND submitted_at IS NULL AND reviewed_by IS NULL AND reviewed_at IS NULL AND reminder_count=0 AND last_reminder_at IS NULL);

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
 IF _status IS NULL OR _status NOT IN('submitted','viewed','signed','declined','expired','void','failed') THEN RAISE EXCEPTION 'Invalid signature provider status'; END IF;
 IF NULLIF(btrim(r.provider_key),'') IS NULL OR NULLIF(btrim(_provider_ref),'') IS NULL THEN RAISE EXCEPTION 'Configured signature provider and reference required'; END IF;
 IF r.provider_request_ref IS NOT NULL AND r.provider_request_ref IS DISTINCT FROM _provider_ref THEN RAISE EXCEPTION 'Provider reference mismatch'; END IF;
 IF r.status=_status AND r.provider_request_ref=_provider_ref THEN
  IF r.evidence_document_id IS DISTINCT FROM COALESCE(_evidence_document,r.evidence_document_id) THEN RAISE EXCEPTION 'Provider retry conflict'; END IF;
  RETURN;
 END IF;
 IF NOT ((r.status='approved' AND _status='submitted') OR
         (r.status='submitted' AND _status IN ('viewed','signed','declined','expired','void','failed')) OR
         (r.status='viewed' AND _status IN ('signed','declined','expired','void','failed'))) THEN
  RAISE EXCEPTION 'Invalid signature provider transition';
 END IF;
 IF _status='signed' AND (_signed_at IS NULL OR _evidence_document IS NULL) THEN RAISE EXCEPTION 'Signature evidence required'; END IF;
 IF _evidence_document IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.document_records d
  WHERE d.id=_evidence_document AND d.tenant_id=r.tenant_id AND d.product_key=r.product_key
   AND d.status='active' AND d.subject_type='practice_signature_request' AND d.subject_id=r.id::text)
 THEN RAISE EXCEPTION 'Signature evidence scope mismatch'; END IF;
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
 IF _status IS NULL OR _status NOT IN('submitted','accepted','rejected','failed') THEN RAISE EXCEPTION 'Invalid provider submission status'; END IF;
 IF NULLIF(btrim(s.provider_key),'') IS NULL THEN RAISE EXCEPTION 'Configured submission provider required'; END IF;
 IF _status='accepted' AND _evidence_document IS NULL THEN RAISE EXCEPTION 'Authority acceptance evidence required'; END IF;
 IF _evidence_document IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.document_records d WHERE d.id=_evidence_document AND d.tenant_id=s.tenant_id AND d.product_key=s.product_key AND d.status='active' AND d.subject_type='practice_submission' AND d.subject_id=s.id::text) THEN RAISE EXCEPTION 'Submission evidence scope mismatch'; END IF;
 IF s.status=_status AND s.provider_submission_ref IS NOT DISTINCT FROM _provider_ref THEN
  IF s.evidence_document_id IS DISTINCT FROM COALESCE(_evidence_document,s.evidence_document_id) THEN RAISE EXCEPTION 'Provider retry conflict'; END IF;
  RETURN;
 END IF;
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
