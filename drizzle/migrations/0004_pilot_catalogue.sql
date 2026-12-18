-- Catalogue only. Keep the current control-plane RPC and existing activation decisions.
set local lock_timeout='5s';
do $$ begin
 if to_regclass('public.factory_reviews') is null or to_regclass('public.product_workspace_types') is not null
 or exists(select from public.tenant_products where product_key in ('kindelo','lawquo','formationgenie','fastremit','business360'))
 then raise exception 'Check pilot catalogue and tenant assignments first'; end if;
end $$;
create or replace function public.has_tenant_entitlement(_tenant uuid,_service text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.tenant_services s where s.tenant_id=_tenant and s.service_key=_service
  and s.valid_from<=now() and (s.status='active' or (s.status='trial' and s.valid_until is not null))
  and (s.valid_until is null or s.valid_until>now()));
$$;
-- 20261005063000_business360_factory.sql
-- Catalogue registration only: no tenant activation, billing price or live connection.

INSERT INTO public.product_catalogue(product_key,name,description,category,deployment_mode,status,product_role,parent_product_key,implementation_status,metadata)
VALUES('business360','Business360','Business discovery, financial analysis, improvement and transaction planning.','professional-services','hybrid','beta','landlord','omniqora','built_main',
 '{"systemOfRecord":"Transformation service","hostRoute":"/app/transformation","standalonePath":"apps/business360-standalone","liveVerified":false,"activation":"operator-reviewed","identityBoundary":"tenant and restricted engagement project"}')
ON CONFLICT(product_key) DO UPDATE SET name=excluded.name,description=excluded.description,category=excluded.category,deployment_mode=excluded.deployment_mode,product_role=excluded.product_role,parent_product_key=excluded.parent_product_key,implementation_status=excluded.implementation_status,metadata=public.product_catalogue.metadata||excluded.metadata,updated_at=now();

INSERT INTO public.service_catalogue(service_key,name,description,family,owner_product_key,billable,provisioning_mode,status,implementation_status,metadata)
VALUES('business360.core','Business360 Audit and Transformation','Standalone or add-on access to discovery, evidence, KPIs and reviewed plans.','intelligence','business360',true,'manual','beta','built_main',
 '{"activationRequires":["deployed_service","postgres_rls","identity_mapping","tenant_entitlement","controlled_smoke_test"],"aiPolicyRequired":true,"pricingDecisionRequired":true}')
ON CONFLICT(service_key) DO UPDATE SET name=excluded.name,description=excluded.description,family=excluded.family,owner_product_key=excluded.owner_product_key,provisioning_mode=excluded.provisioning_mode,implementation_status=excluded.implementation_status,metadata=public.service_catalogue.metadata||excluded.metadata,updated_at=now();

INSERT INTO public.product_services(product_key,service_key,default_enabled,required,metadata) VALUES
 ('business360','business360.core',true,true,'{}'),
 ('omniqora','business360.core',false,false,'{"mode":"add-on","route":"/app/transformation"}')
ON CONFLICT(product_key,service_key) DO UPDATE SET default_enabled=excluded.default_enabled,required=excluded.required,metadata=excluded.metadata;

INSERT INTO public.tenant_blueprints(blueprint_key,name,description,category,status,metadata)
VALUES('business360-advisory','Business360 advisory workspace','Restricted business audit and transaction engagements; operator activation required.','professional-services','active','{"automaticActivation":false,"clientSeparation":"separate tenant or restricted project","commercialPricing":"not-set"}')
ON CONFLICT(blueprint_key) DO UPDATE SET name=excluded.name,description=excluded.description,metadata=public.tenant_blueprints.metadata||excluded.metadata;
INSERT INTO public.blueprint_products(blueprint_key,product_key,required,config)
VALUES('business360-advisory','business360',true,'{"activation":"manual","deployment":"choose-hosted-or-standalone"}')
ON CONFLICT(blueprint_key,product_key) DO NOTHING;
INSERT INTO public.blueprint_services(blueprint_key,service_key,required,config)
VALUES('business360-advisory','business360.core',true,'{"activation":"manual"}')
ON CONFLICT(blueprint_key,service_key) DO NOTHING;

-- 20261005071000_formationgenie_factory_readiness.sql
-- Extend the existing FormationGenie catalogue without provisioning tenants or enabling billing.

