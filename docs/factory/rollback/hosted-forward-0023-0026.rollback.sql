-- Scoped rollback for tracked entries 0023 (dishbee-plus-alignment), 0024
-- (whatsapp-channel-privileges), 0025 (landlord-instance-admin) and 0026
-- (haccora-service-catalogue). Written before they were applied, from the hosted
-- state read at 20:32 UTC on 25 December 2026. Run inside one transaction. It puts
-- back only what those four entries change, refuses once any of it is in use, and
-- does not touch the ledger: record it as a new forward entry if it is ever needed.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.tenant_services WHERE service_key LIKE 'haccora.%')
     OR EXISTS (SELECT 1 FROM public.provisioning_jobs WHERE target_kind='service' AND target_key LIKE 'haccora.%')
     OR EXISTS (SELECT 1 FROM public.tenant_products WHERE product_key='dishbee-plus')
     OR EXISTS (SELECT 1 FROM public.product_connections WHERE product_key='dishbee-plus')
     OR EXISTS (SELECT 1 FROM public.product_catalogue WHERE parent_product_key='dishbee-plus') THEN
    RAISE EXCEPTION 'Forward objects are in use; rollback refused';
  END IF;
END $$;

-- 0026. Only the rows that entry inserted.
DELETE FROM public.product_services WHERE service_key LIKE 'haccora.%';
DELETE FROM public.service_dependencies WHERE service_key LIKE 'haccora.%';
DELETE FROM public.service_catalogue WHERE service_key LIKE 'haccora.%';

-- 0025. The body entry 0022 installed (md5 03ab7b2dca0b7a535768db039bb8faf7).
CREATE OR REPLACE FUNCTION public.platform_create_landlord_instance(
  _instance_key text,_product text,_organisation uuid,_name text,_region text,
  _branding jsonb DEFAULT '{}'::jsonb,_policy jsonb DEFAULT '{}'::jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result uuid;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) AND NOT EXISTS(
    SELECT 1 FROM public.organisation_members
    WHERE organisation_id=_organisation AND user_id=auth.uid() AND role IN ('owner','admin')
  ) THEN RAISE EXCEPTION 'Landlord instance access denied'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.product_catalogue WHERE product_key=_product AND product_role='landlord') THEN
    RAISE EXCEPTION 'Landlord product required';
  END IF;
  INSERT INTO public.landlord_instances(instance_key,product_key,owner_organisation_id,name,region_key,status,branding,policy)
  VALUES(_instance_key,_product,_organisation,_name,_region,'draft',COALESCE(_branding,'{}'),COALESCE(_policy,'{}'))
  ON CONFLICT(instance_key) DO UPDATE SET
    name=EXCLUDED.name,branding=EXCLUDED.branding,policy=EXCLUDED.policy,updated_at=now()
  WHERE public.landlord_instances.product_key=EXCLUDED.product_key
    AND public.landlord_instances.owner_organisation_id=EXCLUDED.owner_organisation_id
  RETURNING id INTO result;
  IF result IS NULL THEN RAISE EXCEPTION 'Landlord instance key belongs to another owner or product'; END IF;
  RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.platform_create_landlord_instance(text,text,uuid,text,text,jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.platform_create_landlord_instance(text,text,uuid,text,text,jsonb,jsonb) TO authenticated,service_role;

-- 0024. Before it, the channel table carried
--   {postgres=arwdDxtm/postgres,anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,
--    service_role=arwdDxtm/postgres,sandbox_exec=ar/postgres}
-- and the status view
--   {postgres=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,service_role=arwdDxtm/postgres,sandbox_exec=ar/postgres}
-- with no column-level grants. Running this hands the browser its earlier rights
-- back, including the credential columns; row-level security stays on either way.
REVOKE ALL ON public.whatsapp_channels, public.whatsapp_channel_status FROM authenticated;
GRANT ALL ON public.whatsapp_channels TO anon, authenticated;
GRANT ALL ON public.whatsapp_channel_status TO authenticated;

-- 0023. The three fields as they were; nothing else on the row was changed.
UPDATE public.product_catalogue
SET status='internal', product_role='product', parent_product_key=NULL
WHERE product_key='dishbee-plus' AND status='active' AND product_role='experience' AND parent_product_key='dishbee';
