-- Forward-only candidate for a tracked migration. Rehearse first; apply once.
-- Completes the Haccora service catalogue with the four services entry 0026 left
-- out, now that the platform services they require exist. Insert-only from the
-- reviewed source 20261004010000_haccora_saas_factory.sql: service rows and
-- requirements are the source rows unchanged; every product link is optional and
-- off by default, where the source left them off as well. No price, offer,
-- entitlement, provider, tenant product or tenant service is written and no
-- existing row changes. It stops if any of the four exists or a requirement is absent.
DO $$
BEGIN
  IF EXISTS(SELECT 1 FROM public.service_catalogue WHERE service_key IN
       ('haccora.ai-copilot','haccora.graphrag','haccora.regulatory-intelligence','haccora.dishbee-sync')) THEN
    RAISE EXCEPTION 'Check remaining Haccora hosted baseline';
  END IF;
  IF (SELECT count(*) FROM public.service_catalogue WHERE status<>'retired' AND service_key IN
       ('haccora.core','haccora.rag','omniqora.ai','omniqora.ai-governance','omniqora.intelligence-runtime',
        'omniqora.graphrag','omniqora.regulatory-monitoring','omniqora.connectors'))<>8 THEN
    RAISE EXCEPTION 'Remaining Haccora requirements missing';
  END IF;
END $$;

INSERT INTO public.service_catalogue(
  service_key,name,description,family,owner_product_key,billable,provisioning_mode,status,implementation_status
) VALUES
 ('haccora.ai-copilot','Haccora AI Copilot','Governed food-safety assistant with review-required compliance proposals.','ai','haccora',true,'automatic','active','built_main'),
 ('haccora.graphrag','Haccora GraphRAG','Relationship-aware investigation across menu, ingredient, supplier, hazard, control and evidence graphs.','ai','haccora',true,'automatic','active','built_main'),
 ('haccora.regulatory-intelligence','Haccora Regulatory Intelligence','Reviewed regulatory-source monitoring and impact tracking for food-safety controls.','compliance','haccora',true,'automatic','active','built_main'),
 ('haccora.dishbee-sync','Haccora for Dishbee','Entitlement-driven Dishbee/Haccora tenant, location, people, menu, supplier and compliance-status synchronisation.','integration','haccora',true,'automatic','active','built_main');

INSERT INTO public.service_dependencies(service_key,depends_on_service_key,required) VALUES
 ('haccora.ai-copilot','haccora.core',true),
 ('haccora.ai-copilot','omniqora.ai',true),
 ('haccora.ai-copilot','omniqora.ai-governance',true),
 ('haccora.ai-copilot','omniqora.intelligence-runtime',true),
 ('haccora.graphrag','haccora.rag',true),
 ('haccora.graphrag','omniqora.graphrag',true),
 ('haccora.regulatory-intelligence','haccora.graphrag',true),
 ('haccora.regulatory-intelligence','omniqora.regulatory-monitoring',true),
 ('haccora.dishbee-sync','haccora.core',true),
 ('haccora.dishbee-sync','omniqora.connectors',true);

INSERT INTO public.product_services(product_key,service_key,default_enabled,required) VALUES
 ('haccora','haccora.ai-copilot',false,false),
 ('haccora','haccora.graphrag',false,false),
 ('haccora','haccora.regulatory-intelligence',false,false),
 ('haccora','haccora.dishbee-sync',false,false),
 ('dishbee','haccora.dishbee-sync',false,false);