update public.product_catalogue set metadata=metadata || '{"repository":"https://github.com/asaffilate01-ship-it/formation-genie-magic","systemOfRecord":"FormationGenie corporate workspace","connectionContract":"tenant-snapshot-v4","rollout":"configuration-and-staging-required"}'::jsonb, updated_at=now()
where product_key='formationgenie';
update public.service_catalogue set metadata=metadata || '{"filingProviderEnabled":false,"identityProviderEnabled":false,"humanApprovalRequired":true,"provisioning":"external-manual-workspace-binding"}'::jsonb, updated_at=now()
where service_key='formationgenie.secretarial';
insert into public.product_services(product_key,service_key,default_enabled,required,metadata) values
 ('omniqora-accounts','formationgenie.secretarial',false,false,'{"scope":"optional external company-secretarial service","runtime":"company-mapping-and-receiver-required"}'),
 ('formationgenie','omniqora.analytics',false,false,'{"scope":"minimal aggregate data only","runtime":"not-connected"}'),
 ('formationgenie','omniqora.connect',false,false,'{"scope":"consented reminders and notifications","runtime":"consumer-required"}'),
 ('formationgenie','omniqora.intelligence-runtime',false,false,'{"scope":"review-only recommendations","runtime":"adapter-required","noFilingAuthority":true}')
on conflict(product_key,service_key) do update set metadata=public.product_services.metadata || excluded.metadata;
insert into public.tenant_blueprints(blueprint_key,name,description,country_code,category,status,metadata) values
 ('formationgenie-business-gb','FormationGenie UK business','One business workspace linked to one Omniqora tenant. Corporate records stay in FormationGenie.','GB','business-services','active','{"product":"formationgenie","workspaceMode":"business","provisioning":"manual","launchEvidenceRequired":true}'),
 ('formationgenie-practice-gb','FormationGenie accountancy practice','One practice workspace linked to one Omniqora tenant. Client companies have scoped approvals, not platform administration.','GB','business-services','active','{"product":"formationgenie","workspaceMode":"practice","provisioning":"manual","launchEvidenceRequired":true}')
on conflict(blueprint_key) do update set name=excluded.name,description=excluded.description,metadata=excluded.metadata;
insert into public.blueprint_products(blueprint_key,product_key,required,config) values
 ('formationgenie-business-gb','formationgenie',true,'{"externalWorkspaceRequired":true,"workspaceMode":"business"}'),
 ('formationgenie-practice-gb','formationgenie',true,'{"externalWorkspaceRequired":true,"workspaceMode":"practice"}')
on conflict(blueprint_key,product_key) do update set required=excluded.required,config=excluded.config;
insert into public.blueprint_services(blueprint_key,service_key,required,config) values
 ('formationgenie-business-gb','formationgenie.secretarial',true,'{"provisioning":"external","liveFiling":false}'),
 ('formationgenie-practice-gb','formationgenie.secretarial',true,'{"provisioning":"external","liveFiling":false}')
on conflict(blueprint_key,service_key) do update set required=excluded.required,config=excluded.config;

-- 20261005071500_moneybridge_factory_advisory.sql
-- Preserve the existing fastremit machine identity; MoneyBridge is the display brand.

INSERT INTO public.product_catalogue(product_key,name,description,category,deployment_mode,status,metadata)
VALUES('fastremit','MoneyBridge','Remittance operations with a separate operator data plane.','fintech','external','beta',
  '{"display_brand":"MoneyBridge","deployment_isolation":"one-operator-per-database","shared_database_multitenancy":false,"ai_authority":"advisory-only","repository":"asaffilate01-ship-it/screen-shot-magic-526"}'::jsonb)
ON CONFLICT(product_key) DO UPDATE SET name = excluded.name, description = excluded.description,
  metadata = public.product_catalogue.metadata || excluded.metadata, updated_at = now();

INSERT INTO public.product_services(product_key,service_key,default_enabled,required)
VALUES('fastremit','omniqora.ai',false,false),('fastremit','omniqora.analytics',false,false)
ON CONFLICT DO NOTHING;

INSERT INTO public.tenant_blueprints(blueprint_key,name,description,country_code,category,status,metadata)
VALUES('moneybridge-uk','MoneyBridge operator · UK','Separate remittance deployment per operator. Stage and verify provider, tenant and advisory connections before activation.','GB','fintech','draft',
  '{"automatic_launch":false,"requires_isolated_data_plane":true,"customers_are_tenants":false,"authority":"MoneyBridge retains funding, payment and compliance decisions"}'::jsonb)
