-- Forward-only candidate for a tracked migration. Rehearse first; apply once.
-- The hosted database grants every privilege on a new public table to visitors
-- and signed-in users by default. portfolio-inventory-candidate.sql only added
-- grants, so both inventory tables kept those defaults. This narrows them to
-- the grants that file names. Policies, rows and every other table are untouched.
REVOKE ALL ON public.portfolio_assets, public.portfolio_migration_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.portfolio_assets TO authenticated;
GRANT SELECT, INSERT ON public.portfolio_migration_events TO authenticated;
