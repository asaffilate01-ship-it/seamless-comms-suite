-- Forward-only Practice workspace upgrade. Requires 0011; no live activation.
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF to_regprocedure('public.practice_commit_portal_document(uuid,uuid,uuid,text,text,bigint,text,text)') IS NULL
 OR to_regclass('public.practice_document_upload_receipts') IS NOT NULL
 OR to_regprocedure('public.practice_request_page(uuid,text,uuid,uuid,text,text,integer,integer)') IS NOT NULL
 THEN RAISE EXCEPTION 'Check Practice batch and history baseline'; END IF;
END $$;
CREATE TABLE public.practice_document_upload_receipts(
 batch_id uuid PRIMARY KEY, tenant_id uuid NOT NULL, product_key text NOT NULL,
 request_id uuid NOT NULL, actor_id uuid NOT NULL, manifest jsonb NOT NULL,
 response_sha256 text NOT NULL CHECK(response_sha256 ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(request_id,tenant_id) REFERENCES public.practice_document_requests(id,tenant_id) ON DELETE RESTRICT
);
ALTER TABLE public.practice_document_upload_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.practice_document_upload_receipts FROM PUBLIC,anon,authenticated,service_role;
CREATE INDEX practice_document_requests_history_idx ON public.practice_document_requests(tenant_id,product_key,client_id,due_at,id);

-- Internal helper locks current request, entitlement and membership, then
-- checks complete manifest. No storage or database writes during preflight.
CREATE FUNCTION practice_private.portal_batch_state(_request uuid,_actor uuid,_batch uuid,_files jsonb,_response text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.practice_document_requests%rowtype; receipt public.practice_document_upload_receipts%rowtype; n int; unique_n int; total_bytes bigint; response_hash text;
BEGIN
 IF _actor IS NULL OR _batch IS NULL OR _files IS NULL OR jsonb_typeof(_files)<>'array'
 OR COALESCE(length(trim(_response)),0)>10000 THEN RAISE EXCEPTION 'Invalid batch metadata'; END IF;
 IF jsonb_array_length(_files) NOT BETWEEN 2 AND 5 THEN RAISE EXCEPTION 'Invalid batch file count'; END IF;
 SELECT count(*)::int,count(DISTINCT f.document_id)::int,sum(f.size_bytes)
 INTO n,unique_n,total_bytes FROM jsonb_to_recordset(_files) AS f(document_id uuid,name text,mime_type text,size_bytes bigint,checksum text);
 IF n<>unique_n OR total_bytes IS NULL OR total_bytes NOT BETWEEN 1 AND 5242880 OR EXISTS(
  SELECT 1 FROM jsonb_to_recordset(_files) AS f(document_id uuid,name text,mime_type text,size_bytes bigint,checksum text)
  WHERE f.document_id IS NULL OR f.name IS NULL OR length(f.name) NOT BETWEEN 1 AND 240
   OR f.name ~ '[[:cntrl:]/]' OR position(chr(92) in f.name)>0 OR f.name IN('.','..')
   OR f.mime_type IS NULL OR f.mime_type NOT IN('application/pdf','image/png','image/jpeg','text/csv')
   OR f.size_bytes IS NULL OR f.size_bytes NOT BETWEEN 1 AND 5242880 OR f.checksum IS NULL OR f.checksum !~ '^[0-9a-f]{64}$'
 ) THEN RAISE EXCEPTION 'Invalid batch file metadata'; END IF;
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

 response_hash:=encode(sha256(convert_to(COALESCE(_response,''),'UTF8')),'hex');
 SELECT * INTO receipt FROM public.practice_document_upload_receipts WHERE batch_id=_batch FOR SHARE;
 IF FOUND THEN
  IF receipt.tenant_id<>r.tenant_id OR receipt.product_key<>r.product_key OR receipt.request_id<>r.id OR receipt.actor_id<>_actor
    OR receipt.manifest IS DISTINCT FROM _files OR receipt.response_sha256<>response_hash THEN RAISE EXCEPTION 'Practice batch retry conflict'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_to_recordset(_files) AS f(document_id uuid,name text,mime_type text,size_bytes bigint,checksum text)
    WHERE NOT EXISTS(SELECT 1 FROM public.document_records d
     JOIN public.document_versions v ON v.document_id=d.id AND v.tenant_id=r.tenant_id AND v.version=1
     JOIN public.practice_request_documents l ON l.document_id=d.id AND l.tenant_id=r.tenant_id AND l.request_id=r.id AND l.submitted_by=_actor
     WHERE d.id=f.document_id AND d.tenant_id=r.tenant_id AND d.product_key=r.product_key AND d.subject_type='practice_document_request'
      AND d.subject_id=r.id::text AND d.created_by=_actor AND d.title=f.name AND d.status='active' AND d.current_version=1
      AND v.mime_type=f.mime_type AND v.size_bytes=f.size_bytes AND v.checksum_sha256=f.checksum
      AND v.storage_ref='practice-client-documents:'||r.tenant_id::text||'/'||r.client_id::text||'/'||r.id::text||'/'||d.id::text))
   THEN RAISE EXCEPTION 'Practice batch receipt incomplete'; END IF;
  RETURN 'existing';
 END IF;
 IF r.status NOT IN('outstanding','rejected') THEN RAISE EXCEPTION 'Open practice request required'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_to_recordset(_files) AS f(document_id uuid) JOIN public.document_records d ON d.id=f.document_id)
 THEN RAISE EXCEPTION 'Practice batch retry conflict'; END IF;
 RETURN 'open';
