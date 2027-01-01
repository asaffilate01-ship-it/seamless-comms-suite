-- Extend the restricted 0031 foundation. Signed-in users get no direct table privileges.
SET LOCAL lock_timeout='3s';
CREATE TABLE public.dispatch_job_stops(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),job_id uuid NOT NULL REFERENCES public.dispatch_jobs(id) ON DELETE CASCADE,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,position integer NOT NULL,stop_kind text NOT NULL CHECK(stop_kind IN('pickup','dropoff','service','return')),
 latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90),longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 address text,contact_name text,contact_phone text,instructions text,window_start timestamptz,window_end timestamptz,service_seconds integer NOT NULL DEFAULT 0,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','arrived','completed','skipped','failed')),metadata jsonb NOT NULL DEFAULT '{}'::jsonb,UNIQUE(job_id,position));

CREATE TABLE public.dispatch_field_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 actor_id uuid NOT NULL, subject_id uuid NOT NULL, action text NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.dispatch_position_latest(
 job_id uuid PRIMARY KEY REFERENCES public.dispatch_jobs(id) ON DELETE CASCADE,
 agent_id uuid NOT NULL REFERENCES public.dispatch_agents(id),
 latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 accuracy double precision CHECK(accuracy BETWEEN 0 AND 100000), observed_at timestamptz NOT NULL
);
CREATE TABLE public.dispatch_attestations(
 job_id uuid PRIMARY KEY REFERENCES public.dispatch_jobs(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL, recipient text NOT NULL CHECK(length(btrim(recipient)) BETWEEN 2 AND 160),
 note text CHECK(length(note)<=1000), recorded_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.dispatch_job_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispatch_field_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispatch_position_latest ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispatch_attestations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.dispatch_job_stops,public.dispatch_field_events,public.dispatch_position_latest,public.dispatch_attestations FROM PUBLIC,anon,authenticated;
CREATE INDEX dispatch_by_agent ON public.dispatch_jobs(tenant_id,assigned_agent_id,status);
CREATE INDEX dispatch_by_product ON public.dispatch_jobs(tenant_id,product_key,created_at DESC);
CREATE UNIQUE INDEX dispatch_member_once ON public.dispatch_agents(tenant_id,product_key,user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX dispatch_plate_once ON public.dispatch_vehicles(tenant_id,product_key,upper(btrim(registration))) WHERE registration IS NOT NULL;

CREATE FUNCTION public.field_desk(_tenant uuid,_action text,_input jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $field$
DECLARE
 actor_id_value uuid:=auth.uid();role_name text; is_field boolean:=_action IN ('mine','progress','position','attest');
 product text:=_input->>'productKey'; subject uuid; target uuid; driver uuid; vehicle uuid;
 j public.dispatch_jobs%ROWTYPE; stop jsonb; seq integer:=0; next_state text:=_input->>'status';
 dropoff boolean; observed timestamptz; jobs jsonb;
BEGIN
 SELECT role::text INTO role_name FROM public.tenant_members WHERE tenant_id=_tenant AND user_id=actor_id_value FOR SHARE;
 IF actor_id_value IS NULL OR role_name IS NULL OR role_name NOT IN ('admin','owner','agent')
   OR (NOT is_field AND role_name NOT IN ('admin','owner'))
   OR public.has_tenant_entitlement(_tenant,'omniqora.dispatch') IS NOT TRUE
   OR (is_field AND public.has_tenant_entitlement(_tenant,'omniqora.agent') IS NOT TRUE)
 THEN RAISE EXCEPTION 'Dispatch access denied'; END IF;
 IF _action IS NULL OR jsonb_typeof(_input) IS DISTINCT FROM 'object' OR octet_length(_input::text)>65536 THEN RAISE EXCEPTION 'Invalid request'; END IF;
 IF _action IN ('board','mine') THEN
  SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC),'[]') INTO jobs FROM (
   SELECT d.id,d.tenant_id,d.product_key,d.status,d.job_type,d.external_ref,d.priority,d.scheduled_at,d.created_at,
    d.assigned_agent_id,d.assigned_vehicle_id,d.required_skills,d.required_vehicle_types,d.capacity_demand,
    EXISTS(SELECT 1 FROM public.dispatch_attestations a WHERE a.job_id=d.id) AS attested,
    (SELECT jsonb_agg(jsonb_build_object('id',s.id,'position',s.position,'address',s.address,'stop_kind',s.stop_kind,
      'latitude',s.latitude,'longitude',s.longitude,'instructions',s.instructions) ORDER BY s.position)
     FROM public.dispatch_job_stops s WHERE s.job_id=d.id AND s.tenant_id=_tenant) AS stops,
    (SELECT jsonb_build_object('observedAt',p.observed_at,'latitude',p.latitude,'longitude',p.longitude,'accuracy',p.accuracy)
     FROM public.dispatch_position_latest p WHERE p.job_id=d.id AND p.agent_id=d.assigned_agent_id AND p.observed_at>now()-interval '15 minutes') AS position
   FROM public.dispatch_jobs d
   WHERE d.tenant_id=_tenant AND EXISTS(SELECT FROM public.tenant_products t WHERE t.tenant_id=_tenant AND t.product_key=d.product_key AND t.status='active')
    AND (NOT is_field OR (d.status NOT IN ('completed','cancelled','failed') AND EXISTS(
     SELECT FROM public.dispatch_agents a WHERE a.id=d.assigned_agent_id AND a.tenant_id=_tenant AND a.product_key=d.product_key
       AND a.user_id=auth.uid() AND a.status='busy')))
   ORDER BY d.created_at DESC LIMIT 200
  ) q;
  IF is_field THEN RETURN jsonb_build_object('jobs',jobs); END IF;
  RETURN jsonb_build_object('jobs',jobs,'stopsUnavailable',false,'trackingAvailable',false,
   'agents',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'tenant_id',a.tenant_id,'product_key',a.product_key,'name',a.name,
    'status',a.status,'capacity',a.capacity,'skills',a.skills,'linked',a.user_id IS NOT NULL) ORDER BY a.name)
    FROM public.dispatch_agents a WHERE a.tenant_id=_tenant AND EXISTS(SELECT FROM public.tenant_products t WHERE t.tenant_id=a.tenant_id AND t.product_key=a.product_key AND t.status='active')),'[]'),
   'vehicles',coalesce((SELECT jsonb_agg(jsonb_build_object('id',v.id,'tenant_id',v.tenant_id,'product_key',v.product_key,
    'registration',v.registration,'status',v.status,'vehicle_type',v.vehicle_type,'capacity',v.capacity) ORDER BY v.registration)
    FROM public.dispatch_vehicles v WHERE v.tenant_id=_tenant AND EXISTS(SELECT FROM public.tenant_products t WHERE t.tenant_id=v.tenant_id AND t.product_key=v.product_key AND t.status='active')),'[]'));
 END IF;
 IF _action='bind' THEN
  SELECT a.product_key INTO product FROM public.dispatch_agents a WHERE a.tenant_id=_tenant AND a.id=(_input->>'agentId')::uuid FOR UPDATE;
 ELSIF _action NOT IN ('create','driver','vehicle') THEN
  SELECT * INTO j FROM public.dispatch_jobs WHERE tenant_id=_tenant AND id=(_input->>'jobId')::uuid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Job unavailable'; END IF;
  product:=j.product_key;subject:=j.id;
  IF is_field AND (j.status IN ('completed','failed','cancelled') OR NOT EXISTS(
   SELECT FROM public.dispatch_agents a WHERE a.id=j.assigned_agent_id AND a.product_key=product AND a.tenant_id=_tenant AND a.user_id=auth.uid() AND a.status='busy'
  )) THEN RAISE EXCEPTION 'Assigned agent required'; END IF;
 END IF;
 PERFORM 1 FROM public.tenant_products t WHERE t.tenant_id=_tenant AND t.product_key=product AND t.status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Active product required'; END IF;
 CASE _action
 WHEN 'create' THEN
  IF jsonb_typeof(_input->'stops') IS DISTINCT FROM 'array' OR jsonb_array_length(_input->'stops') NOT BETWEEN 1 AND 50 OR
    coalesce(length(btrim(_input->>'jobType')),0) NOT BETWEEN 1 AND 80 OR _input->>'locationId' IS NOT NULL THEN RAISE EXCEPTION 'Invalid job'; END IF;
  INSERT INTO public.dispatch_jobs(tenant_id,product_key,job_type,priority,external_ref)
  VALUES(_tenant,product,_input->>'jobType',coalesce(_input->>'priority','normal'),nullif(btrim(_input->>'externalRef'),'')) RETURNING id INTO subject;
  FOR stop IN SELECT value FROM jsonb_array_elements(_input->'stops') LOOP
   INSERT INTO public.dispatch_job_stops(job_id,tenant_id,position,stop_kind,latitude,longitude,address,instructions)
   VALUES(subject,_tenant,seq,stop->>'kind',(stop->>'lat')::double precision,(stop->>'lng')::double precision,stop->>'address',stop->>'instructions');
   seq:=seq+1;
  END LOOP;
 WHEN 'driver' THEN
  IF coalesce(length(btrim(_input->>'name')),0) NOT BETWEEN 1 AND 160 THEN RAISE EXCEPTION 'Driver name required'; END IF;
  INSERT INTO public.dispatch_agents(tenant_id,product_key,name,skills,agent_role,status)
  VALUES(_tenant,product,btrim(_input->>'name'),ARRAY(SELECT jsonb_array_elements_text(_input->'skills')),coalesce(_input->>'agentRole','driver'),'offline') RETURNING id INTO subject;
 WHEN 'vehicle' THEN
  IF coalesce(length(btrim(_input->>'registration')),0) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Registration required'; END IF;
  INSERT INTO public.dispatch_vehicles(tenant_id,product_key,registration,vehicle_type,capacity)
  VALUES(_tenant,product,btrim(_input->>'registration'),_input->>'vehicleType',(_input->>'capacity')::numeric) RETURNING id INTO subject;
 WHEN 'bind' THEN
  target:=(_input->>'userId')::uuid;
  IF NOT EXISTS(SELECT FROM public.tenant_members m WHERE m.user_id=target AND m.tenant_id=_tenant AND m.role::text IN ('agent','owner','admin'))
  THEN RAISE EXCEPTION 'Staff membership required'; END IF;
  UPDATE public.dispatch_agents SET user_id=target,status='available',updated_at=now()
   WHERE id=(_input->>'agentId')::uuid AND tenant_id=_tenant AND product_key=product AND user_id IS NULL AND status IN ('available','offline')
   RETURNING id INTO subject;
  IF NOT FOUND THEN RAISE EXCEPTION 'Driver already linked or unavailable'; END IF;
 WHEN 'assign' THEN
  driver:=(_input->>'agentId')::uuid;vehicle:=(_input->>'vehicleId')::uuid;
  IF j.status<>'unassigned' OR j.assigned_agent_id IS NOT NULL OR j.assigned_vehicle_id IS NOT NULL OR NOT EXISTS(
   SELECT FROM public.dispatch_job_stops s WHERE s.job_id=j.id AND s.tenant_id=_tenant
  ) THEN RAISE EXCEPTION 'Job is not assignable'; END IF;
  UPDATE public.dispatch_agents a SET status='busy',updated_at=now()
   WHERE a.id=driver AND a.tenant_id=_tenant AND a.product_key=product AND a.status='available'
   AND EXISTS(SELECT FROM public.tenant_members m WHERE m.tenant_id=_tenant AND m.user_id=a.user_id AND m.role::text IN ('agent','admin','owner'))
   AND a.skills @> j.required_skills AND coalesce(a.capacity,0)>=coalesce(j.capacity_demand,0);
  IF NOT FOUND THEN RAISE EXCEPTION 'No eligible driver'; END IF;
  IF vehicle IS NOT NULL THEN
   UPDATE public.dispatch_vehicles v SET status='assigned',updated_at=now()
    WHERE v.id=vehicle AND v.tenant_id=_tenant AND v.product_key=product AND v.status='available'
    AND (cardinality(j.required_vehicle_types)=0 OR v.vehicle_type=ANY(j.required_vehicle_types))
    AND coalesce(v.capacity,0)>=coalesce(j.capacity_demand,0);
   IF NOT FOUND THEN RAISE EXCEPTION 'No eligible vehicle'; END IF;
  ELSIF cardinality(j.required_vehicle_types)>0 THEN RAISE EXCEPTION 'Vehicle required'; END IF;
  UPDATE public.dispatch_jobs SET status='assigned',assigned_agent_id=driver,assigned_vehicle_id=vehicle,updated_at=now() WHERE id=j.id;
 WHEN 'position' THEN
  observed:=(_input->>'observedAt')::timestamptz;
  IF observed IS NULL OR observed NOT BETWEEN now()-interval '5 minutes' AND now()+interval '30 seconds' THEN RAISE EXCEPTION 'Fresh position required'; END IF;
  INSERT INTO public.dispatch_position_latest(job_id,agent_id,latitude,longitude,accuracy,observed_at)
  VALUES(j.id,j.assigned_agent_id,(_input->>'latitude')::double precision,(_input->>'longitude')::double precision,(_input->>'accuracy')::double precision,observed)
  ON CONFLICT(job_id) DO UPDATE SET latitude=excluded.latitude,longitude=excluded.longitude,accuracy=excluded.accuracy,observed_at=excluded.observed_at
  WHERE public.dispatch_position_latest.observed_at<excluded.observed_at;
  IF NOT FOUND THEN RAISE EXCEPTION 'Older position ignored'; END IF;
 WHEN 'attest','progress','status' THEN
  SELECT EXISTS(SELECT FROM public.dispatch_job_stops s WHERE s.job_id=j.id AND s.tenant_id=_tenant AND s.stop_kind='dropoff') INTO dropoff;
  IF _action='attest' THEN
   IF (dropoff AND j.status<>'arrived_dropoff') OR (NOT dropoff AND j.status NOT IN ('arrived','in_progress')) THEN RAISE EXCEPTION 'Arrival required'; END IF;
   INSERT INTO public.dispatch_attestations(job_id,actor_id,recipient,note) VALUES(j.id,actor_id_value,_input->>'recipient',_input->>'note');
  ELSE
   IF NOT coalesce(CASE j.status
    WHEN 'unassigned' THEN next_state='cancelled'
    WHEN 'assigned' THEN next_state IN ('accepted','cancelled','failed')
    WHEN 'accepted' THEN next_state IN ('en_route','failed','cancelled')
    WHEN 'en_route' THEN next_state IN ('arrived','failed')
    WHEN 'arrived' THEN next_state IN ('in_progress','failed') OR (dropoff AND next_state='collected')
    WHEN 'in_progress' THEN next_state='failed' OR (dropoff AND next_state='collected') OR (NOT dropoff AND next_state='completed')
    WHEN 'collected' THEN next_state IN ('en_route_dropoff','failed')
    WHEN 'en_route_dropoff' THEN next_state IN ('arrived_dropoff','failed')
    WHEN 'arrived_dropoff' THEN next_state IN ('completed','failed')
    ELSE false END,false) OR (next_state='cancelled' AND is_field)
    THEN RAISE EXCEPTION 'Invalid status transition'; END IF;
   IF next_state='completed' AND dropoff AND NOT EXISTS(SELECT FROM public.dispatch_attestations WHERE job_id=j.id)
     THEN RAISE EXCEPTION 'Driver attestation required'; END IF;
   UPDATE public.dispatch_jobs SET status=next_state,updated_at=now() WHERE id=j.id;
   IF next_state IN ('completed','failed','cancelled') THEN
    UPDATE public.dispatch_agents SET status='available',updated_at=now() WHERE id=j.assigned_agent_id AND tenant_id=_tenant AND product_key=product AND status='busy';
    UPDATE public.dispatch_vehicles SET status='available',updated_at=now() WHERE id=j.assigned_vehicle_id AND tenant_id=_tenant AND product_key=product AND status='assigned';
    DELETE FROM public.dispatch_position_latest WHERE job_id=j.id;
   END IF;
  END IF;
 ELSE RAISE EXCEPTION 'Unsupported field action';
 END CASE;
 INSERT INTO public.dispatch_field_events(tenant_id,actor_id,subject_id,action)
 VALUES(_tenant,actor_id_value,subject,CASE WHEN _action IN ('progress','status') THEN _action||'.'||next_state ELSE _action END);
 RETURN jsonb_build_object('id',subject);
END $field$;
REVOKE ALL ON FUNCTION public.field_desk(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.field_desk(uuid,text,jsonb) TO authenticated;
