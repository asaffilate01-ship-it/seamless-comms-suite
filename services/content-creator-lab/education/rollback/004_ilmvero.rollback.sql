-- Rollback for 004_ilmvero.sql (tracked as drizzle migration 0014).
-- Restores the exact definition of course_studio.spaces.spaces_institution_check
-- as read from the live central database on 2026-12-25 before the change:
--   CHECK ((institution = ANY (ARRAY['unipathway'::text, 'skillfinch'::text,
--     'aldermere'::text, 'traindirekt'::text, 'quantminster'::text,
--     'stemcoach'::text, 'aviation'::text, 'dispatchdeck'::text])))
-- DDL only: no rows, grants, policies, functions or triggers are touched.
-- Fails closed (and changes nothing) if a lessonahead or ilmvero space exists.
-- Not a journal entry: apply only through the managed migration workflow.
set local lock_timeout = '3s';
alter table course_studio.spaces
  drop constraint spaces_institution_check,
  add constraint spaces_institution_check check (institution in
    ('unipathway','skillfinch','aldermere','traindirekt','quantminster',
     'stemcoach','aviation','dispatchdeck'));
