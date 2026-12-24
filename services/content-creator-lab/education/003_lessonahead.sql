-- Central database only. No staff grants, tenants, targets, credentials or releases.
begin;
alter table course_studio.spaces drop constraint spaces_institution_check,
 add constraint spaces_institution_check check (institution in
 ('unipathway','skillfinch','aldermere','traindirekt','quantminster','stemcoach','aviation','dispatchdeck','lessonahead'));
commit;