ON CONFLICT DO NOTHING;
INSERT INTO public.blueprint_products(blueprint_key,product_key,required,config)
VALUES('moneybridge-uk','fastremit',true,'{"country":"GB","currency":"GBP","timezone":"Europe/London","omniqora_mode":"off","requires_isolated_data_plane":true}'::jsonb)
ON CONFLICT DO NOTHING;
-- No tenant, credential, service activation or customer data is provisioned by this migration.

-- 20261009123000_lawquo_saas_factory.sql
-- Lawquo is a first-class legal SaaS product in Omniqora. The marketplace is a
-- Lawquo workspace/surface, not a separate top-level SaaS product.
UPDATE public.product_catalogue
SET
  name = 'Lawquo',
  description = 'International legal marketplace and legal practice operating system.',
  category = 'legal',
  deployment_mode = 'external',

  metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object(
    'architecture', 'landlord-with-workspaces',
    'canonicalRepository', 'https://github.com/asaffilate01-ship-it/law-remix.git',
    'marketplaceIsWorkspace', true
  ),
  updated_at = now()
WHERE product_key = 'lawquo';

INSERT INTO public.service_catalogue
(service_key,name,description,family,owner_product_key,billable,provisioning_mode,status,metadata)
VALUES
('lawquo.core','Lawquo Core','Legal identities, professional memberships, matters and base product capabilities.','legal','lawquo',true,'external','active','{"surface":"core"}'),
('lawquo.marketplace','Lawquo Marketplace','International verified-lawyer discovery, matching, enquiries, quotes and instructions.','marketplace','lawquo',true,'external','active','{"surface":"marketplace"}'),
('lawquo.verification','Lawquo Verification','Professional identity, regulator/bar registration and practising-status verification workflows.','compliance','lawquo',true,'external','active','{"surface":"verification"}'),
('lawquo.pro','Lawquo Pro','Practice management, matters, documents, tasks, billing and legal operations for firms and practitioners.','legal','lawquo',true,'external','active','{"surface":"pro"}'),
('lawquo.chambers','Lawquo Chambers','Chambers and barrister administration, profiles, clerking and marketplace participation.','legal','lawquo',true,'external','active','{"surface":"chambers"}'),
('lawquo.client-portal','Lawquo Client Portal','Client matter room, documents, messages, instructions and approved updates.','legal','lawquo',true,'external','active','{"surface":"client"}'),
('lawquo.intelligence','Lawquo Intelligence','Governed legal AI, matter intelligence and reviewed drafting.','ai','lawquo',true,'external','active','{"surface":"intelligence"}')
ON CONFLICT (service_key) DO UPDATE SET
  name=EXCLUDED.name,
  description=EXCLUDED.description,
  family=EXCLUDED.family,
  owner_product_key=EXCLUDED.owner_product_key,
  billable=EXCLUDED.billable,
  provisioning_mode=EXCLUDED.provisioning_mode,
  status=EXCLUDED.status,
  metadata=EXCLUDED.metadata,
  updated_at=now();

INSERT INTO public.service_dependencies(service_key,depends_on_service_key,required)
VALUES
('lawquo.marketplace','lawquo.core',true),
('lawquo.marketplace','lawquo.verification',true),
('lawquo.verification','lawquo.core',true),
('lawquo.pro','lawquo.core',true),
('lawquo.chambers','lawquo.core',true),
('lawquo.client-portal','lawquo.core',true),
('lawquo.intelligence','lawquo.core',true),
('lawquo.intelligence','omniqora.ai',true),
('lawquo.marketplace','omniqora.marketplace',true)
ON CONFLICT (service_key,depends_on_service_key) DO UPDATE SET required=EXCLUDED.required;

