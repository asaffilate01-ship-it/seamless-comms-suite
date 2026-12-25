-- Forward-only candidate for a tracked migration. Rehearse first; apply once.
-- Restores Dishbee family catalogue rows that the hosted workspace lacks, taken
-- from the reviewed sources 20261003194500, 20261003205000, 20261003223000 and
-- 20261003225500. Insert-only: every statement uses ON CONFLICT DO NOTHING, so an
-- existing identity (for example dishbee-plus) is preserved exactly as it is.
-- Rows that reference a service or product the workspace lacks are skipped.
-- No tenant assignment, connection, offer, price, provider route or activation.
DO $$
BEGIN
  IF (SELECT count(*) FROM public.product_catalogue
      WHERE product_key IN ('dishbee','mealdeck','dishbee-plus','haccora')) <> 4 THEN
    RAISE EXCEPTION 'Check Dishbee hosted baseline';
  END IF;
  IF EXISTS (SELECT 1 FROM public.product_catalogue
             WHERE product_key IN ('dishbee-one','dishbee-stay')) THEN
    RAISE EXCEPTION 'Dishbee family identity already present';
  END IF;
END $$;

INSERT INTO public.product_catalogue(
  product_key,name,description,category,deployment_mode,status,metadata,
  product_role,parent_product_key,implementation_status
) VALUES
('dishbee-one','Dishbee One',
 'All-in-one restaurant operating system built on the Dishbee runtime.',
 'hospitality','external','active',
 '{"brandFamily":"Dishbee","publicName":"Dishbee One","sourceRepository":"asaffilate01-ship-it/dishbee-helper","masterBrandProductKey":"dishbee"}'::jsonb,
 'experience','dishbee','external_product'),
('dishbee-stay','Dishbee Stay',
 'Hotel guest QR ordering, room service, restaurant and guest-service experience.',
 'hospitality','external','active',
 '{"brandFamily":"Dishbee","publicName":"Dishbee Stay","sourceRepository":"asaffilate01-ship-it/dishbee-helper","masterBrandProductKey":"dishbee"}'::jsonb,
 'experience','dishbee','external_product')
ON CONFLICT(product_key) DO NOTHING;

INSERT INTO public.service_catalogue(
  service_key,name,description,family,owner_product_key,billable,provisioning_mode,
  status,implementation_status,metadata
) VALUES
('dishbee.one','Dishbee One','Customer-facing package for Dishbee restaurant operations.','hospitality','dishbee-one',true,'external','active','external_product',
 '{"publicBrand":"Dishbee One","includesCoreRestaurantRuntime":true}'::jsonb),
('dishbee.hive-kiosk','Dishbee Hive Kiosk','Venue-wide self-service kiosk ordering across every enabled Hive kitchen and brand.','hospitality','dishbee',true,'external','active','external_product',
 '{"publicBrand":"Dishbee Hive","hardwareOwner":"venue","hardwareIncluded":false,"fulfilment":["pickup"],"multiKitchenBasket":true}'::jsonb),
('dishbee-plus.subscription','Dishbee+ Basic','Dishbee+ marketplace subscription with zero Dishbee marketplace commission.','marketplace','dishbee-plus',true,'automatic','active','built_main',
 '{"monthlyAmountMinor":9900,"currency":"GBP","billingBasis":"per_location","commissionBps":0,"deliveryChargeModel":"customer_pass_through","buzzIncluded":false}'::jsonb),
('dishbee.buzz','Dishbee Buzz Essentials','Dishbee-branded AI and intelligence powered by shared Omniqora services.','ai','dishbee',true,'automatic','active','built_main',
 '{"publicBrand":"Dishbee Buzz","omniqoraHiddenFromVerticalCustomer":true}'::jsonb),
('dishbee.stay.connect','Dishbee Stay Connect',
 'Free room-QR guest portal for hotels without their own food operation; routes external commerce to MealDeck/Dishbee+.',
 'hospitality','dishbee-stay',false,'external','active','external_product',
 '{"publicBrand":"Dishbee Stay","tier":"connect","monthlyAmountMinor":0,"externalOrdersPayNow":true,"hotelFoodFacility":false}'::jsonb),
('dishbee.stay','Dishbee Stay',
 'Hotel-owned room service, restaurant, room QR ordering and guest-service platform.',
 'hospitality','dishbee-stay',true,'external','active','external_product',
 '{"publicBrand":"Dishbee Stay","tier":"standard","monthlyAmountMinor":24900,"currency":"GBP","billingBasis":"per_property","externalOrdersPayNow":true}'::jsonb),
