-- Server-only delivery broker. Register an inert own-fleet catalogue option only. No accounts, entitlements, customers or credentials.
SET LOCAL lock_timeout='4s';
INSERT INTO public.integration_provider_catalogue(provider_key,display_name,provider_family,status)
VALUES ('own_fleet','Own fleet','delivery','planned') ON CONFLICT(provider_key) DO NOTHING;

CREATE TABLE public.delivery_provider_accounts(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
  location_id uuid REFERENCES public.tenant_locations(id) ON DELETE CASCADE,
  provider_key text NOT NULL REFERENCES public.integration_provider_catalogue(provider_key) ON DELETE RESTRICT,
  account_model text NOT NULL DEFAULT 'merchant_account'
    CHECK(account_model IN('merchant_account','platform_managed','own_fleet')),
  external_account_ref text,
  credential_handle text,
  enabled boolean NOT NULL DEFAULT false,
  priority integer NOT NULL DEFAULT 100 CHECK(priority BETWEEN 0 AND 10000),
  health_status text NOT NULL DEFAULT 'not_checked'
    CHECK(health_status IN('not_checked','testing','connected','degraded','disabled','blocked')),
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_health_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,product_key,location_id,provider_key,account_model)
);

CREATE TABLE public.delivery_routing_policies(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
  location_id uuid REFERENCES public.tenant_locations(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Default',
  enabled boolean NOT NULL DEFAULT true,
  own_fleet_preferred boolean NOT NULL DEFAULT true,
  own_fleet_effective_cost_minor bigint CHECK(own_fleet_effective_cost_minor IS NULL OR own_fleet_effective_cost_minor>=0),
  max_provider_cost_minor bigint CHECK(max_provider_cost_minor IS NULL OR max_provider_cost_minor>=0),
  max_delivery_eta_minutes integer CHECK(max_delivery_eta_minutes IS NULL OR max_delivery_eta_minutes>0),
  eta_value_minor_per_minute integer NOT NULL DEFAULT 5 CHECK(eta_value_minor_per_minute>=0),
  fastest_within_cost_delta_minor integer NOT NULL DEFAULT 50 CHECK(fastest_within_cost_delta_minor>=0),
  require_manager_above_minor bigint CHECK(require_manager_above_minor IS NULL OR require_manager_above_minor>=0),
  rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,product_key,location_id,name)
);

CREATE TABLE public.delivery_quote_requests(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
  location_id uuid REFERENCES public.tenant_locations(id) ON DELETE RESTRICT,
  external_order_ref text NOT NULL,
  fulfilment_context text NOT NULL DEFAULT 'delivery',
  pickup jsonb NOT NULL,
  dropoff jsonb NOT NULL,
  ready_at timestamptz,
  order_value_minor bigint NOT NULL DEFAULT 0 CHECK(order_value_minor>=0),
  currency text NOT NULL DEFAULT 'GBP',
  status text NOT NULL DEFAULT 'pending'
    CHECK(status IN('pending','quoting','quoted','selected','booking','booked','cancelled','failed','expired')),
  selected_quote_id uuid,
  requested_by text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,product_key,external_order_ref)
);

CREATE TABLE public.delivery_quotes(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  request_id uuid NOT NULL REFERENCES public.delivery_quote_requests(id) ON DELETE CASCADE,
  provider_account_id uuid REFERENCES public.delivery_provider_accounts(id) ON DELETE SET NULL,
  provider_key text NOT NULL REFERENCES public.integration_provider_catalogue(provider_key) ON DELETE RESTRICT,
  provider_quote_ref text NOT NULL,
  price_minor bigint NOT NULL CHECK(price_minor>=0),
  pickup_eta_minutes integer CHECK(pickup_eta_minutes IS NULL OR pickup_eta_minutes>=0),
  delivery_eta_minutes integer CHECK(delivery_eta_minutes IS NULL OR delivery_eta_minutes>=0),
  expires_at timestamptz,
  available boolean NOT NULL DEFAULT true,
  selected boolean NOT NULL DEFAULT false,
  score numeric,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(request_id,provider_key,provider_quote_ref)
);


