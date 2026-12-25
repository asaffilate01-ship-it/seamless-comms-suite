-- Scoped rollback for tracked entry 0033 (access-findings). Written before it was
-- applied, from the hosted state read at 21:46 UTC on 25 December 2026:
--   tenants: policy "tenants insert by authed" FOR INSERT TO authenticated
--            WITH CHECK (auth.uid() IS NOT NULL); visitors held INSERT on the table,
--            signed-in users did not; no column-level rights.
--   practice_fee_items: "practice fee approval control update" RESTRICTIVE FOR UPDATE
--            TO authenticated USING (true), WITH CHECK unchanged by 0033.
-- Definitions only; no rows are touched. Run inside one transaction. It does not
-- touch the ledger: record it as a new forward entry if it is ever needed.
-- Running it re-opens both findings.
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename='tenants' AND cmd IN ('INSERT','ALL'))
     OR NOT EXISTS(SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename='practice_fee_items'
        AND policyname='practice fee approval control update' AND permissive='RESTRICTIVE' AND cmd='UPDATE' AND qual<>'true') THEN
    RAISE EXCEPTION 'Access findings are not in the applied state; rollback refused';
  END IF;
END $$;
CREATE POLICY "tenants insert by authed" ON public.tenants FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
GRANT INSERT ON public.tenants TO anon;
ALTER POLICY "practice fee approval control update" ON public.practice_fee_items USING (true);