('dishbee.court-pack','Dishbee Court Pack',
 'Institutional court catering: juror menus and allowance evidence, judges/chambers tabs and secure handoff contexts.',
 'hospitality','dishbee-one',true,'external','active','external_product',
 '{"publicBrand":"Dishbee","vertical":"courts","locationScoped":true,"singleTillCompatible":true}'::jsonb),
('dishbee.court-connect','Dishbee Court Connect',
 'Jury lounge/room QR ordering with anonymous juror allowance, secure top-up, owned Dishbee/MealDeck kitchen fulfilment and approved third-party last-mile delivery.',
 'hospitality','dishbee-one',true,'external','active','external_product',
 '{"publicBrand":"Dishbee Court Connect","externalCatering":true,"noJurorNamesRequired":true,"foodSupply":"owned_network","externalFoodMarketplace":false,"deliveryModel":"delivery_broker","thirdPartyLastMile":true}'::jsonb)
ON CONFLICT(service_key) DO NOTHING;

INSERT INTO public.service_dependencies(service_key,depends_on_service_key,required)
SELECT v.service_key,v.depends_on,v.required
FROM (VALUES
 ('dishbee.one','dishbee.kds',true),
 ('dishbee.one','omniqora.payments',true),
 ('dishbee.hive-kiosk','dishbee.hive',true),
 ('dishbee.hive-kiosk','omniqora.payments',true),
 ('dishbee-plus.subscription','omniqora.marketplace',true),
 ('dishbee-plus.subscription','omniqora.integration-hub',true),
 ('dishbee-plus.subscription','omniqora.order-orchestration',true),
 ('dishbee-plus.subscription','omniqora.delivery-broker',false),
 ('dishbee.buzz','omniqora.ai',true),
 ('dishbee.buzz','omniqora.analytics',true),
 ('dishbee.stay.connect','omniqora.identity',false),
 ('dishbee.stay.connect','omniqora.marketplace',true),
 ('dishbee.stay.connect','omniqora.geo',true),
 ('dishbee.stay.connect','omniqora.delivery-broker',false),
 ('dishbee.stay.connect','omniqora.connect',false),
 ('dishbee.stay','dishbee.one',true),
 ('dishbee.stay','omniqora.payments',true),
 ('dishbee.stay','omniqora.connect',false),
 ('dishbee.stay','omniqora.crm',false),
 ('dishbee.stay','omniqora.integration-hub',false),
 ('dishbee.stay','dishbee.buzz',false),
 ('dishbee.court-pack','dishbee.one',true),
 ('dishbee.court-pack','omniqora.payments',true),
 ('dishbee.court-pack','omniqora.documents',false),
 ('dishbee.court-pack','omniqora.analytics',false),
 ('dishbee.court-connect','dishbee.court-pack',true),
 ('dishbee.court-connect','dishbee.kds',true),
 ('dishbee.court-connect','omniqora.payments',true),
 ('dishbee.court-connect','omniqora.geo',true),
 ('dishbee.court-connect','omniqora.delivery-broker',true),
 ('dishbee.court-connect','omniqora.connect',false),
 ('dishbee.court-connect','omniqora.analytics',false)
) AS v(service_key,depends_on,required)
WHERE EXISTS (SELECT 1 FROM public.service_catalogue s WHERE s.service_key=v.service_key)
  AND EXISTS (SELECT 1 FROM public.service_catalogue s WHERE s.service_key=v.depends_on)
ON CONFLICT(service_key,depends_on_service_key) DO NOTHING;