INSERT INTO public.product_services(product_key,service_key,default_enabled,required,metadata)
VALUES
('lawquo','lawquo.core',true,true,'{"surface":"core"}'),
('lawquo','lawquo.marketplace',true,true,'{"surface":"marketplace"}'),
('lawquo','lawquo.verification',true,true,'{"surface":"verification"}'),
('lawquo','lawquo.pro',false,false,'{"surface":"pro"}'),
('lawquo','lawquo.chambers',false,false,'{"surface":"chambers"}'),
('lawquo','lawquo.client-portal',true,false,'{"surface":"client"}'),
('lawquo','lawquo.intelligence',true,false,'{"surface":"intelligence"}'),
('lawquo','omniqora.identity',true,true,'{"shared":true}'),
('lawquo','omniqora.marketplace',true,true,'{"shared":true}'),
('lawquo','omniqora.crm',false,false,'{"shared":true}'),
('lawquo','omniqora.connect',false,false,'{"shared":true}'),
('lawquo','omniqora.analytics',false,false,'{"shared":true}'),
('lawquo','omniqora.payments',false,false,'{"shared":true}'),
('lawquo','omniqora.ai',true,false,'{"shared":true}')
ON CONFLICT (product_key,service_key) DO UPDATE SET
  default_enabled=EXCLUDED.default_enabled,
  required=EXCLUDED.required,
  metadata=EXCLUDED.metadata;

CREATE TABLE IF NOT EXISTS public.product_workspace_types (
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
  workspace_type text NOT NULL CHECK (workspace_type ~ '^[a-z0-9][a-z0-9_-]{1,60}$'),
  name text NOT NULL,
  description text,
  system_workspace boolean NOT NULL DEFAULT false,
  allow_multiple boolean NOT NULL DEFAULT true,
  default_services text[] NOT NULL DEFAULT '{}',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(product_key,workspace_type)
);

ALTER TABLE public.product_workspace_types ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_workspace_types FROM anon, authenticated;
GRANT ALL ON public.product_workspace_types TO service_role;
GRANT SELECT ON public.product_workspace_types TO authenticated;

DROP POLICY IF EXISTS "catalogue workspace types read" ON public.product_workspace_types;
CREATE POLICY "catalogue workspace types read"
ON public.product_workspace_types FOR SELECT TO authenticated USING (true);

INSERT INTO public.product_workspace_types
(product_key,workspace_type,name,description,system_workspace,allow_multiple,default_services,metadata)
VALUES
('lawquo','landlord','Lawquo Landlord','Platform governance, jurisdiction catalogue, verification rules, moderation and tenant provisioning.',true,false,ARRAY['lawquo.core','lawquo.verification'],'{"audience":"platform"}'),
('lawquo','marketplace','Lawquo Marketplace','Public international legal marketplace and cross-border matching surface.',true,false,ARRAY['lawquo.core','lawquo.marketplace','lawquo.verification','lawquo.client-portal'],'{"audience":"public-and-client"}'),
('lawquo','firm','Law Firm','Law-firm tenant workspace with staff, matters and optional marketplace participation.',false,true,ARRAY['lawquo.core','lawquo.pro','lawquo.client-portal'],'{"audience":"organisation"}'),
('lawquo','chambers','Chambers','Barristers chambers tenant workspace with clerking and marketplace participation.',false,true,ARRAY['lawquo.core','lawquo.chambers','lawquo.client-portal'],'{"audience":"organisation"}'),
('lawquo','solo_practitioner','Solo Practitioner','Individual solicitor, barrister, advocate or attorney workspace.',false,true,ARRAY['lawquo.core','lawquo.pro','lawquo.client-portal'],'{"audience":"professional"}'),
('lawquo','client','Client','Client-facing workspace linked to one or more instructed matters.',false,true,ARRAY['lawquo.core','lawquo.client-portal'],'{"audience":"client"}')
ON CONFLICT (product_key,workspace_type) DO UPDATE SET
  name=EXCLUDED.name,
  description=EXCLUDED.description,
  system_workspace=EXCLUDED.system_workspace,
  allow_multiple=EXCLUDED.allow_multiple,
  default_services=EXCLUDED.default_services,
  metadata=EXCLUDED.metadata,
  updated_at=now();

INSERT INTO public.tenant_blueprints
(blueprint_key,name,description,country_code,category,status,metadata)
VALUES
('lawquo-platform','Lawquo Platform','Lawquo landlord plus global marketplace system workspaces.',NULL,'legal','active','{"workspaceTypes":["landlord","marketplace"]}'),
('lawquo-firm-uk','Lawquo Firm · UK','UK law-firm workspace with marketplace participation and practice-management capability.','GB','legal','active','{"workspaceType":"firm"}'),
('lawquo-chambers-uk','Lawquo Chambers · UK','UK chambers workspace with clerking and marketplace participation.','GB','legal','active','{"workspaceType":"chambers"}'),
('lawquo-solo-uk','Lawquo Solo Practitioner · UK','UK individual legal-professional workspace.','GB','legal','active','{"workspaceType":"solo_practitioner"}')
ON CONFLICT (blueprint_key) DO UPDATE SET
  name=EXCLUDED.name,
  description=EXCLUDED.description,
  country_code=EXCLUDED.country_code,
  category=EXCLUDED.category,
  status='active',
  metadata=EXCLUDED.metadata;

