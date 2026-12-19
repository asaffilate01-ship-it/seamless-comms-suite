-- Forward-only candidate for the next tracked migration. Isolated rehearsal only.
-- Fail on a pre-existing identity instead of claiming a pre-existing connection.
insert into public.product_catalogue(product_key,name,status,deployment_mode,metadata)
values ('quantminster','Quantminster Academy','internal','external','{"connect_candidate":true,"receipt_only":true}'::jsonb);
insert into public.product_services(product_key,service_key,default_enabled,required)
values ('quantminster','omniqora.connect',false,false);
