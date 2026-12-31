-- Private proposed follow-on to 008. No grants or historical writes.
begin;
set local lock_timeout='3s';
create function course_studio.guard_ms_edition() returns trigger
language plpgsql set search_path='' as $$
declare
  v text := new.staff #>> '{draft,version}';
  prior text;
  org text;
begin
  -- The existing save RPC holds this same per-space and course advisory lock.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.space::text||new.course::text,0));
  select staff #>> '{draft,version}' into prior from course_studio.revisions
    where space=new.space and course=new.course order by revision desc limit 1;
  if coalesce(prior,'') !~ '^MS[0-9]+-' and coalesce(v,'') !~ '^MS[0-9]+-' then
    return new;
  end if;
  select institution into strict org from course_studio.spaces where id=new.space;
  if org not in ('skillfinch','unipathway','traindirekt') or v is null
     or v !~ ('^MS[34]-([A-Z]{2}|62)-[0-9]{3}-'||org||'$')
     or new.staff #>> '{learner,version}' is distinct from v
     or (new.revision>1 and (prior is null or substring(prior from 4)<>substring(v from 4)
         or prior !~ '^MS[34]-' or substring(prior from 3 for 1)>substring(v from 3 for 1)))
     or (v like 'MS3-%' and exists(select 1 from course_studio.revisions
       where space=new.space and course=new.course and staff #>> '{draft,version}' like 'MS4-%'))
  then raise exception 'Microsoft edition mismatch or regression' using errcode='23514';
  end if;
  return new;
end $$;
revoke all on function course_studio.guard_ms_edition() from public,anon,authenticated,service_role;
create trigger guard_ms_edition before insert on course_studio.revisions
for each row execute function course_studio.guard_ms_edition();
commit;
