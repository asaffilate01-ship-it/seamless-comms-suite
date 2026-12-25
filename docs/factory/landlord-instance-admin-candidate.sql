-- Forward-only candidate for a tracked migration. Rehearse first; apply once.
-- Owner decision of 25 December 2026. Entry 0022 let either a platform
-- administrator or an owner/administrator of the landlord organisation create a
-- landlord instance. From here the caller must be a platform administrator with
-- a verified second factor, and the organisation check still applies as well:
-- the same caller must be an owner or administrator of that organisation.
-- Everything after the two checks is the text applied in entry 0022. Who may
-- execute the function is unchanged. It stops unless the function still holds
-- exactly the body entry 0022 installed.
DO $$
BEGIN
  IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.platform_create_landlord_instance(text,text,uuid,text,text,jsonb,jsonb)'))
     IS DISTINCT FROM '03ab7b2dca0b7a535768db039bb8faf7' THEN
    RAISE EXCEPTION 'Check landlord instance hosted baseline';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.platform_create_landlord_instance(
  _instance_key text,_product text,_organisation uuid,_name text,_region text,
  _branding jsonb DEFAULT '{}'::jsonb,_policy jsonb DEFAULT '{}'::jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result uuid;
BEGIN
  IF NOT public.is_platform_admin(auth.uid()) THEN RAISE EXCEPTION 'Platform administrator required'; END IF;
  IF NOT EXISTS(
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
