-- Forward-only candidate for a tracked migration. Rehearse first; apply once.
-- Owner decision of 25 December 2026: Dishbee Plus sits under Dishbee. This
-- changes exactly three fields of the one dishbee-plus catalogue row so that it
-- matches verification/control-plane/dishbee-hosted-catalogue-audit.sql:
-- status internal -> active, role product -> experience, parent none -> dishbee.
-- Name, key, description, category, metadata, timestamps, its three service links
-- and its one blueprint stay as they are. No tenant is assigned, nothing is
-- provisioned and no other product row is touched. It stops if the row or its
-- references differ from the state read before this was written.
DO $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.product_catalogue WHERE product_key='dishbee'
      AND product_role='landlord' AND status='active' AND parent_product_key IS NULL) THEN
    RAISE EXCEPTION 'Dishbee landlord identity changed';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.product_catalogue WHERE product_key='dishbee-plus' AND name='Dishbee Plus'
      AND status='internal' AND product_role='product' AND parent_product_key IS NULL) THEN
    RAISE EXCEPTION 'Check Dishbee Plus hosted baseline';
  END IF;
  IF (SELECT count(*) FROM public.product_services WHERE product_key='dishbee-plus')<>3
     OR (SELECT count(*) FROM public.blueprint_products WHERE product_key='dishbee-plus')<>1
     OR EXISTS(SELECT 1 FROM public.tenant_products WHERE product_key='dishbee-plus')
     OR EXISTS(SELECT 1 FROM public.product_connections WHERE product_key='dishbee-plus')
     OR EXISTS(SELECT 1 FROM public.provider_bindings WHERE product_key='dishbee-plus')
     OR EXISTS(SELECT 1 FROM public.product_catalogue WHERE parent_product_key='dishbee-plus') THEN
    RAISE EXCEPTION 'Dishbee Plus references changed';
  END IF;
END $$;

UPDATE public.product_catalogue
SET status='active', product_role='experience', parent_product_key='dishbee'
WHERE product_key='dishbee-plus';
