-- Read-only verification of the new desk contract, independent of the older provider preflight.
-- Run in the correct database before and after the managed deployment.
WITH required(name,stage) AS (
 VALUES
 ('marketplace_vendors','0040'),('marketplace_listings','0040'),('marketplace_orders','0040'),
 ('marketplace_order_items','0040'),('marketplace_vendor_settlements','0040'),('marketplace_order_events','0040'),
 ('inventory_items','0040'),('inventory_stock_locations','0040'),('inventory_stock_balances','0040'),
 ('inventory_stock_movements','0040'),('inventory_stock_reservations','0040'),('loyalty_programmes','0040'),
 ('dispatch_jobs','0031'),('dispatch_agents','0031'),('dispatch_vehicles','0031'),
 ('dispatch_job_stops','0041'),('dispatch_position_latest','0041'),('dispatch_field_events','0041'),
 ('dispatch_attestations','0041')
),checks AS (
 SELECT stage,name,CASE WHEN c.oid IS NULL THEN 'missing'
 WHEN c.relkind<>'r' OR NOT c.relrowsecurity THEN 'inspect RLS'
 WHEN has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 OR has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 THEN 'inspect grants' ELSE 'restricted' END AS result
 FROM required LEFT JOIN pg_class c ON c.oid=to_regclass('public.'||name)
 UNION ALL
 SELECT stage,signature,CASE WHEN to_regprocedure(signature) IS NULL THEN 'missing'
 WHEN NOT has_function_privilege('authenticated', to_regprocedure(signature),'EXECUTE')
 OR has_function_privilege('anon', to_regprocedure(signature),'EXECUTE') THEN 'inspect grants'
 ELSE 'authenticated only among client roles' END
 FROM (VALUES ('0040','public.marketplace_desk(uuid,text,text,jsonb)'),('0041','public.field_desk(uuid,text,jsonb)')) x(stage,signature)
)
SELECT stage,result,count(*) AS objects FROM checks GROUP BY stage,result ORDER BY stage,result;
