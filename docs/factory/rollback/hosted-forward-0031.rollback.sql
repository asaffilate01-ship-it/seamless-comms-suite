-- Scoped rollback for tracked entry 0031 (dispatch-foundation). Written before it was
-- applied, from the hosted state read at 20:56 UTC on 25 December 2026, when none of
-- the five tables existed. Run inside one transaction. It removes only those five
-- tables, refuses once any of them holds a row or anything else depends on them, and
-- does not touch the ledger: record it as a new forward entry if it is ever needed.
DO $$
DECLARE t text; n bigint;
BEGIN
  FOREACH t IN ARRAY ARRAY['dispatch_agents','dispatch_vehicles','dispatch_jobs','dispatch_sla_policies','dispatch_exceptions'] LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', t) INTO n;
    IF n > 0 THEN RAISE EXCEPTION 'Forward objects are in use; rollback refused (% holds rows)', t; END IF;
  END LOOP;
END $$;
-- No CASCADE: a table, view or function that came to depend on these stops the rollback.
DROP TABLE public.dispatch_exceptions;
DROP TABLE public.dispatch_sla_policies;
DROP TABLE public.dispatch_jobs;
DROP TABLE public.dispatch_vehicles;
DROP TABLE public.dispatch_agents;
