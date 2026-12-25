-- Forward-only candidate for a tracked migration. Rehearse first; apply once.
-- Owner decision of 25 December 2026: the Fleetora hierarchy from the reviewed
-- source 20261004100000_fleetora_saas_factory_activation.sql. It changes exactly
-- three fields across two catalogue rows:
--   fleetora        role product -> landlord
--   fleetpulse-uae  role product -> experience, parent none -> fleetora
-- Both stay internal. Name, description, category, deployment mode, implementation
-- status, metadata and timestamps stay as they are, as do their sixteen service
-- links and the three draft blueprints. FleetSora and every other product row are
-- not touched. No tenant is assigned, nothing is provisioned and no blueprint is
-- enabled. It stops if either row, its references, or any live assignment or
-- binding differs from the state read before this was written.
DO $$
DECLARE v_keys text[] := ARRAY['fleetora','fleetpulse-uae'];
BEGIN
  IF (SELECT count(*) FROM public.product_catalogue WHERE product_key = ANY(v_keys)
        AND status='internal' AND product_role='product' AND parent_product_key IS NULL)<>2 THEN
    RAISE EXCEPTION 'Check Fleetora hierarchy hosted baseline';
  END IF;
  IF EXISTS(SELECT 1 FROM public.tenant_products WHERE product_key = ANY(v_keys))
     OR EXISTS(SELECT 1 FROM public.product_connections WHERE product_key = ANY(v_keys))
     OR EXISTS(SELECT 1 FROM public.provider_bindings WHERE product_key = ANY(v_keys))
     OR EXISTS(SELECT 1 FROM public.product_location_links WHERE product_key = ANY(v_keys))
     OR EXISTS(SELECT 1 FROM public.tenant_data_routes WHERE product_key = ANY(v_keys))
     OR EXISTS(SELECT 1 FROM public.tenant_domains WHERE product_key = ANY(v_keys))
     OR EXISTS(SELECT 1 FROM public.tenant_brands WHERE product_key = ANY(v_keys))
     OR EXISTS(SELECT 1 FROM public.landlord_instances WHERE product_key = ANY(v_keys))
     OR EXISTS(SELECT 1 FROM public.landlord_instance_tenants)
     OR EXISTS(SELECT 1 FROM public.fleetora_cutover_approvals)
     OR EXISTS(SELECT 1 FROM public.provisioning_jobs WHERE target_kind='product' AND target_key = ANY(v_keys)) THEN
    RAISE EXCEPTION 'Fleetora has live assignments or bindings; hierarchy change refused';
  END IF;
  IF (SELECT count(*) FROM public.product_services WHERE product_key = ANY(v_keys))<>16
     OR EXISTS(SELECT 1 FROM public.product_services WHERE product_key = ANY(v_keys) AND (required OR default_enabled))
     OR (SELECT count(*) FROM public.blueprint_products WHERE product_key = ANY(v_keys))<>3
     OR (SELECT count(*) FROM public.tenant_blueprints WHERE status='draft'
           AND blueprint_key IN ('fleetpulse-ae-starter','fleetpulse-ae-growth','fleetora-white-label-landlord'))<>3
     OR EXISTS(SELECT 1 FROM public.product_catalogue WHERE parent_product_key = ANY(v_keys)) THEN
    RAISE EXCEPTION 'Fleetora references changed';
  END IF;
END $$;

UPDATE public.product_catalogue
SET product_role='landlord'
WHERE product_key='fleetora' AND status='internal' AND product_role='product' AND parent_product_key IS NULL;

UPDATE public.product_catalogue
SET product_role='experience', parent_product_key='fleetora'
WHERE product_key='fleetpulse-uae' AND status='internal' AND product_role='product' AND parent_product_key IS NULL;

DO $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.product_catalogue WHERE product_key='fleetora'
        AND status='internal' AND product_role='landlord' AND parent_product_key IS NULL)
     OR NOT EXISTS(SELECT 1 FROM public.product_catalogue WHERE product_key='fleetpulse-uae'
        AND status='internal' AND product_role='experience' AND parent_product_key='fleetora')
     OR (SELECT count(*) FROM public.product_catalogue WHERE parent_product_key='fleetora')<>1 THEN
    RAISE EXCEPTION 'Fleetora hierarchy did not land as reviewed';
  END IF;
END $$;
