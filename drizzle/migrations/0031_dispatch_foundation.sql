-- Dispatch foundation for the Fleetora readiness report: five empty tables only.
-- Sources: 20261002113000_geo_dispatch_tracking_v2.sql (agents, vehicles, jobs),
-- 20261004103000_dispatch_fleet_operations_v3.sql (SLA policies, exceptions) and
-- 20261004140000_fleetora_sla_intelligence_v6.sql (the six later exception columns and
-- the breach index). Table bodies are the reviewed text with three differences:
--   * plain CREATE, so an existing table stops the run instead of being skipped;
--   * account ids (agent user, exception assignee and reviewer) are plain uuid, with
--     no reference into the sign-in schema, as in tracked entry 0022;
--   * no policy and no visitor or signed-in privilege: the source let tenant members
--     read and write these tables from the browser. Only the service role and the
--     existing definer readiness functions reach them.
-- No function, trigger, catalogue row, identity, grant elsewhere or data row.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['dispatch_agents','dispatch_vehicles','dispatch_jobs','dispatch_sla_policies','dispatch_exceptions'] LOOP
    IF to_regclass('public.'||t) IS NOT NULL THEN
      RAISE EXCEPTION 'Check dispatch foundation hosted baseline: % already exists', t;
    END IF;
  END LOOP;
  IF to_regprocedure('public.get_fleetora_migration_readiness(uuid,text)') IS NULL
     OR to_regclass('public.tenant_locations') IS NULL THEN
    RAISE EXCEPTION 'Check dispatch foundation hosted baseline: prerequisite missing';
  END IF;
END $$;
SET LOCAL lock_timeout = '3s';

CREATE TABLE public.dispatch_agents(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key),user_id uuid,
 name text NOT NULL,agent_role text NOT NULL DEFAULT 'driver',status text NOT NULL DEFAULT 'offline' CHECK(status IN('offline','available','busy','break','suspended')),
 skills text[] NOT NULL DEFAULT '{}',capacity numeric,phone text,metadata jsonb NOT NULL DEFAULT '{}'::jsonb,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.dispatch_vehicles(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key),registration text,vehicle_type text NOT NULL,capacity numeric,
 status text NOT NULL DEFAULT 'available' CHECK(status IN('available','assigned','maintenance','inactive')),metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.dispatch_jobs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key),location_id uuid REFERENCES public.tenant_locations(id) ON DELETE SET NULL,
 job_type text NOT NULL,status text NOT NULL DEFAULT 'unassigned' CHECK(status IN('unassigned','offered','assigned','accepted','en_route','arrived','in_progress','collected','en_route_dropoff','arrived_dropoff','completed','failed','cancelled')),
 priority text NOT NULL DEFAULT 'normal' CHECK(priority IN('low','normal','high','urgent')),required_skills text[] NOT NULL DEFAULT '{}',
 required_vehicle_types text[] NOT NULL DEFAULT '{}',capacity_demand numeric,scheduled_at timestamptz,assigned_agent_id uuid REFERENCES public.dispatch_agents(id) ON DELETE SET NULL,
 assigned_vehicle_id uuid REFERENCES public.dispatch_vehicles(id) ON DELETE SET NULL,external_ref text,metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX dispatch_jobs_external_uq ON public.dispatch_jobs(tenant_id,product_key,external_ref) WHERE external_ref IS NOT NULL;

CREATE TABLE public.dispatch_sla_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE RESTRICT,
  name text NOT NULL,
  job_type text,
  priority text,
  accept_within_seconds integer CHECK(accept_within_seconds IS NULL OR accept_within_seconds>0),
  arrive_within_seconds integer CHECK(arrive_within_seconds IS NULL OR arrive_within_seconds>0),
  complete_within_seconds integer CHECK(complete_within_seconds IS NULL OR complete_within_seconds>0),
  active boolean NOT NULL DEFAULT true,
  escalation jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.dispatch_exceptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  job_id uuid REFERENCES public.dispatch_jobs(id) ON DELETE CASCADE,
  exception_type text NOT NULL,
  severity text NOT NULL DEFAULT 'warning' CHECK(severity IN ('info','warning','critical')),
  status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','acknowledged','resolved','dismissed')),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  assigned_to uuid,
  opened_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  product_key text REFERENCES public.product_catalogue(product_key) ON DELETE RESTRICT,
  external_job_id text,
  sla_policy_id uuid REFERENCES public.dispatch_sla_policies(id) ON DELETE SET NULL,
  breach_key text,
  reviewed_by uuid,
  review_note text
);
CREATE UNIQUE INDEX dispatch_exceptions_external_breach_idx
  ON public.dispatch_exceptions(tenant_id,product_key,breach_key)
  WHERE breach_key IS NOT NULL;

ALTER TABLE public.dispatch_agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispatch_vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispatch_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispatch_sla_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispatch_exceptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.dispatch_agents,public.dispatch_vehicles,public.dispatch_jobs,public.dispatch_sla_policies,public.dispatch_exceptions FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.dispatch_agents,public.dispatch_vehicles,public.dispatch_jobs,public.dispatch_sla_policies,public.dispatch_exceptions TO service_role;

DO $$
DECLARE t text; r text;
BEGIN
  FOREACH t IN ARRAY ARRAY['dispatch_agents','dispatch_vehicles','dispatch_jobs','dispatch_sla_policies','dispatch_exceptions'] LOOP
    IF NOT (SELECT relrowsecurity FROM pg_catalog.pg_class WHERE oid=('public.'||t)::regclass)
       OR EXISTS (SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename=t)
       OR EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid=('public.'||t)::regclass AND NOT tgisinternal) THEN
      RAISE EXCEPTION 'Dispatch foundation post-check failed on %', t;
    END IF;
    FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF has_table_privilege(r,'public.'||t,'SELECT') OR has_table_privilege(r,'public.'||t,'INSERT')
         OR has_table_privilege(r,'public.'||t,'UPDATE') OR has_table_privilege(r,'public.'||t,'DELETE')
         OR has_table_privilege(r,'public.'||t,'TRUNCATE') OR has_table_privilege(r,'public.'||t,'REFERENCES')
         OR has_table_privilege(r,'public.'||t,'TRIGGER') THEN
        RAISE EXCEPTION 'Dispatch foundation post-check failed: % can reach %', r, t;
      END IF;
    END LOOP;
  END LOOP;
END $$;