ALTER TABLE public.delivery_quote_requests
  ADD CONSTRAINT delivery_quote_requests_selected_quote_id_fkey
  FOREIGN KEY(selected_quote_id) REFERENCES public.delivery_quotes(id) ON DELETE SET NULL;

CREATE TABLE public.delivery_broker_jobs(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
  location_id uuid REFERENCES public.tenant_locations(id) ON DELETE RESTRICT,
  request_id uuid NOT NULL UNIQUE REFERENCES public.delivery_quote_requests(id) ON DELETE CASCADE,
  quote_id uuid REFERENCES public.delivery_quotes(id) ON DELETE SET NULL,
  provider_account_id uuid REFERENCES public.delivery_provider_accounts(id) ON DELETE SET NULL,
  provider_key text NOT NULL REFERENCES public.integration_provider_catalogue(provider_key) ON DELETE RESTRICT,
  external_delivery_ref text,
  dispatch_job_id uuid REFERENCES public.dispatch_jobs(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'requested'
    CHECK(status IN(
      'requested','accepted','driver_assigned','arriving_pickup','picked_up',
      'arriving_dropoff','delivered','cancelled','failed'
    )),
  price_minor bigint CHECK(price_minor IS NULL OR price_minor>=0),
  currency text NOT NULL DEFAULT 'GBP',
  tracking_url text,
  courier jsonb NOT NULL DEFAULT '{}'::jsonb,
  proof_of_delivery jsonb NOT NULL DEFAULT '{}'::jsonb,
  booked_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.delivery_broker_events(
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES public.delivery_broker_jobs(id) ON DELETE CASCADE,
  provider_key text NOT NULL,
  event_type text NOT NULL,
  external_event_ref text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX delivery_broker_event_dedupe_idx
  ON public.delivery_broker_events(provider_key,external_event_ref)
  WHERE external_event_ref IS NOT NULL;



CREATE INDEX broker_requests_scope ON public.delivery_quote_requests(tenant_id,product_key,status,updated_at);
CREATE INDEX broker_events_job ON public.delivery_broker_events(tenant_id,job_id,created_at);
CREATE UNIQUE INDEX broker_provider_ref ON public.delivery_broker_jobs(provider_account_id,external_delivery_ref) WHERE external_delivery_ref IS NOT NULL;
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['delivery_provider_accounts','delivery_routing_policies','delivery_quote_requests','delivery_quotes','delivery_broker_jobs','delivery_broker_events'] LOOP
   EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
   EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC,anon,authenticated,service_role',t);
   EXECUTE format('GRANT SELECT ON TABLE public.%I TO service_role',t);
 END LOOP;
END $$;
CREATE FUNCTION public.server_start_delivery_quotes(_tenant uuid,_product text,_request uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ 
DECLARE r public.delivery_quote_requests%ROWTYPE;
BEGIN
 SELECT * INTO r FROM public.delivery_quote_requests WHERE id=_request AND tenant_id=_tenant AND product_key=_product FOR UPDATE;
 IF NOT FOUND OR public.has_tenant_entitlement(_tenant,'omniqora.delivery-broker') IS NOT TRUE
 OR NOT EXISTS(SELECT FROM public.tenant_products WHERE tenant_id=_tenant AND product_key=_product AND status='active')
 OR NOT (r.status IN ('pending','failed','expired')
 OR (r.status='selected' AND EXISTS(SELECT FROM public.delivery_quotes WHERE id=r.selected_quote_id AND request_id=r.id AND expires_at<=clock_timestamp()))
 OR (r.status IN ('quoting','quoted') AND r.updated_at<now()-interval '2 minutes'))
 THEN RAISE EXCEPTION 'Quote request unavailable'; END IF;
 UPDATE public.delivery_quotes SET available=false,selected=false WHERE request_id=r.id;
 UPDATE public.delivery_quote_requests SET status='quoting',selected_quote_id=NULL,updated_at=now() WHERE id=r.id;
 RETURN r.id;
END $$;
REVOKE ALL ON FUNCTION public.server_start_delivery_quotes(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.server_start_delivery_quotes(uuid,text,uuid) TO service_role;

CREATE FUNCTION public.delivery_create_quote_request(_tenant uuid,_product text,_location uuid,_external_order_ref text,
 _pickup jsonb,_dropoff jsonb,_ready_at timestamptz,_order_value_minor bigint,_currency text,_metadata jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.delivery_quote_requests%ROWTYPE;
BEGIN
 IF NOT EXISTS(SELECT FROM public.tenant_products WHERE tenant_id=_tenant AND product_key=_product AND status='active' FOR SHARE)
 OR public.has_tenant_entitlement(_tenant,'omniqora.delivery-broker') IS NOT TRUE
 OR (_location IS NOT NULL AND NOT EXISTS(SELECT FROM public.tenant_locations WHERE id=_location AND tenant_id=_tenant FOR SHARE))
 THEN RAISE EXCEPTION 'Broker access denied'; END IF;
 IF length(btrim(_external_order_ref)) NOT BETWEEN 1 AND 200 OR _currency !~ '^[A-Z]{3}$' OR jsonb_typeof(_pickup)<>'object'
 OR jsonb_typeof(_dropoff)<>'object' OR jsonb_typeof(_metadata)<>'object' THEN RAISE EXCEPTION 'Invalid quote request'; END IF;
 INSERT INTO public.delivery_quote_requests(tenant_id,product_key,location_id,external_order_ref,pickup,dropoff,ready_at,order_value_minor,currency,metadata)
 VALUES(_tenant,_product,_location,btrim(_external_order_ref),_pickup,_dropoff,_ready_at,_order_value_minor,_currency,_metadata)
 ON CONFLICT(tenant_id,product_key,external_order_ref) DO NOTHING;
 SELECT * INTO STRICT r FROM public.delivery_quote_requests WHERE tenant_id=_tenant AND product_key=_product AND external_order_ref=btrim(_external_order_ref) FOR UPDATE;
 IF (r.location_id,r.pickup,r.dropoff,r.ready_at,r.order_value_minor,r.currency,r.metadata) IS DISTINCT FROM
   (_location,_pickup,_dropoff,_ready_at,_order_value_minor,_currency,_metadata) THEN RAISE EXCEPTION 'Order reference already used'; END IF;
 RETURN r.id;
END $$;

CREATE FUNCTION public.server_record_delivery_quote(_request uuid,_provider_account uuid,_provider text,_quote_ref text,
 _price bigint,_pickup_eta int,_delivery_eta int,_expires_at timestamptz,_available boolean,_raw jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.delivery_quote_requests%ROWTYPE; result uuid;
BEGIN
 SELECT * INTO r FROM public.delivery_quote_requests WHERE id=_request AND status IN ('quoting','quoted') FOR UPDATE;
 IF NOT FOUND OR public.has_tenant_entitlement(r.tenant_id,'omniqora.delivery-broker') IS NOT TRUE
 OR NOT EXISTS(SELECT FROM public.tenant_products WHERE tenant_id=r.tenant_id AND product_key=r.product_key AND status='active')
 OR NOT EXISTS(SELECT FROM public.delivery_provider_accounts WHERE id=_provider_account AND tenant_id=r.tenant_id
 AND product_key=r.product_key AND provider_key=_provider AND enabled AND health_status='connected'
 AND (location_id IS NULL OR location_id=r.location_id) FOR SHARE) THEN RAISE EXCEPTION 'Ineligible quote'; END IF;
 IF _expires_at IS NULL OR _expires_at<=clock_timestamp() OR _available IS NOT TRUE OR _pickup_eta IS NULL OR _delivery_eta IS NULL
 OR _delivery_eta<_pickup_eta OR length(btrim(_quote_ref)) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Invalid offer'; END IF;
 INSERT INTO public.delivery_quotes(request_id,tenant_id,provider_account_id,provider_key,provider_quote_ref,price_minor,pickup_eta_minutes,delivery_eta_minutes,expires_at,available,raw)
 VALUES(r.id,r.tenant_id,_provider_account,_provider,_quote_ref,_price,_pickup_eta,_delivery_eta,_expires_at,true,jsonb_build_object('currency',r.currency)) RETURNING id INTO result;
 UPDATE public.delivery_quote_requests SET status='quoted',updated_at=now() WHERE id=r.id;
 RETURN result;
END $$;
CREATE FUNCTION public.delivery_select_best_quote(_request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  req public.delivery_quote_requests%rowtype;
  pol public.delivery_routing_policies%rowtype;
  chosen uuid;
BEGIN
  SELECT * INTO req FROM public.delivery_quote_requests WHERE id=_request FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Delivery quote request not found'; END IF;
  IF NOT EXISTS(SELECT FROM public.tenant_products WHERE tenant_id=req.tenant_id AND product_key=req.product_key AND status='active')
     OR public.has_tenant_entitlement(req.tenant_id,'omniqora.delivery-broker') IS NOT TRUE THEN
    RAISE EXCEPTION 'Delivery broker access denied';
  END IF;
  IF req.status NOT IN ('quoting','quoted','selected') THEN RAISE EXCEPTION 'Request is not open for selection'; END IF;

  SELECT * INTO pol
  FROM public.delivery_routing_policies
  WHERE tenant_id=req.tenant_id
    AND product_key=req.product_key
    AND enabled
    AND (location_id=req.location_id OR location_id IS NULL)
  ORDER BY (location_id IS NOT NULL) DESC,updated_at DESC
  LIMIT 1;

  WITH candidates AS (
    SELECT q.id,
      q.price_minor
      + coalesce(q.delivery_eta_minutes,9999)::numeric*coalesce(pol.eta_value_minor_per_minute,5)
      + coalesce(a.priority,100)*10
      + CASE WHEN coalesce(pol.own_fleet_preferred,true) AND q.provider_key='own_fleet' THEN -250 ELSE 0 END
      AS route_score
    FROM public.delivery_quotes q
    JOIN public.delivery_provider_accounts a ON a.id=q.provider_account_id
    WHERE q.request_id=_request
      AND q.tenant_id=req.tenant_id AND a.tenant_id=req.tenant_id AND a.product_key=req.product_key
      AND a.enabled AND a.health_status='connected' AND a.provider_key=q.provider_key
      AND (a.location_id IS NULL OR a.location_id=req.location_id)
      AND q.available
      AND q.expires_at>clock_timestamp()
      AND (pol.require_manager_above_minor IS NULL OR q.price_minor<=pol.require_manager_above_minor)
      AND (pol.max_provider_cost_minor IS NULL OR q.price_minor<=pol.max_provider_cost_minor)
      AND (pol.max_delivery_eta_minutes IS NULL OR q.delivery_eta_minutes<=pol.max_delivery_eta_minutes)
    ORDER BY route_score,q.delivery_eta_minutes NULLS LAST,q.price_minor,q.id
    LIMIT 1
  )
  SELECT id INTO chosen FROM candidates;

  IF chosen IS NULL THEN
    UPDATE public.delivery_quote_requests SET status='failed',selected_quote_id=NULL,updated_at=now() WHERE id=_request;
    UPDATE public.delivery_quotes SET selected=false,available=false WHERE request_id=_request;
    RETURN NULL;
  END IF;

  UPDATE public.delivery_quotes
  SET selected=(id=chosen),
      score=CASE WHEN id=chosen THEN (
        price_minor
        + coalesce(delivery_eta_minutes,9999)::numeric*coalesce(pol.eta_value_minor_per_minute,5)
        + coalesce((SELECT priority FROM public.delivery_provider_accounts a WHERE a.id=provider_account_id),100)*10
        + CASE WHEN coalesce(pol.own_fleet_preferred,true) AND provider_key='own_fleet' THEN -250 ELSE 0 END
      ) ELSE score END
  WHERE request_id=_request;

  UPDATE public.delivery_quote_requests
  SET selected_quote_id=chosen,status='selected',updated_at=now()
  WHERE id=_request;

  RETURN chosen;
END $$;

REVOKE ALL ON FUNCTION public.delivery_select_best_quote(uuid) FROM PUBLIC,anon,authenticated;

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
   IF public.delivery_select_best_quote(r.id) IS DISTINCT FROM q.id THEN RAISE EXCEPTION 'Fleet policy changed'; END IF;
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

CREATE FUNCTION public.server_claim_delivery_quote(_request uuid,_quote uuid,_tenant uuid,_product text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.delivery_quote_requests%ROWTYPE;
BEGIN
 SELECT * INTO r FROM public.delivery_quote_requests WHERE id=_request AND tenant_id=_tenant AND product_key=_product
 AND selected_quote_id=_quote AND status='selected' FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT FROM public.delivery_quotes WHERE id=_quote AND request_id=r.id AND provider_key<>'own_fleet' AND selected)
 THEN RAISE EXCEPTION 'Booking already claimed or selection changed'; END IF;
 IF public.delivery_select_best_quote(r.id) IS DISTINCT FROM _quote THEN RAISE EXCEPTION 'Provider policy changed'; END IF;
 UPDATE public.delivery_quote_requests SET status='booking',updated_at=now() WHERE id=r.id;
 RETURN r.id;
END $$;

CREATE FUNCTION public.server_upsert_delivery_broker_job(_request uuid,_quote uuid,_provider_account uuid,_provider text,
 _external_delivery_ref text,_dispatch_job uuid,_status text,_price bigint,_currency text,_tracking_url text,_courier jsonb,_metadata jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.delivery_quote_requests%ROWTYPE; result uuid;
BEGIN
 SELECT * INTO r FROM public.delivery_quote_requests WHERE id=_request AND selected_quote_id=_quote AND currency=_currency FOR UPDATE;
 IF NOT FOUND OR _status IS DISTINCT FROM 'accepted' OR _provider='own_fleet' OR _dispatch_job IS NOT NULL
 OR _external_delivery_ref IS NULL OR length(btrim(_external_delivery_ref)) NOT BETWEEN 1 AND 200
 OR NOT EXISTS(SELECT FROM public.delivery_quotes WHERE id=_quote AND request_id=r.id AND tenant_id=r.tenant_id AND selected
 AND provider_account_id=_provider_account AND provider_key=_provider AND price_minor=_price)
 THEN RAISE EXCEPTION 'Booking mismatch'; END IF;
 IF r.status='booked' THEN
   SELECT id INTO STRICT result FROM public.delivery_broker_jobs WHERE request_id=r.id AND quote_id=_quote AND external_delivery_ref=_external_delivery_ref;
   RETURN result;
 END IF;
 IF r.status<>'booking' THEN RAISE EXCEPTION 'Claim required'; END IF;
 INSERT INTO public.delivery_broker_jobs(tenant_id,product_key,location_id,request_id,quote_id,provider_account_id,provider_key,external_delivery_ref,status,price_minor,currency,tracking_url,courier,booked_at)
 VALUES(r.tenant_id,r.product_key,r.location_id,r.id,_quote,_provider_account,_provider,_external_delivery_ref,'accepted',_price,r.currency,
 CASE WHEN _tracking_url LIKE 'https://%' THEN _tracking_url END,_courier,now()) RETURNING id INTO result;
 INSERT INTO public.delivery_broker_events(tenant_id,job_id,provider_key,event_type) VALUES(r.tenant_id,result,_provider,'accepted');
 UPDATE public.delivery_quote_requests SET status='booked',updated_at=now() WHERE id=r.id;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.delivery_create_quote_request(uuid,text,uuid,text,jsonb,jsonb,timestamptz,bigint,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.delivery_create_quote_request(uuid,text,uuid,text,jsonb,jsonb,timestamptz,bigint,text,jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.server_record_delivery_quote(uuid,uuid,text,text,bigint,integer,integer,timestamptz,boolean,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.server_record_delivery_quote(uuid,uuid,text,text,bigint,integer,integer,timestamptz,boolean,jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.delivery_select_best_quote(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.delivery_select_best_quote(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.server_book_own_fleet(uuid,text,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.server_book_own_fleet(uuid,text,uuid,uuid) TO service_role;
REVOKE ALL ON FUNCTION public.server_upsert_delivery_broker_job(uuid,uuid,uuid,text,text,uuid,text,bigint,text,text,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.server_upsert_delivery_broker_job(uuid,uuid,uuid,text,text,uuid,text,bigint,text,text,jsonb,jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.server_claim_delivery_quote(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.server_claim_delivery_quote(uuid,uuid,uuid,text) TO service_role;