INSERT INTO public.product_services(product_key,service_key,default_enabled,required)
SELECT v.product_key,v.service_key,v.default_enabled,v.required
FROM (VALUES
 ('dishbee-one','dishbee.one',true,true),
 ('dishbee-one','dishbee.kds',true,true),
 ('dishbee-one','dishbee.epos',true,false),
 ('dishbee-one','omniqora.payments',true,true),
 ('dishbee-one','dishbee.delivery',true,false),
 ('dishbee-one','dishbee.assisted-ordering',false,false),
 ('dishbee-one','dishbee.groups',false,false),
 ('dishbee-one','dishbee.buzz',false,false),
 ('dishbee-one','dishbee.court-pack',false,false),
 ('dishbee-one','dishbee.court-connect',false,false),
 ('dishbee-plus','dishbee-plus.subscription',true,true),
 ('dishbee-plus','dishbee.buzz',false,false),
 ('mealdeck','dishbee.hive',true,true),
 ('mealdeck','dishbee.buzz',false,false),
 ('mealdeck','dishbee.hive-kiosk',false,false),
 ('dishbee','dishbee.hive-kiosk',false,false),
 ('dishbee','dishbee.buzz',false,false),
 ('dishbee-stay','dishbee.stay.connect',true,false),
 ('dishbee-stay','dishbee.stay',false,false),
 ('dishbee-stay','omniqora.marketplace',true,true),
 ('dishbee-stay','omniqora.geo',true,true),
 ('dishbee-stay','omniqora.delivery-broker',true,false),
 ('dishbee-stay','omniqora.connect',true,false),
 ('dishbee-stay','omniqora.crm',true,false),
 ('dishbee-stay','dishbee.buzz',false,false)
) AS v(product_key,service_key,default_enabled,required)
WHERE EXISTS (SELECT 1 FROM public.product_catalogue p WHERE p.product_key=v.product_key)
  AND EXISTS (SELECT 1 FROM public.service_catalogue s WHERE s.service_key=v.service_key)
ON CONFLICT(product_key,service_key) DO NOTHING;

INSERT INTO public.tenant_blueprints(
  blueprint_key,name,description,country_code,category,status,metadata
) VALUES
('dishbee-one-uk','Dishbee One · UK','Dishbee One restaurant operating system with optional Buzz, delivery and Haccora add-ons.','GB','hospitality','active',
 '{"publicBrand":"Dishbee One","masterBrand":"Dishbee"}'::jsonb),
('dishbee-hive-uk','Dishbee Hive · UK','Dark-kitchen/food-hall workspace with independent vendors, central pass and optional venue kiosks.','GB','hospitality','active',
 '{"publicBrand":"Dishbee Hive","hardwarePolicy":{"kiosk":"venue_owned"}}'::jsonb),
('dishbee-plus-uk','Dishbee+ · UK',
 'Multi-category local marketplace with Omniqora shared services and optional Dishbee/Hive restaurant operations.',
 'GB','marketplace','active',
 '{"sourceRepository":"asaffilate01-ship-it/onyn","multiCategory":true}'::jsonb),
('dishbee-stay-connect-uk','Dishbee Stay Connect · UK',
 'Free hotel guest QR portal for properties without their own food facility.',
 'GB','hospitality','active','{"publicBrand":"Dishbee Stay","tier":"connect","monthlyAmountMinor":0}'::jsonb),
('dishbee-stay-uk','Dishbee Stay · UK',
 'Hotel-owned room service/restaurant ordering plus external MealDeck/Dishbee+ access.',
 'GB','hospitality','active','{"publicBrand":"Dishbee Stay","tier":"standard","monthlyAmountMinor":24900}'::jsonb),
('dishbee-court-uk','Dishbee Court Pack · UK',
 'Dishbee One institutional court catering with juror allowance and judges/chambers account workflows.',
 'GB','hospitality','active','{"publicBrand":"Dishbee","vertical":"courts","locationScoped":true}'::jsonb),
('dishbee-court-connect-uk','Dishbee Court Connect · UK',
 'External jury catering for courts without kitchens, using only owned Dishbee/MealDeck food brands and the shared delivery broker for last-mile transport.',
 'GB','hospitality','active',
 '{"publicBrand":"Dishbee Court Connect","externalCatering":true,"foodSupply":"owned_network","externalFoodMarketplace":false,"deliveryModel":"delivery_broker","thirdPartyLastMile":true}'::jsonb)
ON CONFLICT(blueprint_key) DO NOTHING;

INSERT INTO public.blueprint_products(blueprint_key,product_key,required,config)
SELECT v.blueprint_key,v.product_key,v.required,v.config::jsonb
FROM (VALUES
 ('dishbee-one-uk','dishbee-one',true,'{"publicBrand":"Dishbee One"}'),
 ('dishbee-hive-uk','dishbee',true,'{"publicBrand":"Dishbee Hive"}'),
 ('dishbee-plus-uk','dishbee-plus',true,'{"brand":"dishbee+","country":"GB"}'),
 ('dishbee-stay-connect-uk','dishbee-stay',true,'{"tier":"connect"}'),
 ('dishbee-stay-uk','dishbee-stay',true,'{"tier":"standard"}'),
 ('dishbee-court-uk','dishbee-one',true,'{"vertical":"courts"}'),
 ('dishbee-court-connect-uk','dishbee-one',true,'{"vertical":"courts","externalCatering":true}')
) AS v(blueprint_key,product_key,required,config)
WHERE EXISTS (SELECT 1 FROM public.tenant_blueprints b WHERE b.blueprint_key=v.blueprint_key)
  AND EXISTS (SELECT 1 FROM public.product_catalogue p WHERE p.product_key=v.product_key)
