-- Scoped rollback for tracked entries 0027 (platform-prerequisite-services), 0028
-- (haccora-remaining-services) and 0029 (fleetpulse-blueprints). Written before
-- they were applied, from the hosted state read at 20:48 UTC on 25 December 2026,
-- when none of these rows existed. Run inside one transaction. It deletes only the
-- rows those three entries insert, refuses once any of them is in use, and does
-- not touch the ledger: record it as a new forward entry if it is ever needed.
DO $$
DECLARE
  v_services text[] := ARRAY['omniqora.ai-governance','omniqora.connectors','omniqora.graphrag','omniqora.regulatory-monitoring',
    'haccora.ai-copilot','haccora.graphrag','haccora.regulatory-intelligence','haccora.dishbee-sync'];
  v_blueprints text[] := ARRAY['fleetpulse-ae-starter','fleetpulse-ae-growth','fleetora-white-label-landlord'];
BEGIN
  IF EXISTS (SELECT 1 FROM public.tenant_services WHERE service_key = ANY(v_services))
     OR EXISTS (SELECT 1 FROM public.provisioning_jobs WHERE target_kind='service' AND target_key = ANY(v_services))
     OR EXISTS (SELECT 1 FROM public.tenant_products WHERE product_key IN ('fleetora','fleetpulse-uae'))
     OR EXISTS (SELECT 1 FROM public.tenant_blueprints WHERE blueprint_key = ANY(v_blueprints) AND status<>'draft')
     OR EXISTS (SELECT 1 FROM public.service_dependencies WHERE depends_on_service_key = ANY(v_services) AND NOT service_key = ANY(v_services))
     OR EXISTS (SELECT 1 FROM public.product_services WHERE service_key LIKE 'omniqora.%' AND service_key = ANY(v_services)) THEN
    RAISE EXCEPTION 'Forward objects are in use; rollback refused';
  END IF;
END $$;

-- 0029. Blueprint products and services go before their blueprint.
DELETE FROM public.product_services
WHERE product_key IN ('fleetora','fleetpulse-uae') AND service_key<>'omniqora.connect' AND NOT default_enabled AND NOT required;
DELETE FROM public.blueprint_services WHERE blueprint_key IN ('fleetpulse-ae-starter','fleetpulse-ae-growth','fleetora-white-label-landlord');
DELETE FROM public.blueprint_products WHERE blueprint_key IN ('fleetpulse-ae-starter','fleetpulse-ae-growth','fleetora-white-label-landlord');
DELETE FROM public.tenant_blueprints WHERE blueprint_key IN ('fleetpulse-ae-starter','fleetpulse-ae-growth','fleetora-white-label-landlord');

-- 0028
DELETE FROM public.product_services WHERE service_key IN ('haccora.ai-copilot','haccora.graphrag','haccora.regulatory-intelligence','haccora.dishbee-sync');
DELETE FROM public.service_dependencies WHERE service_key IN ('haccora.ai-copilot','haccora.graphrag','haccora.regulatory-intelligence','haccora.dishbee-sync');
DELETE FROM public.service_catalogue WHERE service_key IN ('haccora.ai-copilot','haccora.graphrag','haccora.regulatory-intelligence','haccora.dishbee-sync');

-- 0027
DELETE FROM public.service_dependencies WHERE service_key IN ('omniqora.ai-governance','omniqora.connectors','omniqora.graphrag','omniqora.regulatory-monitoring');
DELETE FROM public.service_catalogue WHERE service_key IN ('omniqora.ai-governance','omniqora.connectors','omniqora.graphrag','omniqora.regulatory-monitoring');