END $$;
REVOKE ALL ON FUNCTION practice_private.portal_batch_state(uuid,uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.practice_preflight_portal_batch(_request uuid,_actor uuid,_batch uuid,_files jsonb,_response text)
RETURNS text LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT practice_private.portal_batch_state(_request,_actor,_batch,_files,_response)
$$;
REVOKE ALL ON FUNCTION public.practice_preflight_portal_batch(uuid,uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.practice_preflight_portal_batch(uuid,uuid,uuid,jsonb,text) TO service_role;

CREATE FUNCTION public.practice_commit_portal_batch(_request uuid,_actor uuid,_batch uuid,_files jsonb,_response text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.practice_document_requests%rowtype; f record; state text; path text; ids jsonb;
BEGIN
 state:=practice_private.portal_batch_state(_request,_actor,_batch,_files,_response);
 SELECT jsonb_agg(item->>'document_id' ORDER BY ord) INTO ids FROM jsonb_array_elements(_files) WITH ORDINALITY a(item,ord);
 IF state='existing' THEN RETURN jsonb_build_object('status','existing','documentIds',ids); END IF;
 SELECT * INTO r FROM public.practice_document_requests WHERE id=_request;
 FOR f IN SELECT * FROM jsonb_to_recordset(_files) AS x(document_id uuid,name text,mime_type text,size_bytes bigint,checksum text)
 LOOP
  path:=r.tenant_id::text||'/'||r.client_id::text||'/'||r.id::text||'/'||f.document_id::text;
  INSERT INTO public.document_records(id,tenant_id,product_key,subject_type,subject_id,document_type,title,status,current_version,metadata,created_by)
  VALUES(f.document_id,r.tenant_id,r.product_key,'practice_document_request',r.id::text,'client_upload',f.name,'active',1,
    jsonb_build_object('practiceRequestId',r.id,'clientId',r.client_id,'source','client_portal','batchId',_batch),_actor);
  INSERT INTO public.document_versions(document_id,tenant_id,version,storage_ref,mime_type,size_bytes,checksum_sha256,metadata,created_by)
  VALUES(f.document_id,r.tenant_id,1,'practice-client-documents:'||path,f.mime_type,f.size_bytes,f.checksum,
    jsonb_build_object('fileName',f.name,'bucket','practice-client-documents','storagePath',path),_actor);
  INSERT INTO public.practice_request_documents(tenant_id,request_id,document_id,submitted_by,status)
  VALUES(r.tenant_id,r.id,f.document_id,_actor,'submitted');
 END LOOP;
 UPDATE public.practice_document_requests SET status='submitted',response_note=NULLIF(trim(_response),''),
 submitted_by=_actor,submitted_at=now(),reviewed_by=NULL,reviewed_at=NULL,updated_at=now() WHERE id=r.id;
 INSERT INTO public.practice_work_audit(tenant_id,product_key,actor_user_id,actor_kind,operation,entity_type,entity_id)
 VALUES(r.tenant_id,r.product_key,_actor,'client','request.submit','document_request',r.id::text);
 INSERT INTO public.practice_document_upload_receipts(batch_id,tenant_id,product_key,request_id,actor_id,manifest,response_sha256)
 VALUES(_batch,r.tenant_id,r.product_key,r.id,_actor,_files,encode(sha256(convert_to(COALESCE(_response,''),'UTF8')),'hex'));
 RETURN jsonb_build_object('status','committed','documentIds',ids);
END $$;
REVOKE ALL ON FUNCTION public.practice_commit_portal_batch(uuid,uuid,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.practice_commit_portal_batch(uuid,uuid,uuid,jsonb,text) TO service_role;

-- Invoker rights preserve all existing row policies. A portal identity must
-- supply its exact client; only tenant members may use a cross-client queue.
CREATE FUNCTION public.practice_request_page(_tenant uuid,_product text,_client uuid,_engagement uuid,_filter text,_search text,_offset integer,_limit integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT practice_private.scope_enabled(_tenant,_product) THEN RAISE EXCEPTION 'Practice history unavailable'; END IF;
 IF NOT (public.is_platform_admin(auth.uid()) OR public.is_tenant_member(_tenant,auth.uid())) AND NOT EXISTS(
  SELECT 1 FROM public.practice_client_portal_access a WHERE a.tenant_id=_tenant AND a.product_key=_product
   AND a.client_id=_client AND a.user_id=auth.uid() AND a.status='active'
   AND practice_private.portal_user_active(a.tenant_id,a.product_key,a.user_id)
 ) THEN RAISE EXCEPTION 'Practice history unavailable'; END IF;
 IF _filter IS NULL OR _filter NOT IN('action','submitted','outstanding','rejected','overdue','accepted','waived','all')
 OR _offset IS NULL OR _offset NOT BETWEEN 0 AND 1000000 OR _limit IS NULL OR _limit NOT BETWEEN 1 AND 100
 OR COALESCE(length(_search),0)>200 THEN RAISE EXCEPTION 'Invalid history query'; END IF;
 WITH scope_rows AS MATERIALIZED (
  SELECT r.id,r.client_id,r.engagement_id,r.title,r.description,r.status,r.due_at,r.response_note,r.submitted_at,r.reviewed_at,
   c.display_name AS "clientName",c.client_ref AS "clientRef",
   (r.status IN('outstanding','rejected') AND COALESCE(r.due_at<now(),false)) AS overdue,
   CASE WHEN r.status='submitted' THEN 0
    WHEN r.status IN('outstanding','rejected') AND r.due_at<now() THEN 1
    WHEN r.status='rejected' THEN 2 WHEN r.status='outstanding' THEN 3 ELSE 4 END AS priority
  FROM public.practice_document_requests r JOIN public.practice_clients c
   ON c.id=r.client_id AND c.tenant_id=r.tenant_id AND c.product_key=r.product_key
  WHERE r.tenant_id=_tenant AND r.product_key=_product AND (_client IS NULL OR r.client_id=_client)
   AND (_engagement IS NULL OR r.engagement_id=_engagement)
 ), filtered AS MATERIALIZED (
  SELECT s.* FROM scope_rows s WHERE (_filter='all' OR (_filter='action' AND s.status IN('outstanding','rejected','submitted'))
   OR (_filter='overdue' AND s.overdue) OR s.status=_filter)
   AND NOT EXISTS(SELECT 1 FROM regexp_split_to_table(lower(trim(COALESCE(_search,''))), '[[:space:]]+') AS x(term)
    WHERE x.term<>'' AND strpos(lower(concat_ws(' ',s.title,s.description,s."clientName",s."clientRef")),x.term)=0)
 ), page AS (
  SELECT * FROM filtered ORDER BY priority,due_at NULLS LAST,title,id OFFSET _offset LIMIT _limit
 )
 SELECT jsonb_build_object('rows',COALESCE((SELECT jsonb_agg(to_jsonb(p)-'priority'-'overdue' ORDER BY p.priority,p.due_at NULLS LAST,p.title,p.id) FROM page p),'[]'::jsonb),
  'total',(SELECT count(*) FROM scope_rows),'matched',(SELECT count(*) FROM filtered),
  'counts',(SELECT jsonb_build_object('action',count(*) FILTER(WHERE status IN('outstanding','rejected','submitted')),
    'open',count(*) FILTER(WHERE status IN('outstanding','rejected')),'submitted',count(*) FILTER(WHERE status='submitted'),
    'overdue',count(*) FILTER(WHERE overdue)) FROM scope_rows))
 INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.practice_request_page(uuid,text,uuid,uuid,text,text,integer,integer) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.practice_request_page(uuid,text,uuid,uuid,text,text,integer,integer) TO authenticated;
