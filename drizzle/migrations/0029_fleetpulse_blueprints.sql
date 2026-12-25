-- Forward-only candidate for a tracked migration. Rehearse first; apply once.
-- Restores the three absent FleetPulse and Fleetora blueprints from the reviewed
-- source 20261004100000_fleetora_saas_factory_activation.sql, insert-only and inactive.
-- Differences from the source, each narrower:
--   * The blueprints are stored as drafts, not active, so they cannot be applied
--     to a tenant until an owner activates them.
--   * The product-to-service links are optional and off by default; the source
--     switched most on and made several required. The two links that already
--     exist (to the shared messaging service) are left as they are.
--   * The product rows for fleetora and fleetpulse-uae are not touched, so their
--     identities stay as they are.
-- Blueprint contents (their products and services) are the source rows unchanged.
-- No tenant is assigned and nothing is provisioned. It stops if a blueprint
-- exists, a referenced service is absent, or either product is assigned.
DO $$
BEGIN
  IF EXISTS(SELECT 1 FROM public.tenant_blueprints WHERE blueprint_key IN
       ('fleetpulse-ae-starter','fleetpulse-ae-growth','fleetora-white-label-landlord'))
     OR EXISTS(SELECT 1 FROM public.product_services WHERE product_key IN ('fleetora','fleetpulse-uae') AND service_key<>'omniqora.connect') THEN
    RAISE EXCEPTION 'Check FleetPulse blueprint hosted baseline';
  END IF;
  IF (SELECT count(*) FROM public.product_catalogue WHERE product_key IN ('fleetora','fleetpulse-uae'))<>2
     OR (SELECT count(*) FROM public.service_catalogue WHERE status<>'retired' AND service_key IN
       ('omniqora.identity','omniqora.geo','omniqora.dispatch','omniqora.fleet','omniqora.tracking',
        'omniqora.agent','omniqora.connect','omniqora.analytics','omniqora.ai','omniqora.crm'))<>10
     OR EXISTS(SELECT 1 FROM public.tenant_products WHERE product_key IN ('fleetora','fleetpulse-uae')) THEN
    RAISE EXCEPTION 'FleetPulse blueprint requirements missing or products assigned';
  END IF;
END $$;

INSERT INTO public.tenant_blueprints(blueprint_key,name,description,country_code,category,status,metadata) VALUES
  ('fleetpulse-ae-starter','FleetPulse UAE Starter','Fleet, dispatch, routing and customer tracking for a UAE tenant.','AE','logistics','draft',
    jsonb_build_object('landlordProductKey','fleetora','variantProductKey','fleetpulse-uae','migrationMode','shadow')),
  ('fleetpulse-ae-growth','FleetPulse UAE Growth','Starter services plus agent, communications and analytics.','AE','logistics','draft',
    jsonb_build_object('landlordProductKey','fleetora','variantProductKey','fleetpulse-uae','migrationMode','shadow')),
  ('fleetora-white-label-landlord','Fleetora White-label Landlord','Reusable partner landlord with tenant branding and domain isolation.',NULL,'logistics-landlord','draft',
    jsonb_build_object('landlordProductKey','fleetora','allowsVariants',true,'defaultMigrationMode','shadow'));

INSERT INTO public.blueprint_products(blueprint_key,product_key,required,config) VALUES
  ('fleetpulse-ae-starter','fleetpulse-uae',true,jsonb_build_object('landlordProductKey','fleetora')),
  ('fleetpulse-ae-growth','fleetpulse-uae',true,jsonb_build_object('landlordProductKey','fleetora')),
  ('fleetora-white-label-landlord','fleetora',true,jsonb_build_object('whiteLabel',true));

INSERT INTO public.blueprint_services(blueprint_key,service_key,required,config) VALUES
  ('fleetpulse-ae-starter','omniqora.geo',true,'{}'),
  ('fleetpulse-ae-starter','omniqora.dispatch',true,jsonb_build_object('routingMode','shadow')),
  ('fleetpulse-ae-starter','omniqora.fleet',true,'{}'),
  ('fleetpulse-ae-starter','omniqora.tracking',true,'{}'),
  ('fleetpulse-ae-growth','omniqora.geo',true,'{}'),
  ('fleetpulse-ae-growth','omniqora.dispatch',true,jsonb_build_object('routingMode','shadow')),
  ('fleetpulse-ae-growth','omniqora.fleet',true,'{}'),
  ('fleetpulse-ae-growth','omniqora.tracking',true,'{}'),
  ('fleetpulse-ae-growth','omniqora.agent',false,'{}'),
  ('fleetpulse-ae-growth','omniqora.connect',false,'{}'),
  ('fleetpulse-ae-growth','omniqora.analytics',false,'{}'),
  ('fleetora-white-label-landlord','omniqora.identity',true,'{}'),
  ('fleetora-white-label-landlord','omniqora.geo',true,'{}'),
  ('fleetora-white-label-landlord','omniqora.dispatch',true,'{}'),
  ('fleetora-white-label-landlord','omniqora.fleet',true,'{}'),
  ('fleetora-white-label-landlord','omniqora.tracking',true,'{}');

INSERT INTO public.product_services(product_key,service_key,default_enabled,required) VALUES
 ('fleetora','omniqora.identity',false,false),
 ('fleetora','omniqora.geo',false,false),
 ('fleetora','omniqora.dispatch',false,false),
 ('fleetora','omniqora.fleet',false,false),
 ('fleetora','omniqora.tracking',false,false),
 ('fleetora','omniqora.agent',false,false),
 ('fleetora','omniqora.analytics',false,false),
 ('fleetora','omniqora.ai',false,false),
 ('fleetora','omniqora.crm',false,false),
 ('fleetpulse-uae','omniqora.geo',false,false),
 ('fleetpulse-uae','omniqora.dispatch',false,false),
 ('fleetpulse-uae','omniqora.fleet',false,false),
 ('fleetpulse-uae','omniqora.tracking',false,false),
 ('fleetpulse-uae','omniqora.analytics',false,false);
