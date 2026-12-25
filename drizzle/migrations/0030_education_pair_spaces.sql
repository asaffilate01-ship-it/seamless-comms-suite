do $pair$
declare
  education_id uuid;
  destination text;
  sid uuid;
  connector_id uuid;
begin
  select t.id into strict education_id
    from public.tenants t join public.tenant_products p on p.tenant_id=t.id
    where t.slug='itech-education' and t.status='active'
      and p.product_key='omniqora' and p.status='active';
  if exists(select 1 from course_studio.spaces where institution in ('lessonahead','ilmvero'))
  then raise exception 'Destination already exists. Stop and inspect.'; end if;
  foreach destination in array array['lessonahead','ilmvero'] loop
    connector_id:=gen_random_uuid();
    insert into course_studio.spaces(tenant_id,institution,product_key,enabled)
      values(education_id,destination,'omniqora',true) returning id into sid;
    insert into course_studio.members(space,subject,permission)
      values(sid,connector_id,'connector');
    insert into course_studio.delivery(space,subject,token,enabled)
      values(sid,connector_id,encode(sha256(uuid_send(gen_random_uuid())||uuid_send(gen_random_uuid())||uuid_send(gen_random_uuid())),'hex'),true);
    if public.omni_course_space_v1(destination) is distinct from sid then
      raise exception 'Unresolved institution';
    end if;
  end loop;
end $pair$;