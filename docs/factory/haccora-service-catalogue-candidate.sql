-- Forward-only candidate for a tracked migration. Rehearse first; apply once.
-- Restores the Haccora service catalogue from the reviewed source
-- 20261004010000_haccora_saas_factory.sql, insert-only. Service rows are the
-- source rows unchanged. Differences from the source, each narrower:
--   * Every product link is optional and off by default. The source switched
--     eight of them on by default and made four required.
--   * Four services are left out because a platform service they require is not
--     in the hosted catalogue, and a service must not be requestable without its
--     requirement: haccora.ai-copilot (omniqora.ai-governance), haccora.graphrag
--     (omniqora.graphrag), haccora.regulatory-intelligence (haccora.graphrag and
--     omniqora.regulatory-monitoring) and haccora.dishbee-sync (omniqora.connectors).
--   * The Haccora product row, the blueprints and the service_product_dependencies
--     table of the source are not touched or created.
-- No price, offer, entitlement, provider, tenant product or tenant service is
-- written, and no existing row changes. It stops if any Haccora service exists.
DO $$
BEGIN
  IF EXISTS(SELECT 1 FROM public.service_catalogue WHERE service_key LIKE 'haccora.%')
     OR EXISTS(SELECT 1 FROM public.product_services WHERE service_key LIKE 'haccora.%')
     OR EXISTS(SELECT 1 FROM public.service_dependencies WHERE service_key LIKE 'haccora.%' OR depends_on_service_key LIKE 'haccora.%') THEN
    RAISE EXCEPTION 'Check Haccora catalogue hosted baseline';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.product_catalogue WHERE product_key='haccora')
     OR NOT EXISTS(SELECT 1 FROM public.product_catalogue WHERE product_key='dishbee')
     OR (SELECT count(*) FROM public.service_catalogue WHERE service_key IN ('omniqora.ai','omniqora.rrci','omniqora.analytics') AND status<>'retired')<>3 THEN
    RAISE EXCEPTION 'Haccora catalogue prerequisites missing';
  END IF;
END $$;

INSERT INTO public.service_catalogue(
  service_key,name,description,family,owner_product_key,billable,provisioning_mode,status,implementation_status
) VALUES
 ('haccora.core','Haccora Core','Core food-safety workspace, tenancy, locations, checks and controlled evidence.','compliance','haccora',true,'external','active','built_main'),
 ('haccora.haccp','HACCP Management','Versioned HACCP plans, hazards, controls, monitoring and corrective actions.','compliance','haccora',true,'external','active','built_main'),
 ('haccora.allergens','Allergen & PPDS','Ingredient, recipe, allergen, PPDS and menu-change review workflows.','compliance','haccora',true,'external','active','built_main'),
 ('haccora.evidence','Compliance Evidence','Temperatures, cleaning, checks, documents and tamper-evident inspection evidence.','compliance','haccora',true,'external','active','built_main'),
 ('haccora.traceability','Traceability & Recall','Supplier, goods-in, batch, traceability and recall workflows.','compliance','haccora',true,'external','active','built_main'),
 ('haccora.training','Food Safety Training','Role-based training, refresher and competency evidence.','compliance','haccora',true,'external','active','built_main'),
 ('haccora.inspections','Inspection Readiness','Scoped inspector access, audit preparation and evidence export.','compliance','haccora',true,'external','active','built_main'),
 ('haccora.sensors','Sensors & IoT','Provisioning and ingestion for approved food-safety sensors.','compliance','haccora',true,'external','active','built_main'),
 ('haccora.document-ai','Haccora Document AI','Reviewed extraction from specifications, certificates, labels and compliance evidence.','ai','haccora',true,'automatic','active','built_main'),
 ('haccora.rag','Haccora RAG','Evidence-grounded retrieval across approved Haccora documents and records.','ai','haccora',true,'automatic','active','built_main'),
 ('haccora.analytics','Haccora Analytics','Compliance KPIs, multi-site readiness, trends and exception reporting.','analytics','haccora',true,'automatic','active','built_main');

INSERT INTO public.service_dependencies(service_key,depends_on_service_key,required) VALUES
 ('haccora.haccp','haccora.core',true),
 ('haccora.allergens','haccora.core',true),
 ('haccora.evidence','haccora.core',true),
 ('haccora.traceability','haccora.core',true),
 ('haccora.training','haccora.core',true),
 ('haccora.inspections','haccora.core',true),
 ('haccora.sensors','haccora.core',true),
 ('haccora.document-ai','haccora.core',true),
 ('haccora.document-ai','omniqora.ai',true),
 ('haccora.rag','haccora.core',true),
 ('haccora.rag','omniqora.ai',true),
 ('haccora.rag','omniqora.rrci',true),
 ('haccora.analytics','haccora.core',true),
 ('haccora.analytics','omniqora.analytics',true);

INSERT INTO public.product_services(product_key,service_key,default_enabled,required) VALUES
 ('haccora','haccora.core',false,false),
 ('haccora','haccora.haccp',false,false),
 ('haccora','haccora.allergens',false,false),
 ('haccora','haccora.evidence',false,false),
 ('haccora','haccora.traceability',false,false),
 ('haccora','haccora.training',false,false),
 ('haccora','haccora.inspections',false,false),
 ('haccora','haccora.sensors',false,false),
 ('haccora','haccora.document-ai',false,false),
 ('haccora','haccora.rag',false,false),
 ('haccora','haccora.analytics',false,false),
 ('dishbee','haccora.core',false,false);
