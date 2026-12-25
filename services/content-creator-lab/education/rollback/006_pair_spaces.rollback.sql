-- Scoped rollback for the LessonAhead and Ilmvero studio space provisioning.
-- Removes only the two spaces, their single connector member and delivery binding.
-- Fails closed: refuses if either space holds any content, release or receipt,
-- any member other than exactly one connector, or a binding not tied to that connector.
-- Run manually inside one transaction. Does not touch the migration ledger,
-- the other eight spaces, the tenant or any function. Holds no credential.
do $rollback$
declare
  target uuid[];
begin
  select array_agg(s.id) into target
    from course_studio.spaces s join public.tenants t on t.id=s.tenant_id
    where t.slug='itech-education' and s.institution in ('lessonahead','ilmvero');
  if target is null then raise exception 'Nothing to roll back.'; end if;
  if exists(select 1 from course_studio.revisions where space=any(target))
     or exists(select 1 from course_studio.releases where space=any(target))
     or exists(select 1 from course_studio.receipts r join course_studio.releases e using(event_id) where e.space=any(target))
  then raise exception 'Space holds content or releases. Stop and inspect.'; end if;
  if exists(select 1 from course_studio.members where space=any(target) and permission<>'connector')
     or exists(select 1 from unnest(target) x(id) where
        (select count(*) from course_studio.members m where m.space=x.id)<>1)
  then raise exception 'Space has members other than its single connector. Stop and inspect.'; end if;
  if exists(select 1 from unnest(target) x(id) where
        (select count(*) from course_studio.delivery d join course_studio.members m using(space,subject)
          where d.space=x.id and m.permission='connector')<>1)
  then raise exception 'Delivery binding is not connector-only. Stop and inspect.'; end if;
  delete from course_studio.delivery where space=any(target);
  delete from course_studio.members where space=any(target);
  delete from course_studio.spaces where id=any(target);
end $rollback$;
