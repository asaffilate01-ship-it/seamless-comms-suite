-- Central Lovable database only. Compatible with either the eight-space
-- baseline or migration 003. No provisioning, role changes or content release.
begin;
set local lock_timeout = '3s';
alter table course_studio.spaces
  drop constraint spaces_institution_check,
  add constraint spaces_institution_check check (institution in
    ('unipathway','skillfinch','aldermere','traindirekt','quantminster',
     'stemcoach','aviation','dispatchdeck','lessonahead','ilmvero'));
commit;
