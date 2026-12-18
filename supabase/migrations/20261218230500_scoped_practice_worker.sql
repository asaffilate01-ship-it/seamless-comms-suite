BEGIN;
-- One explicit tenant and product per transaction. The caller supplies a stable retry key.
CREATE TABLE public.practice_worker_receipts (
 tenant_id uuid NOT NULL, product_key text NOT NULL, request_id uuid NOT NULL,
 batch_limit integer NOT NULL CHECK(batch_limit BETWEEN 1 AND 100),
 generated integer NOT NULL DEFAULT 0, reminders integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id, product_key, request_id),
 FOREIGN KEY(tenant_id,product_key) REFERENCES public.tenant_products(tenant_id,product_key)
);
ALTER TABLE public.practice_worker_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.practice_worker_receipts FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.practice_worker_receipts TO service_role;
CREATE FUNCTION public.run_scoped_practice_batch(_tenant uuid,_product text,_request uuid,_limit integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rw record; period_end date; period_key text; eid uuid; n integer:=0;
 r record; event_key text; generated_count integer; receipt public.practice_worker_receipts%rowtype;
BEGIN
 IF _request IS NULL OR _limit IS NULL OR _limit NOT BETWEEN 1 AND 100 THEN
  RAISE EXCEPTION 'Invalid practice batch';
 END IF;
 PERFORM 1 FROM public.tenant_products p JOIN public.tenants t ON t.id=p.tenant_id
 JOIN public.tenant_services ts ON ts.tenant_id=p.tenant_id
 WHERE p.tenant_id=_tenant AND p.product_key=_product AND t.status='active' AND p.status='active'
 AND ts.service_key='omniqora.practice-delivery' AND ts.valid_from<=now()
 AND (ts.status='active' OR (ts.status='trial' AND ts.valid_until IS NOT NULL))
 AND (ts.valid_until IS NULL OR ts.valid_until>now()) FOR SHARE OF t,p,ts;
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
  WHERE tenant_id=_tenant AND product_key=_product AND status='active' AND next_period_start<=current_date
  ORDER BY next_period_start,id
  LIMIT LEAST(GREATEST(_limit,1),500)
  FOR UPDATE SKIP LOCKED
 LOOP
  period_end:=CASE rw.recurrence
   WHEN 'monthly' THEN (rw.next_period_start+interval '1 month - 1 day')::date
   WHEN 'quarterly' THEN (rw.next_period_start+interval '3 months - 1 day')::date
   ELSE (rw.next_period_start+interval '1 year - 1 day')::date END;
  period_key:=to_char(rw.next_period_start,'YYYY-MM-DD')||':'||rw.recurrence;
  SELECT public.practice_create_managed_engagement(
   rw.tenant_id,rw.product_key,rw.client_id,rw.template_id,period_key,
   rw.next_period_start,period_end,NULL,
   (period_end::timestamp + make_interval(days=>rw.internal_due_offset_days))::timestamptz,
   (period_end::timestamp + make_interval(days=>rw.external_due_offset_days))::timestamptz
  ) INTO eid;
  UPDATE public.practice_recurring_work SET
   last_generated_period_key=period_key,
   next_period_start=CASE rw.recurrence
    WHEN 'monthly' THEN (rw.next_period_start+interval '1 month')::date
    WHEN 'quarterly' THEN (rw.next_period_start+interval '3 months')::date
    ELSE (rw.next_period_start+interval '1 year')::date END,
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
  LIMIT LEAST(GREATEST(_limit,1),500)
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
COMMIT;
