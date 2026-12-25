-- Scoped rollback for tracked entry 0032 (fleetora-hierarchy). Written before it
-- was applied, from the hosted state read at 21:24 UTC on 25 December 2026, when
-- fleetora and fleetpulse-uae were both internal / product / no parent. Run inside
-- one transaction. It restores only those three fields, refuses once the
-- hierarchy is in use, and does not touch the ledger: record it as a new forward
-- entry if it is ever needed.
DO $$
DECLARE v_keys text[] := ARRAY['fleetora','fleetpulse-uae'];
BEGIN
  IF EXISTS(SELECT 1 FROM public.tenant_products WHERE product_key = ANY(v_keys))
     OR EXISTS(SELECT 1 FROM public.product_connections WHERE product_key = ANY(v_keys))
     OR EXISTS(SELECT 1 FROM public.provider_bindings WHERE product_key = ANY(v_keys))
     OR EXISTS(SELECT 1 FROM public.landlord_instances WHERE product_key = ANY(v_keys))
     OR EXISTS(SELECT 1 FROM public.landlord_instance_tenants)
     OR EXISTS(SELECT 1 FROM public.fleetora_cutover_approvals)
     OR EXISTS(SELECT 1 FROM public.provisioning_jobs WHERE target_kind='product' AND target_key = ANY(v_keys))
     OR EXISTS(SELECT 1 FROM public.product_catalogue WHERE parent_product_key='fleetora' AND product_key<>'fleetpulse-uae')
     OR EXISTS(SELECT 1 FROM public.product_catalogue WHERE parent_product_key='fleetpulse-uae') THEN
    RAISE EXCEPTION 'Fleetora hierarchy is in use; rollback refused';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.product_catalogue WHERE product_key='fleetora' AND status='internal' AND product_role='landlord' AND parent_product_key IS NULL)
     OR NOT EXISTS(SELECT 1 FROM public.product_catalogue WHERE product_key='fleetpulse-uae' AND status='internal' AND product_role='experience' AND parent_product_key='fleetora') THEN
    RAISE EXCEPTION 'Fleetora hierarchy is not in the applied state; rollback refused';
  END IF;
END $$;

UPDATE public.product_catalogue SET product_role='product', parent_product_key=NULL WHERE product_key='fleetpulse-uae';
UPDATE public.product_catalogue SET product_role='product' WHERE product_key='fleetora';
