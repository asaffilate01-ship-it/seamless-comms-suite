-- Reviewed separately from 0040/0041. Requires the broker tables before installation.
CREATE FUNCTION public.server_book_own_fleet(_tenant uuid,_product text,_request uuid,_quote uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fleet$
DECLARE
 r public.delivery_quote_requests%ROWTYPE;
 q public.delivery_quotes%ROWTYPE;
 a public.delivery_provider_accounts%ROWTYPE;
 b public.delivery_broker_jobs%ROWTYPE;
 driver uuid; dispatch_id uuid; point jsonb; lat numeric; lng numeric; seq int:=0;
BEGIN
 IF NOT EXISTS(SELECT FROM public.tenant_products WHERE tenant_id=_tenant AND product_key=_product AND status='active' FOR SHARE)
 OR public.has_tenant_entitlement(_tenant,'omniqora.delivery-broker') IS NOT TRUE
 OR public.has_tenant_entitlement(_tenant,'omniqora.dispatch') IS NOT TRUE
 OR public.has_tenant_entitlement(_tenant,'omniqora.agent') IS NOT TRUE
 THEN RAISE EXCEPTION 'Fleet access denied'; END IF;
 SELECT * INTO r FROM public.delivery_quote_requests
 WHERE id=_request AND tenant_id=_tenant AND product_key=_product FOR UPDATE;
 IF NOT FOUND OR _quote IS NULL OR r.selected_quote_id IS DISTINCT FROM _quote THEN
   RAISE EXCEPTION 'Selection changed';
 END IF;
 IF r.status='booked' THEN
   SELECT * INTO b FROM public.delivery_broker_jobs WHERE request_id=r.id AND tenant_id=_tenant AND product_key=_product
     AND provider_key='own_fleet' AND quote_id=_quote AND dispatch_job_id IS NOT NULL;
   IF NOT FOUND THEN RAISE EXCEPTION 'Booking requires reconciliation'; END IF;
 ELSE
   IF r.status<>'selected' OR btrim(r.external_order_ref)='' OR r.currency !~ '^[A-Z]{3}$'
   THEN RAISE EXCEPTION 'Fresh selection required'; END IF;
   IF r.location_id IS NOT NULL AND NOT EXISTS(SELECT FROM public.tenant_locations WHERE id=r.location_id AND tenant_id=_tenant FOR SHARE)
   THEN RAISE EXCEPTION 'Location unavailable'; END IF;
   SELECT * INTO q FROM public.delivery_quotes WHERE id=_quote AND tenant_id=_tenant AND request_id=r.id
     AND provider_key='own_fleet' AND selected AND available AND expires_at>clock_timestamp() FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Fleet quote unavailable'; END IF;
   SELECT * INTO a FROM public.delivery_provider_accounts WHERE id=q.provider_account_id
    AND tenant_id=_tenant AND product_key=_product AND provider_key='own_fleet' AND account_model='own_fleet'
    AND enabled AND health_status='connected' AND (location_id IS NULL OR location_id=r.location_id) FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Fleet account unavailable'; END IF;
   SELECT d.id INTO driver FROM public.dispatch_agents d
    JOIN public.tenant_members m ON m.tenant_id=d.tenant_id AND m.user_id=d.user_id
    WHERE d.tenant_id=_tenant AND d.product_key=_product AND d.status='available' AND d.agent_role='driver'
     AND m.role::text IN ('owner','admin','agent')
     AND NOT EXISTS (SELECT FROM public.dispatch_jobs j WHERE j.assigned_agent_id=d.id AND j.status NOT IN ('completed','failed','cancelled'))
    ORDER BY d.updated_at,d.id LIMIT 1 FOR UPDATE OF d SKIP LOCKED FOR SHARE OF m;
   IF NOT FOUND THEN RAISE EXCEPTION 'No available linked driver'; END IF;
   UPDATE public.dispatch_agents SET status='busy',updated_at=now() WHERE id=driver;
   INSERT INTO public.dispatch_jobs(tenant_id,product_key,location_id,job_type,status,assigned_agent_id,external_ref,metadata)
   VALUES(_tenant,_product,r.location_id,'delivery','assigned',driver,r.external_order_ref,jsonb_build_object('deliveryBrokerRequestId',r.id))
   RETURNING id INTO dispatch_id;
   FOREACH point IN ARRAY ARRAY[r.pickup,r.dropoff] LOOP
     lat:=coalesce(point->>'lat',point->>'latitude')::numeric;
     lng:=coalesce(point->>'lng',point->>'longitude')::numeric;
     IF lat IS NULL OR lng IS NULL OR lat NOT BETWEEN -90 AND 90 OR lng NOT BETWEEN -180 AND 180
     THEN RAISE EXCEPTION 'Invalid fleet coordinates'; END IF;
     INSERT INTO public.dispatch_job_stops(job_id,tenant_id,position,stop_kind,latitude,longitude,address,contact_name,contact_phone,instructions)
     VALUES(dispatch_id,_tenant,seq,CASE WHEN seq=0 THEN 'pickup' ELSE 'dropoff' END,lat,lng,point->>'address',point->>'contactName',point->>'contactPhone',point->>'instructions');
     seq:=seq+1;
   END LOOP;
   IF q.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'Fleet quote expired'; END IF;
   INSERT INTO public.delivery_broker_jobs(tenant_id,product_key,location_id,request_id,quote_id,provider_account_id,provider_key,
     external_delivery_ref,dispatch_job_id,status,price_minor,currency,courier,booked_at)
   VALUES(_tenant,_product,r.location_id,r.id,q.id,a.id,'own_fleet',dispatch_id::text,dispatch_id,'driver_assigned',
     q.price_minor,r.currency,jsonb_build_object('agentId',driver),now()) RETURNING * INTO b;
   INSERT INTO public.delivery_broker_events(tenant_id,job_id,provider_key,event_type)
    VALUES(_tenant,b.id,'own_fleet','driver_assigned');
   UPDATE public.delivery_quote_requests SET status='booked',updated_at=now() WHERE id=r.id;
 END IF;
 RETURN jsonb_build_object('jobId',b.id,'deliveryRef',b.external_delivery_ref,'provider','own_fleet',
   'trackingUrl',NULL,'priceMinor',b.price_minor,'currency',b.currency);
END $fleet$;
REVOKE ALL ON FUNCTION public.server_book_own_fleet(uuid,text,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.server_book_own_fleet(uuid,text,uuid,uuid) TO service_role;