INSERT INTO public.blueprint_products(blueprint_key,product_key,required,config)
VALUES
('lawquo-platform','lawquo',true,'{"workspaceTypes":["landlord","marketplace"]}'),
('lawquo-firm-uk','lawquo',true,'{"workspaceType":"firm"}'),
('lawquo-chambers-uk','lawquo',true,'{"workspaceType":"chambers"}'),
('lawquo-solo-uk','lawquo',true,'{"workspaceType":"solo_practitioner"}')
ON CONFLICT (blueprint_key,product_key) DO UPDATE SET required=EXCLUDED.required,config=EXCLUDED.config;

INSERT INTO public.blueprint_services(blueprint_key,service_key,required,config)
VALUES
('lawquo-platform','lawquo.core',true,'{}'),
('lawquo-platform','lawquo.marketplace',true,'{}'),
('lawquo-platform','lawquo.verification',true,'{}'),
('lawquo-platform','lawquo.client-portal',false,'{}'),
('lawquo-platform','lawquo.intelligence',false,'{}'),
('lawquo-platform','omniqora.marketplace',true,'{}'),
('lawquo-platform','omniqora.ai',false,'{}'),
('lawquo-platform','omniqora.analytics',false,'{}'),
('lawquo-firm-uk','lawquo.core',true,'{}'),
('lawquo-firm-uk','lawquo.pro',true,'{}'),
('lawquo-firm-uk','lawquo.client-portal',true,'{}'),
('lawquo-firm-uk','lawquo.marketplace',false,'{}'),
('lawquo-firm-uk','lawquo.intelligence',false,'{}'),
('lawquo-firm-uk','omniqora.connect',false,'{}'),
('lawquo-firm-uk','omniqora.crm',false,'{}'),
('lawquo-firm-uk','omniqora.analytics',false,'{}'),
('lawquo-chambers-uk','lawquo.core',true,'{}'),
('lawquo-chambers-uk','lawquo.chambers',true,'{}'),
('lawquo-chambers-uk','lawquo.client-portal',true,'{}'),
('lawquo-chambers-uk','lawquo.marketplace',false,'{}'),
('lawquo-chambers-uk','lawquo.intelligence',false,'{}'),
('lawquo-solo-uk','lawquo.core',true,'{}'),
('lawquo-solo-uk','lawquo.pro',true,'{}'),
('lawquo-solo-uk','lawquo.client-portal',true,'{}'),
('lawquo-solo-uk','lawquo.marketplace',false,'{}'),
('lawquo-solo-uk','lawquo.intelligence',false,'{}')
ON CONFLICT (blueprint_key,service_key) DO UPDATE SET required=EXCLUDED.required,config=EXCLUDED.config;

-- 20261010110000_regulatory_audit_factory_registration.sql
-- Reusable regulatory evidence audit service; registration only, never live-activate.

INSERT INTO public.service_catalogue(service_key,name,description,family,owner_product_key,billable,provisioning_mode,status,metadata)
VALUES ('omniqora.regulatory-audit','Regulatory Audit & Evidence','Tenant-scoped draft evidence packs, daily/on-demand schedules and reviewed regulator-specific exports.','compliance',NULL,false,'manual','beta',
'{"authority":"review-only","submissions_enabled":false,"model_authority":"advisory","needs_isolated_financial_data":true,"implementation":"registration-only","liveVerified":false}'::jsonb)
ON CONFLICT(service_key) DO UPDATE SET description=EXCLUDED.description,metadata=public.service_catalogue.metadata||EXCLUDED.metadata,updated_at=now();
INSERT INTO public.product_services(product_key,service_key,default_enabled,required,metadata)
VALUES('fastremit','omniqora.regulatory-audit',false,false,'{"operator_data_plane":"isolated","regulators":["HMRC","FCA"],"review_required":true}'::jsonb)
ON CONFLICT(product_key,service_key) DO NOTHING;
INSERT INTO public.blueprint_services(blueprint_key,service_key,required,config)
VALUES('moneybridge-uk','omniqora.regulatory-audit',false,'{"initial_mode":"disabled","schedule":"daily-or-manual","exports":"draft","submission":"human-reviewed-only"}'::jsonb)
ON CONFLICT(blueprint_key,service_key) DO NOTHING;

