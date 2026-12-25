-- Scoped rollback for tracked entries 0015-0019 (docs/factory/HOSTED-FORWARD-2026-12-25.md).
-- Written before they were applied, from the hosted state read at 20:13 UTC on
-- 25 December 2026. Run inside one transaction. It removes only what those five
-- entries add and refuses to run once any of it is in use. It does not touch the
-- ledger: record it as a new forward entry if it is ever needed.
DO $$
DECLARE
  v_products text[] := ARRAY['dishbee-one','dishbee-stay','quantminster',
    'bidlumo','amityos','fleetsora','kinderstars','leadlens','iq-practice-cloud','gabley','dokuvera','ilmvero',
    'threeonethree','orvilo','zarvane','zoryn-pay','zoryn-rewards','cirqiva','commerceops','empfangiq',
    'gabley-retrofit','insure360','konnevia','loungetech-founders','loungetech-training','marktpass','premisora',
    'auvane-one','recovra','regulos','tenderos','travel-agency-os','veyumo','ahlnikkah','beistandplus','beratermarkt',
    'construction-planning','criclume','dearnext','depotmesh','domureva','fanzeno','gradlume','hmo-flow','immoviq',
    'kalethon-play','kiezio','loungeconnect','merqano','nearcura','pipkin','recovarable','rettio','schonova',
    'stemcoach','syndryvia','traindirekt'];
  v_services text[] := ARRAY['dishbee.one','dishbee.hive-kiosk','dishbee-plus.subscription','dishbee.buzz',
    'dishbee.stay.connect','dishbee.stay','dishbee.court-pack','dishbee.court-connect'];
BEGIN
  IF EXISTS (SELECT 1 FROM public.tenant_products WHERE product_key = ANY(v_products))
     OR EXISTS (SELECT 1 FROM public.product_connections WHERE product_key = ANY(v_products))
     OR EXISTS (SELECT 1 FROM public.tenant_services WHERE service_key = ANY(v_services))
     OR EXISTS (SELECT 1 FROM public.portfolio_assets)
     OR EXISTS (SELECT 1 FROM public.portfolio_migration_events)
     OR EXISTS (SELECT 1 FROM public.product_location_links)
     OR EXISTS (SELECT 1 FROM public.dishbee_factory_binding_attempts)
     OR EXISTS (SELECT 1 FROM public.integration_provider_catalogue) THEN
    RAISE EXCEPTION 'Forward objects are in use; rollback refused';
  END IF;
END $$;

-- 0019
DROP FUNCTION public.platform_dishbee_family_readiness(uuid);
DROP FUNCTION public.platform_haccora_pilot_readiness();
DROP FUNCTION public.platform_haccora_readiness(uuid);
DROP FUNCTION public.haccora_counts_evidence_valid(jsonb);
DROP FUNCTION public.get_product_location_links(uuid);
DROP FUNCTION public.platform_upsert_product_location_link(uuid,uuid,text,jsonb);
DROP TABLE public.integration_provider_catalogue;
DROP TABLE public.dishbee_factory_binding_attempts;
DROP TABLE public.product_location_links;

-- 0018. Blueprint and product links follow their parent rows.
DELETE FROM public.tenant_blueprints WHERE blueprint_key IN (
  'dishbee-one-uk','dishbee-hive-uk','dishbee-plus-uk','dishbee-stay-connect-uk',
  'dishbee-stay-uk','dishbee-court-uk','dishbee-court-connect-uk');
DELETE FROM public.service_dependencies WHERE service_key IN (
  'dishbee.one','dishbee.hive-kiosk','dishbee-plus.subscription','dishbee.buzz',
  'dishbee.stay.connect','dishbee.stay','dishbee.court-pack','dishbee.court-connect');
DELETE FROM public.service_catalogue WHERE service_key IN (
  'dishbee.one','dishbee.hive-kiosk','dishbee-plus.subscription','dishbee.buzz',
  'dishbee.stay.connect','dishbee.stay','dishbee.court-pack','dishbee.court-connect');
DELETE FROM public.product_catalogue WHERE product_key IN ('dishbee-one','dishbee-stay');

-- 0017 and 0016. The eight products that existed beforehand keep their rows and
-- lose only the default-off messaging link these entries added.
DELETE FROM public.product_services
WHERE service_key='omniqora.connect' AND NOT default_enabled AND NOT required
  AND product_key IN ('affivon','business360','craftvaro','fastremit','merqora','taxcenda','taxnuvia','voxentri');
DELETE FROM public.product_catalogue
WHERE metadata @> '{"connect_candidate":true,"receipt_only":true}'::jsonb AND status='internal'
  AND product_key IN ('quantminster',
    'bidlumo','amityos','fleetsora','kinderstars','leadlens','iq-practice-cloud','gabley','dokuvera','ilmvero',
    'threeonethree','orvilo','zarvane','zoryn-pay','zoryn-rewards','cirqiva','commerceops','empfangiq',
    'gabley-retrofit','insure360','konnevia','loungetech-founders','loungetech-training','marktpass','premisora',
    'auvane-one','recovra','regulos','tenderos','travel-agency-os','veyumo','ahlnikkah','beistandplus','beratermarkt',
    'construction-planning','criclume','dearnext','depotmesh','domureva','fanzeno','gradlume','hmo-flow','immoviq',
    'kalethon-play','kiezio','loungeconnect','merqano','nearcura','pipkin','recovarable','rettio','schonova',
    'stemcoach','syndryvia','traindirekt');

-- 0015
DROP TABLE public.portfolio_migration_events;
DROP TABLE public.portfolio_assets;
