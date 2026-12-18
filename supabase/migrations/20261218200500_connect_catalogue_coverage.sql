-- Register missing Connect identities without provisioning or changing existing plans.
begin;
insert into public.product_catalogue(product_key,name,status,deployment_mode,metadata)
select key, label, 'internal','external','{"connect_candidate":true}'::jsonb
from (values
 ('dulcis','Dulcis'), ('kindelo','Kindelo'), ('eventplanr','EventPlanr'),
 ('unipathway','UniPathway'), ('skillfinch','SkillFinch'), ('all-road-aid','MotoResQ'),
 ('xpertjobs','XpertJobs'), ('dishbee','Dishbee'), ('lessonahead','LessonAhead'),
 ('courier-broker','Courier Broker OS'), ('sparesgrid','SparesGrid'),
 ('autohashi','AutoHashi'), ('zivvo','Zivvo'), ('dishbee-plus','Dishbee Plus'),
 ('haccora','Haccora'), ('fleetora','Fleetora'), ('fleetpulse-uae','FleetPulse UAE'),
 ('nafsi','Nafsi')
) as manifest(key,label)
on conflict (product_key) do nothing;

-- The alias EPOS uses Dishbee. Aliases also require explicit connection metadata.
insert into public.product_services(product_key,service_key,default_enabled,required)
select product_key,'omniqora.connect',false,false from public.product_catalogue
where product_key in ('dulcis','kindelo','eventplanr','unipathway','skillfinch',
 'all-road-aid','xpertjobs','dishbee','lessonahead','courier-broker','sparesgrid',
 'autohashi','zivvo','dishbee-plus','haccora','fleetora','fleetpulse-uae','nafsi')
on conflict (product_key,service_key) do nothing;
commit;