-- 20261218223000_kindelo_uk_white_label_factory.sql
-- Kindelo UK as a first-class landlord product in Omniqora SaaS Factory.
-- Zero Kindelo production users/providers are moved or activated by this migration.
-- Keeps the pre-existing kindelo-uk (and kindelo-de) blueprints unchanged.

UPDATE public.product_catalogue
SET name='Kindelo',
    description='UK childcare SaaS landlord with a first operating agency and optional isolated white-label tenants.',
    category='childcare',
    deployment_mode='external',
    metadata=COALESCE(metadata,'{}'::jsonb) || jsonb_build_object(
      'architecture','landlord-with-workspaces',
      'canonicalRepository','https://github.com/asaffilate01-ship-it/kindelo-uk.git',
      'controlPlane','omniqora',
      'dataPlane','external',
      'initialOperatingTenant','kindelo-uk',
      'defaultCountry','GB',
      'whiteLabelProvisioning','blocked-pending-tenant-isolation-and-regulatory-review',
      'regulatoryApprovalIsTenantSpecific',true,
      'licenceCannotBeShared',true,
      'nannyServiceRequiresSeparateLegalModel',true,
      'operationalSource','kindelo-uk'
    ),
    updated_at=now()
WHERE product_key='kindelo';

INSERT INTO public.service_catalogue
(service_key,name,description,family,owner_product_key,billable,provisioning_mode,status,metadata)
VALUES
('kindelo.software','Kindelo Software Core','Childcare records, identity-scoped portal workflows and reporting.','childcare','kindelo',true,'external','beta','{"requiresVerifiedWorkspace":true}'),
('kindelo.parent-portal','Kindelo Parent Portal','Parent registration, enquiries and child-specific portal functions.','childcare','kindelo',true,'external','beta','{"requiresVerifiedWorkspace":true}'),
('kindelo.prospects','Kindelo Applicant Journey','Prospective childminder onboarding and document capture.','childcare','kindelo',true,'external','beta','{"agencyApprovalRequiredToRegisterProviders":true}'),
('kindelo.training','Kindelo Training Integration','SkillFinch course assignments, CPD and verified certificate evidence.','education','kindelo',true,'external','beta','{"skillfinchIntegration":"not-live"}'),
('kindelo.qa','Kindelo Quality Assurance','Professional visits, annual unannounced QA, safeguarding escalation and evidence.','compliance','kindelo',true,'external','beta','{"humanSignoffRequired":true}'),
('kindelo.white-label','Kindelo White Label','Tenant-owned domains, branded portals, entitlements and isolated records.','childcare','kindelo',true,'external','beta','{"requiresTenantIsolation":true,"status":"not-provisionable"}'),
('kindelo.nanny','Kindelo At Home','Nanny and home childcarer booking under separately approved legal arrangements.','childcare','kindelo',true,'external','beta','{"notChildminderAgencyRegistration":true}')
ON CONFLICT(service_key) DO UPDATE SET
 name=EXCLUDED.name,
 description=EXCLUDED.description,
 family=EXCLUDED.family,
 owner_product_key=EXCLUDED.owner_product_key,
 billable=EXCLUDED.billable,
 provisioning_mode=EXCLUDED.provisioning_mode,
 status=EXCLUDED.status,
 metadata=EXCLUDED.metadata,
 updated_at=now();

INSERT INTO public.service_dependencies(service_key,depends_on_service_key,required)
VALUES
 ('kindelo.parent-portal','kindelo.software',true),
 ('kindelo.prospects','kindelo.software',true),
 ('kindelo.training','kindelo.software',true),
 ('kindelo.qa','kindelo.software',true),
 ('kindelo.white-label','kindelo.software',true),
 ('kindelo.nanny','kindelo.software',true)
ON CONFLICT(service_key,depends_on_service_key) DO UPDATE SET required=EXCLUDED.required;

