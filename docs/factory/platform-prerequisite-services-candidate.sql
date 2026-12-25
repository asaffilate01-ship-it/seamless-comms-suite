-- Forward-only candidate for a tracked migration. Rehearse first; apply once.
-- Restores the four platform services the remaining Haccora services require,
-- insert-only, from the reviewed sources 20261003203000_omniqora_core_completion_v3.sql
-- (ai-governance, connectors, graphrag) and
-- 20261003235900_omniqora_channels_regulatory_monitoring.sql (regulatory-monitoring).
-- Service rows and the requirements between them are the source rows unchanged.
-- Not restored: the source links that switch these four on by default for the
-- Omniqora product, which a tenant already holds. No price, offer, entitlement,
-- provider, tenant product or tenant service is written and no existing row
-- changes. It stops if any of the four already exists.
DO $$
BEGIN
  IF EXISTS(SELECT 1 FROM public.service_catalogue WHERE service_key IN
       ('omniqora.ai-governance','omniqora.connectors','omniqora.graphrag','omniqora.regulatory-monitoring'))
     OR EXISTS(SELECT 1 FROM public.service_dependencies WHERE service_key IN
       ('omniqora.ai-governance','omniqora.connectors','omniqora.graphrag','omniqora.regulatory-monitoring')
       OR depends_on_service_key IN
       ('omniqora.ai-governance','omniqora.connectors','omniqora.graphrag','omniqora.regulatory-monitoring')) THEN
    RAISE EXCEPTION 'Check platform prerequisite hosted baseline';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.product_catalogue WHERE product_key='omniqora')
     OR (SELECT count(*) FROM public.service_catalogue WHERE service_key IN ('omniqora.ai','omniqora.identity') AND status<>'retired')<>2 THEN
    RAISE EXCEPTION 'Platform prerequisite requirements missing';
  END IF;
END $$;

INSERT INTO public.service_catalogue(service_key,name,description,family,owner_product_key,billable,provisioning_mode,status) VALUES
('omniqora.ai-governance','Enterprise AI Governance','Use-case register, evidence, approvals, pilots, budgets and suspension controls.','ai','omniqora',true,'automatic','active'),
('omniqora.connectors','Connector Hub','Provider health, sync state, webhook inbox and reconciliation across products.','integration','omniqora',true,'automatic','active'),
('omniqora.graphrag','GraphRAG','Evidence-grounded RAG, graph retrieval and reviewed graph extraction orchestration.','ai','omniqora',true,'external','active');

INSERT INTO public.service_catalogue(
 service_key,name,description,family,owner_product_key,billable,provisioning_mode,status,implementation_status
) VALUES
 ('omniqora.regulatory-monitoring','Regulatory Monitoring','Versioned authority-source monitoring, outage/change evidence and reviewed impact tracking.','compliance','omniqora',true,'automatic','active','built_main');

INSERT INTO public.service_dependencies(service_key,depends_on_service_key) VALUES
 ('omniqora.ai-governance','omniqora.ai'),
 ('omniqora.graphrag','omniqora.ai'),
 ('omniqora.connectors','omniqora.identity'),
 ('omniqora.regulatory-monitoring','omniqora.connectors'),
 ('omniqora.regulatory-monitoring','omniqora.graphrag');
