WITH required(name) AS (VALUES ('delivery_provider_accounts'),('delivery_routing_policies'),('delivery_quote_requests'),('delivery_quotes'),('delivery_broker_jobs'),('delivery_broker_events')),
checks AS (
 SELECT CASE WHEN c.oid IS NULL THEN 'missing'
 WHEN c.relkind='r' AND c.relrowsecurity AND NOT has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 AND NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 AND has_table_privilege('service_role',c.oid,'SELECT') THEN 'restricted' ELSE 'inspect' END AS result
 FROM required LEFT JOIN pg_class c ON c.oid=to_regclass('public.'||name)
 UNION ALL
 SELECT CASE WHEN to_regprocedure(signature) IS NULL THEN 'missing'
 WHEN NOT has_function_privilege('authenticated',to_regprocedure(signature),'EXECUTE')
 AND NOT has_function_privilege('anon',to_regprocedure(signature),'EXECUTE')
 AND has_function_privilege('service_role',to_regprocedure(signature),'EXECUTE') THEN 'server' ELSE 'inspect' END
 FROM (VALUES ('public.delivery_create_quote_request(uuid,text,uuid,text,jsonb,jsonb,timestamptz,bigint,text,jsonb)'),
('public.server_record_delivery_quote(uuid,uuid,text,text,bigint,integer,integer,timestamptz,boolean,jsonb)'),
('public.delivery_select_best_quote(uuid)'),
('public.server_book_own_fleet(uuid,text,uuid,uuid)'),
('public.server_upsert_delivery_broker_job(uuid,uuid,uuid,text,text,uuid,text,bigint,text,text,jsonb,jsonb)'),
('public.server_claim_delivery_quote(uuid,uuid,uuid,text)'),
('public.server_start_delivery_quotes(uuid,text,uuid)')) x(signature)
) SELECT '0042' AS stage,result,count(*) AS objects FROM checks GROUP BY result;
