CREATE FUNCTION public.delivery_select_best_quote(_request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  req public.delivery_quote_requests%rowtype;
  pol public.delivery_routing_policies%rowtype;
  chosen uuid;
BEGIN
  SELECT * INTO req FROM public.delivery_quote_requests WHERE id=_request FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Delivery quote request not found'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenant_members m JOIN public.tenant_products t ON t.tenant_id=m.tenant_id
      WHERE m.user_id=auth.uid() AND m.tenant_id=req.tenant_id AND m.role IN ('owner','admin')
      AND t.product_key=req.product_key AND t.status='active')
     OR public.has_tenant_entitlement(req.tenant_id,'omniqora.delivery-broker') IS NOT TRUE THEN
    RAISE EXCEPTION 'Delivery broker access denied';
  END IF;

  IF req.status NOT IN ('quoted','selected') THEN RAISE EXCEPTION 'Request is not open for selection'; END IF;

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
      + coalesce(q.delivery_eta_minutes,9999)*coalesce(pol.eta_value_minor_per_minute,5)
      + coalesce(a.priority,100)*10
      + CASE WHEN coalesce(pol.own_fleet_preferred,true) AND q.provider_key='own_fleet' THEN -250 ELSE 0 END
      AS route_score
    FROM public.delivery_quotes q
    JOIN public.delivery_provider_accounts a ON a.id=q.provider_account_id
    WHERE q.request_id=_request
      AND q.tenant_id=req.tenant_id AND a.tenant_id=req.tenant_id AND a.product_key=req.product_key
      AND a.enabled AND a.provider_key=q.provider_key
      AND (a.location_id IS NULL OR a.location_id=req.location_id)
      AND q.available
      AND (q.expires_at IS NULL OR q.expires_at>now())
      AND (pol.max_provider_cost_minor IS NULL OR q.price_minor<=pol.max_provider_cost_minor)
      AND (pol.max_delivery_eta_minutes IS NULL OR q.delivery_eta_minutes<=pol.max_delivery_eta_minutes)
    ORDER BY route_score,q.delivery_eta_minutes NULLS LAST,q.price_minor,q.id
    LIMIT 1
  )
  SELECT id INTO chosen FROM candidates;

  IF chosen IS NULL THEN
    RAISE EXCEPTION 'No eligible delivery quote';
  END IF;

  UPDATE public.delivery_quotes
  SET selected=(id=chosen),
      score=CASE WHEN id=chosen THEN (
        price_minor
        + coalesce(delivery_eta_minutes,9999)*coalesce(pol.eta_value_minor_per_minute,5)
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
