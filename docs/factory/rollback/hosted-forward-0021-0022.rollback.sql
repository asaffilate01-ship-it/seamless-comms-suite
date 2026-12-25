-- Scoped rollback for tracked entries 0021 (docs/factory/haccora-enablement-candidate.sql)
-- and 0022 (docs/factory/fleetora-control-candidate.sql). Written before they were
-- applied, from the hosted state read at 20:25 UTC on 25 December 2026, when none of
-- these objects existed. Run inside one transaction. It removes only what those two
-- entries add and refuses to run once any of the four tables holds a row. It does not
-- touch the ledger: record it as a new forward entry if it is ever needed.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.landlord_instances)
     OR EXISTS (SELECT 1 FROM public.landlord_instance_tenants)
     OR EXISTS (SELECT 1 FROM public.routing_shadow_evaluations)
     OR EXISTS (SELECT 1 FROM public.fleetora_cutover_approvals) THEN
    RAISE EXCEPTION 'Forward objects are in use; rollback refused';
  END IF;
END $$;

-- 0022
DROP FUNCTION public.platform_set_fleetora_feature_authority(uuid,text,text[],boolean);
DROP FUNCTION public.platform_set_fleetora_migration_mode(uuid,text,text);
DROP FUNCTION public.platform_review_fleetora_cutover(uuid,text,text);
DROP FUNCTION public.platform_request_fleetora_cutover(uuid,text,text,text);
DROP FUNCTION public.platform_bind_fleetora_tenant(uuid,uuid,text,text,text,text,text,text);
DROP FUNCTION public.platform_create_landlord_instance(text,text,uuid,text,text,jsonb,jsonb);
DROP FUNCTION public.get_fleetora_operator_state(uuid,text);
DROP FUNCTION public.get_fleetora_migration_readiness(uuid,text);
DROP TABLE public.fleetora_cutover_approvals;
DROP TABLE public.routing_shadow_evaluations;
DROP TABLE public.landlord_instance_tenants;
DROP TABLE public.landlord_instances;

-- 0021
DROP FUNCTION public.platform_enable_haccora_dishbee_pilot(boolean);
DROP FUNCTION public.platform_retry_haccora_provisioning(uuid);
DROP FUNCTION public.platform_enable_haccora_for_dishbee(uuid,boolean);
