-- Candidate only. Operator explicitly confirms the recommendation.
-- Keep execute closed until the deployment has an audited caller and lifecycle.
CREATE FUNCTION public.dispatch_assign_job(_job uuid,_agent uuid,_vehicle uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE j public.dispatch_jobs%ROWTYPE;
BEGIN
 SELECT * INTO j FROM public.dispatch_jobs WHERE id=_job FOR UPDATE;
 IF NOT FOUND OR auth.uid() IS NULL OR NOT EXISTS (
  SELECT 1 FROM public.tenant_members m JOIN public.tenant_products t ON t.tenant_id=m.tenant_id
  WHERE m.user_id=auth.uid() AND m.tenant_id=j.tenant_id AND m.role IN ('owner','admin')
  AND t.product_key=j.product_key AND t.status='active'
 ) OR public.has_tenant_entitlement(j.tenant_id,'omniqora.dispatch') IS NOT TRUE THEN
   RAISE EXCEPTION 'Dispatch access denied';
 END IF;
 IF j.status<>'unassigned' OR j.assigned_agent_id IS NOT NULL OR j.assigned_vehicle_id IS NOT NULL
    OR j.capacity_demand<0 OR NOT EXISTS (
       SELECT 1 FROM public.dispatch_job_stops s WHERE s.job_id=j.id AND s.tenant_id=j.tenant_id
    ) THEN RAISE EXCEPTION 'Job is not assignable'; END IF;
 UPDATE public.dispatch_agents SET status='busy',updated_at=now()
 WHERE id=_agent AND tenant_id=j.tenant_id AND product_key=j.product_key AND status='available'
 AND skills @> j.required_skills AND coalesce(capacity,0)>=coalesce(j.capacity_demand,0);
 IF NOT FOUND THEN RAISE EXCEPTION 'No eligible agent'; END IF;
 IF _vehicle IS NOT NULL THEN
  UPDATE public.dispatch_vehicles SET status='assigned',updated_at=now()
  WHERE id=_vehicle AND tenant_id=j.tenant_id AND product_key=j.product_key AND status='available'
  AND (cardinality(j.required_vehicle_types)=0 OR vehicle_type=ANY(j.required_vehicle_types))
  AND coalesce(capacity,0)>=coalesce(j.capacity_demand,0);
  IF NOT FOUND THEN RAISE EXCEPTION 'No eligible vehicle'; END IF;
 ELSIF cardinality(j.required_vehicle_types)>0 THEN
  RAISE EXCEPTION 'Vehicle required';
 END IF;
 UPDATE public.dispatch_jobs SET status='assigned',assigned_agent_id=_agent,
 assigned_vehicle_id=_vehicle,updated_at=now() WHERE id=_job;
END $$;
REVOKE ALL ON FUNCTION public.dispatch_assign_job(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