ON CONFLICT(blueprint_key,product_key) DO NOTHING;

INSERT INTO public.blueprint_services(blueprint_key,service_key,required,config)
SELECT v.blueprint_key,v.service_key,v.required,v.config::jsonb
FROM (VALUES
 ('dishbee-one-uk','dishbee.one',true,'{}'),
 ('dishbee-one-uk','dishbee.kds',true,'{}'),
 ('dishbee-one-uk','omniqora.payments',true,'{}'),
 ('dishbee-one-uk','dishbee.epos',false,'{}'),
 ('dishbee-one-uk','dishbee.delivery',false,'{}'),
 ('dishbee-one-uk','dishbee.buzz',false,'{}'),
 ('dishbee-hive-uk','dishbee.hive',true,'{}'),
 ('dishbee-hive-uk','dishbee.kds',true,'{}'),
 ('dishbee-hive-uk','omniqora.payments',true,'{}'),
 ('dishbee-hive-uk','dishbee.delivery',false,'{}'),
 ('dishbee-hive-uk','dishbee.hive-kiosk',false,'{"hardwareOwner":"venue"}'),
 ('dishbee-hive-uk','dishbee.buzz',false,'{}'),
 ('dishbee-plus-uk','omniqora.identity',true,'{}'),
 ('dishbee-plus-uk','omniqora.marketplace',true,'{}'),
 ('dishbee-plus-uk','omniqora.payments',true,'{}'),
 ('dishbee-plus-uk','omniqora.geo',true,'{}'),
 ('dishbee-plus-uk','omniqora.dispatch',false,'{}'),
 ('dishbee-plus-uk','omniqora.tracking',false,'{}'),
 ('dishbee-plus-uk','omniqora.crm',false,'{}'),
 ('dishbee-plus-uk','omniqora.connect',false,'{}'),
 ('dishbee-plus-uk','omniqora.journeys',false,'{}'),
 ('dishbee-plus-uk','omniqora.rfm',false,'{}'),
 ('dishbee-plus-uk','omniqora.feedback',false,'{}'),
 ('dishbee-plus-uk','omniqora.analytics',false,'{}'),
 ('dishbee-plus-uk','zoryn.rewards',false,'{}'),
 ('dishbee-stay-connect-uk','dishbee.stay.connect',true,'{}'),
 ('dishbee-stay-connect-uk','omniqora.marketplace',true,'{}'),
 ('dishbee-stay-connect-uk','omniqora.geo',true,'{}'),
 ('dishbee-stay-uk','dishbee.stay',true,'{}'),
 ('dishbee-stay-uk','dishbee.one',true,'{}'),
 ('dishbee-stay-uk','omniqora.payments',true,'{}'),
 ('dishbee-stay-uk','omniqora.connect',false,'{}'),
 ('dishbee-stay-uk','dishbee.buzz',false,'{}'),
 ('dishbee-court-uk','dishbee.one',true,'{}'),
 ('dishbee-court-uk','dishbee.court-pack',true,'{}'),
 ('dishbee-court-uk','omniqora.payments',true,'{}'),
 ('dishbee-court-uk','dishbee.buzz',false,'{}'),
 ('dishbee-court-connect-uk','dishbee.one',true,'{}'),
 ('dishbee-court-connect-uk','dishbee.court-pack',true,'{}'),
 ('dishbee-court-connect-uk','dishbee.court-connect',true,'{}'),
 ('dishbee-court-connect-uk','dishbee.kds',true,'{}'),
 ('dishbee-court-connect-uk','omniqora.payments',true,'{}'),
 ('dishbee-court-connect-uk','omniqora.geo',true,'{}'),
 ('dishbee-court-connect-uk','dishbee.buzz',false,'{}')
) AS v(blueprint_key,service_key,required,config)
WHERE EXISTS (SELECT 1 FROM public.tenant_blueprints b WHERE b.blueprint_key=v.blueprint_key)
  AND EXISTS (SELECT 1 FROM public.service_catalogue s WHERE s.service_key=v.service_key)
ON CONFLICT(blueprint_key,service_key) DO NOTHING;
