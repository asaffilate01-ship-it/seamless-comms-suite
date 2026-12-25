-- Scoped rollback for tracked entry 0020 (docs/factory/portfolio-privileges-candidate.sql).
-- Written before it was applied, from the hosted state read at 20:20 UTC on
-- 25 December 2026. Both inventory tables then carried this access list:
--   {postgres=arwdDxtm/postgres,anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,
--    service_role=arwdDxtm/postgres,sandbox_exec=ar/postgres}
-- Entry 0020 only changes what visitors and signed-in users hold, so this restores
-- exactly that. It changes no row, policy or other table and does not touch the
-- ledger: record it as a new forward entry if it is ever needed. Row-level security
-- stays on either way; running this hands visitors the hosted default privileges back.
GRANT ALL ON public.portfolio_assets, public.portfolio_migration_events TO anon, authenticated;
