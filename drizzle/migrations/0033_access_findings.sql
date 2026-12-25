-- Forward-only candidate for a tracked migration. Rehearse first; apply once.
-- Closes two database findings without changing who may legitimately act:
--  1. Workspaces are created only through the guarded create_my_tenant function,
--     so the direct-insert policy on tenants and the direct INSERT right are removed.
--  2. The restrictive fee approval rule for updates no longer says USING (true);
--     it now requires the same access as the permissive write rule. Its WITH CHECK,
--     restrictive kind and approval conditions are kept.
-- Shared catalogue and starter-pack reads for signed-in users are left as they are.
DO $findings$
DECLARE v_fn_before text; v_check_before text; v_write record; v_new record;
BEGIN
  IF (SELECT count(*) FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename='tenants' AND cmd='INSERT')<>1
     OR NOT EXISTS(SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename='tenants'
        AND policyname='tenants insert by authed' AND cmd='INSERT' AND permissive='PERMISSIVE' AND roles='{authenticated}') THEN
    RAISE EXCEPTION 'Check tenant insert policy hosted baseline. Stop and inspect.';
  END IF;
  SELECT md5(p.prosrc) INTO v_fn_before FROM pg_catalog.pg_proc p
   WHERE p.oid='public.create_my_tenant(text,text)'::regprocedure AND p.prosecdef;
  IF v_fn_before IS NULL OR NOT has_function_privilege('authenticated','public.create_my_tenant(text,text)','EXECUTE')
     OR has_function_privilege('anon','public.create_my_tenant(text,text)','EXECUTE') THEN
    RAISE EXCEPTION 'Check guarded workspace creation hosted baseline. Stop and inspect.';
  END IF;
  SELECT with_check INTO v_check_before FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename='practice_fee_items'
    AND policyname='practice fee approval control update' AND cmd='UPDATE' AND permissive='RESTRICTIVE'
    AND roles='{authenticated}' AND qual='true' AND with_check IS NOT NULL;
  IF v_check_before IS NULL THEN RAISE EXCEPTION 'Check fee approval update policy hosted baseline. Stop and inspect.'; END IF;
  SELECT qual,with_check INTO v_write FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename='practice_fee_items'
    AND policyname='practice delivery tenant write practice_fee_items' AND cmd='ALL' AND permissive='PERMISSIVE' AND roles='{authenticated}';
  IF v_write.qual IS NULL OR v_write.qual !~ 'is_platform_admin\(auth\.uid\(\)\) OR (public\.)?can_write\(tenant_id, auth\.uid\(\)\)' THEN
    RAISE EXCEPTION 'Check fee write policy hosted baseline. Stop and inspect.';
  END IF;

  DROP POLICY "tenants insert by authed" ON public.tenants;
  REVOKE INSERT ON public.tenants FROM PUBLIC, anon, authenticated;
  ALTER POLICY "practice fee approval control update" ON public.practice_fee_items
    USING (public.is_platform_admin(auth.uid()) OR public.can_write(tenant_id, auth.uid()));

  IF EXISTS(SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename='tenants' AND cmd IN ('INSERT','ALL'))
     OR has_table_privilege('anon','public.tenants','INSERT') OR has_table_privilege('authenticated','public.tenants','INSERT')
     OR has_any_column_privilege('anon','public.tenants','INSERT') OR has_any_column_privilege('authenticated','public.tenants','INSERT') THEN
    RAISE EXCEPTION 'Direct workspace insert is still reachable';
  END IF;
  IF (SELECT md5(p.prosrc) FROM pg_catalog.pg_proc p WHERE p.oid='public.create_my_tenant(text,text)'::regprocedure AND p.prosecdef) IS DISTINCT FROM v_fn_before
     OR NOT has_function_privilege('authenticated','public.create_my_tenant(text,text)','EXECUTE') THEN
    RAISE EXCEPTION 'Guarded workspace creation changed';
  END IF;
  SELECT qual,with_check,permissive,cmd,roles INTO v_new FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename='practice_fee_items'
    AND policyname='practice fee approval control update';
  IF v_new.qual IS DISTINCT FROM v_write.qual OR v_new.with_check IS DISTINCT FROM v_check_before
     OR v_new.permissive<>'RESTRICTIVE' OR v_new.cmd<>'UPDATE' OR v_new.roles<>'{authenticated}' THEN
    RAISE EXCEPTION 'Fee approval update policy does not match the write policy';
  END IF;
END $findings$;