INSERT INTO public.product_services(product_key,service_key,default_enabled,required,metadata)
VALUES
('kindelo','kindelo.software',false,false,'{"requiresConfirmedBackend":true}'),
('kindelo','kindelo.parent-portal',false,false,'{"requiresConfirmedBackend":true}'),
('kindelo','kindelo.prospects',false,false,'{"requiresConfirmedBackend":true}'),
('kindelo','kindelo.training',false,false,'{"requiresConfirmedBackend":true}'),
('kindelo','kindelo.qa',false,false,'{"requiresConfirmedBackend":true}'),
('kindelo','kindelo.white-label',false,false,'{"requiresConfirmedBackend":true}'),
('kindelo','kindelo.nanny',false,false,'{"requiresConfirmedBackend":true}')
ON CONFLICT(product_key,service_key) DO UPDATE SET
 default_enabled=false,
 required=false,
 metadata=EXCLUDED.metadata;

-- Optional white-label blueprint remains draft. Existing UK operator and Germany
-- blueprints remain untouched; this cannot create a registered childcare agency.
INSERT INTO public.tenant_blueprints
(blueprint_key,name,description,country_code,category,status,metadata)
VALUES
('kindelo-white-label-gb','Kindelo White Label · England',
 'Optional isolated software tenant for a childcare organisation. Statutory CMA registration is tenant-specific and never inherited from Kindelo.',
 'GB','childcare','draft','{"countryScope":"England","regulatoryStatus":"unverified","activation":"manual-after-evidence"}')
ON CONFLICT(blueprint_key) DO UPDATE SET
 name=EXCLUDED.name,
 description=EXCLUDED.description,
 country_code=EXCLUDED.country_code,
 category=EXCLUDED.category,
 status='draft',
 metadata=EXCLUDED.metadata;

INSERT INTO public.blueprint_products(blueprint_key,product_key,required,config)
VALUES('kindelo-white-label-gb','kindelo',true,'{"provisioning":"blocked-pending-verification"}')
ON CONFLICT(blueprint_key,product_key) DO UPDATE SET required=EXCLUDED.required,config=EXCLUDED.config;

INSERT INTO public.blueprint_services(blueprint_key,service_key,required,config)
VALUES
('kindelo-white-label-gb','kindelo.software',true,'{"pending":true}'),
('kindelo-white-label-gb','kindelo.parent-portal',false,'{"pending":true}'),
('kindelo-white-label-gb','kindelo.prospects',false,'{"pending":true}'),
('kindelo-white-label-gb','kindelo.training',false,'{"pending":true}'),
('kindelo-white-label-gb','kindelo.qa',false,'{"pending":true}'),
('kindelo-white-label-gb','kindelo.white-label',false,'{"pending":true}')
ON CONFLICT(blueprint_key,service_key) DO UPDATE SET
 required=EXCLUDED.required,config=EXCLUDED.config;

-- Scope tenant types within Kindelo; this does not create or activate tenants.
INSERT INTO public.product_workspace_types
(product_key,workspace_type,name,description,system_workspace,allow_multiple,default_services,metadata)
VALUES
('kindelo','landlord','Kindelo Landlord','Product policy, catalogue, commercial governance and provisioning oversight.',true,false,ARRAY[]::text[],'{"notOperatingAgency":true}'),
('kindelo','operator','Kindelo UK Operator','Kindelo-owned childcare operation; requires its own valid Ofsted registration.',false,true,ARRAY['kindelo.software'],'{"regulatoryApproval":"required-for-agency-functions"}'),
('kindelo','agency_tenant','Independent Childminder Agency','Separately registered agency operating a white-label Kindelo workspace.',false,true,ARRAY['kindelo.software'],'{"regulatoryApproval":"separate-ofsted-cma"}'),
('kindelo','software_tenant','Childcare Software Customer','Childcare organisation using software without Kindelo CMA registration.',false,true,ARRAY['kindelo.software'],'{"cannotClaimAgencyRegistration":true}'),
('kindelo','nanny_tenant','Nanny Agency / At Home','Separate parent-home childcare business with its own employment and suitability arrangements.',false,true,ARRAY['kindelo.software'],'{"notRegisteredAsCMA":true}')
ON CONFLICT(product_key,workspace_type) DO UPDATE SET
 name=EXCLUDED.name,
 description=EXCLUDED.description,
 system_workspace=EXCLUDED.system_workspace,
 allow_multiple=EXCLUDED.allow_multiple,
 default_services=EXCLUDED.default_services,
 metadata=EXCLUDED.metadata,
 updated_at=now();
