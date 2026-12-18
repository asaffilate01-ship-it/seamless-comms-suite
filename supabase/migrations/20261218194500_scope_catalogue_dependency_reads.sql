-- Scope two catalogue reference tables that previously let every signed-in
-- user read all rows. Readers are now platform admins, or members of a tenant
-- that holds the related service/product. Definer functions are unaffected.

DROP POLICY IF EXISTS "catalogue dependencies read" ON public.service_dependencies;
CREATE POLICY "catalogue dependencies read" ON public.service_dependencies
FOR SELECT TO authenticated USING (
  (SELECT public.is_platform_admin((SELECT auth.uid())))
  OR service_key IN (
    SELECT ts.service_key FROM public.tenant_services ts
    WHERE ts.tenant_id IN (
      SELECT tm.tenant_id FROM public.tenant_members tm
      WHERE tm.user_id = (SELECT auth.uid())
    )
  )
);

DROP POLICY IF EXISTS "provider requirements read" ON public.product_provider_requirements;
CREATE POLICY "provider requirements read" ON public.product_provider_requirements
FOR SELECT TO authenticated USING (
  (SELECT public.is_platform_admin((SELECT auth.uid())))
  OR product_key IN (
    SELECT tp.product_key FROM public.tenant_products tp
    WHERE tp.tenant_id IN (
      SELECT tm.tenant_id FROM public.tenant_members tm
      WHERE tm.user_id = (SELECT auth.uid())
    )
  )
);
