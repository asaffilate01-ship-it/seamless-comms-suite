-- Derived from the October commerce model. Transaction supplied by Drizzle.
-- No seeds, product activation, payment initiation, or legacy table grants.
SET LOCAL lock_timeout='3s';
CREATE TABLE public.marketplace_vendors(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 brand_id uuid REFERENCES public.tenant_brands(id) ON DELETE SET NULL,
 name text NOT NULL,
 vendor_key text NOT NULL,
 status text NOT NULL DEFAULT 'active' CHECK(status IN('active','paused','suspended','closed')),
 commission_bps integer NOT NULL DEFAULT 0 CHECK(commission_bps BETWEEN 0 AND 10000),
 payout_account_ref text,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,product_key,vendor_key)
);

CREATE TABLE public.inventory_items(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 external_ref text NOT NULL,
 sku text,
 name text NOT NULL,
 unit text NOT NULL DEFAULT 'each',
 track_stock boolean NOT NULL DEFAULT true,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,product_key,external_ref)
);
CREATE TABLE public.inventory_stock_locations(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 location_id uuid REFERENCES public.tenant_locations(id) ON DELETE SET NULL,
 external_ref text,
 name text NOT NULL,
 location_kind text NOT NULL CHECK(location_kind IN('store','warehouse','kitchen','vehicle','virtual','supplier')),
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.inventory_stock_balances(
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 item_id uuid NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
 stock_location_id uuid NOT NULL REFERENCES public.inventory_stock_locations(id) ON DELETE CASCADE,
 on_hand numeric NOT NULL DEFAULT 0,
 reserved numeric NOT NULL DEFAULT 0 CHECK(reserved>=0),
 reorder_point numeric,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(item_id,stock_location_id),
 CHECK(reserved<=GREATEST(on_hand,0))
);
CREATE TABLE public.inventory_stock_movements(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 item_id uuid NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
 stock_location_id uuid NOT NULL REFERENCES public.inventory_stock_locations(id) ON DELETE CASCADE,
 movement_type text NOT NULL CHECK(movement_type IN('receipt','sale','usage','waste','adjustment','transfer_in','transfer_out','return','reservation','release')),
 quantity numeric NOT NULL,
 source_ref text NOT NULL,
 unit_cost_minor bigint,
 currency text CHECK(currency IS NULL OR currency ~ '^[A-Z]{3}$'),
 occurred_at timestamptz NOT NULL DEFAULT now(),
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,source_ref)
);
CREATE TABLE public.inventory_stock_reservations(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 item_id uuid NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
 stock_location_id uuid NOT NULL REFERENCES public.inventory_stock_locations(id) ON DELETE CASCADE,
 quantity numeric NOT NULL CHECK(quantity>0),
 context_type text NOT NULL,
 context_id text NOT NULL,
 status text NOT NULL DEFAULT 'active' CHECK(status IN('active','consumed','released','expired')),
 expires_at timestamptz,
 idempotency_key text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,idempotency_key)
);

CREATE TABLE public.marketplace_listings(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 vendor_id uuid NOT NULL REFERENCES public.marketplace_vendors(id) ON DELETE CASCADE,
 inventory_item_id uuid REFERENCES public.inventory_items(id) ON DELETE SET NULL,
 stock_location_id uuid REFERENCES public.inventory_stock_locations(id) ON DELETE SET NULL,
 listing_type text NOT NULL DEFAULT 'item' CHECK(listing_type IN('item','service','booking','subscription')),
 external_ref text,
 sku text,
 title text NOT NULL,
 description text,
 price_minor bigint CHECK(price_minor IS NULL OR price_minor>=0),
 currency text NOT NULL DEFAULT 'GBP' CHECK(currency ~ '^[A-Z]{3}$'),
 inventory_tracked boolean NOT NULL DEFAULT false,
 status text NOT NULL DEFAULT 'active' CHECK(status IN('draft','active','paused','sold_out','retired')),
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX marketplace_listing_external_uq ON public.marketplace_listings(tenant_id,product_key,external_ref) WHERE external_ref IS NOT NULL;

CREATE TABLE public.marketplace_orders(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 buyer_ref text NOT NULL,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','pending_payment','paid','accepted','fulfilling','completed','cancelled','refunded')),
 currency text NOT NULL DEFAULT 'GBP' CHECK(currency ~ '^[A-Z]{3}$'),
 subtotal_minor bigint NOT NULL DEFAULT 0 CHECK(subtotal_minor>=0),
 discount_minor bigint NOT NULL DEFAULT 0 CHECK(discount_minor>=0),
 tax_minor bigint NOT NULL DEFAULT 0 CHECK(tax_minor>=0),
 fees_minor bigint NOT NULL DEFAULT 0 CHECK(fees_minor>=0),
 total_minor bigint NOT NULL DEFAULT 0 CHECK(total_minor>=0),
 payment_intent_id uuid,
 idempotency_key text NOT NULL,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,product_key,idempotency_key)
);
CREATE TABLE public.marketplace_order_items(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 order_id uuid NOT NULL REFERENCES public.marketplace_orders(id) ON DELETE CASCADE,
 vendor_id uuid NOT NULL REFERENCES public.marketplace_vendors(id) ON DELETE RESTRICT,
 listing_id uuid NOT NULL REFERENCES public.marketplace_listings(id) ON DELETE RESTRICT,
 quantity numeric NOT NULL CHECK(quantity>0),
 unit_price_minor bigint NOT NULL CHECK(unit_price_minor>=0),
 total_minor bigint NOT NULL CHECK(total_minor>=0),
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE public.marketplace_vendor_settlements(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 order_id uuid NOT NULL REFERENCES public.marketplace_orders(id) ON DELETE CASCADE,
 vendor_id uuid NOT NULL REFERENCES public.marketplace_vendors(id) ON DELETE RESTRICT,
 gross_minor bigint NOT NULL CHECK(gross_minor>=0),
 commission_minor bigint NOT NULL DEFAULT 0 CHECK(commission_minor>=0),
 net_minor bigint NOT NULL CHECK(net_minor>=0),
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 status text NOT NULL DEFAULT 'calculated' CHECK(status IN('calculated','locked','payable','paid','reversed')),
 payout_ref text,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(order_id,vendor_id)
);

CREATE TABLE public.loyalty_programmes(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 name text NOT NULL,loyalty_currency text NOT NULL CHECK(loyalty_currency IN('points','stamps','credit')),
 earn_rule jsonb NOT NULL DEFAULT '{}'::jsonb,expiry_days integer CHECK(expiry_days IS NULL OR expiry_days>0),
 active boolean NOT NULL DEFAULT true,metadata jsonb NOT NULL DEFAULT '{}'::jsonb,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.inventory_stock_locations ADD UNIQUE(tenant_id,product_key,name);
ALTER TABLE public.loyalty_programmes ADD UNIQUE(tenant_id,product_key,name);
CREATE INDEX marketplace_recent_orders ON public.marketplace_orders(tenant_id,product_key,created_at DESC);
CREATE INDEX marketplace_lines_order ON public.marketplace_order_items(order_id);
CREATE TABLE public.marketplace_order_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key),actor uuid NOT NULL,
 entity_id uuid NOT NULL,action text NOT NULL,recorded_at timestamptz NOT NULL DEFAULT now()
);
DO $guard$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['marketplace_vendors',
 'inventory_items',
 'inventory_stock_locations',
 'inventory_stock_balances',
 'inventory_stock_movements',
 'inventory_stock_reservations',
 'marketplace_listings',
 'marketplace_orders',
 'marketplace_order_items',
 'marketplace_vendor_settlements',
 'loyalty_programmes',
 'marketplace_order_events'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC,anon,authenticated',t);
 END LOOP;
END $guard$;

-- One scoped interface for the desk. No dynamic identifiers, caller-supplied totals or payment status.
CREATE FUNCTION public.marketplace_desk(_tenant uuid,_product text,_action text,_input jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $desk$
DECLARE
 actor_id uuid:=auth.uid(); member_role text; entity uuid; location_id_value uuid;
 row_item jsonb; qty integer; amount bigint; total bigint:=0; unit_currency text;
 line public.marketplace_listings%ROWTYPE; previous public.marketplace_orders%ROWTYPE;
 order_key text; payload jsonb; vendor uuid; item_id_value uuid; tracked boolean;
BEGIN
 SELECT m.role::text INTO member_role FROM public.tenant_members m
 JOIN public.tenant_products p ON p.tenant_id=m.tenant_id
 WHERE m.tenant_id=_tenant AND m.user_id=actor_id AND p.product_key=_product AND p.status='active'
 FOR SHARE OF m,p;
 IF actor_id IS NULL OR member_role IS NULL OR member_role NOT IN ('owner','admin','agent')
    OR public.has_tenant_entitlement(_tenant,'omniqora.marketplace') IS NOT TRUE THEN
   RAISE EXCEPTION 'Marketplace access denied';
 END IF;
 IF _action='read' THEN
   RETURN jsonb_build_object(
    'canManage',member_role IN ('admin','owner'),
    'vendors',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'status',status,'commission_bps',commission_bps) ORDER BY name)
       FROM public.marketplace_vendors WHERE tenant_id=_tenant AND product_key=_product),'[]'),
    'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'external_ref',external_ref) ORDER BY name)
       FROM public.inventory_items WHERE tenant_id=_tenant AND product_key=_product),'[]'),
    'stockLocations',coalesce((SELECT jsonb_agg(jsonb_build_object('id',l.id,'name',l.name,'itemId',b.item_id,'available',b.on_hand-b.reserved) ORDER BY l.name)
       FROM public.inventory_stock_locations l JOIN public.inventory_stock_balances b ON b.stock_location_id=l.id AND b.tenant_id=l.tenant_id
       WHERE l.tenant_id=_tenant AND l.product_key=_product),'[]'),
    'listings',coalesce((SELECT jsonb_agg(jsonb_build_object('id',l.id,'title',l.title,'priceMinor',l.price_minor,'currency',l.currency,'vendor',v.name,
       'available',CASE WHEN l.inventory_tracked THEN coalesce(b.on_hand-b.reserved,0) END) ORDER BY l.title)
       FROM public.marketplace_listings l JOIN public.marketplace_vendors v ON v.id=l.vendor_id AND v.tenant_id=l.tenant_id AND v.product_key=l.product_key
       LEFT JOIN public.inventory_stock_balances b ON b.item_id=l.inventory_item_id AND b.stock_location_id=l.stock_location_id AND b.tenant_id=l.tenant_id
       WHERE l.tenant_id=_tenant AND l.product_key=_product AND l.status='active' AND v.status='active'),'[]'),
    'loyaltyProgrammes',coalesce((SELECT jsonb_agg(name) FROM public.loyalty_programmes WHERE tenant_id=_tenant AND product_key=_product AND active),'[]'),
    'orders',coalesce((SELECT jsonb_agg(jsonb_build_object('id',o.id,'buyer_ref',o.buyer_ref,'reference',o.idempotency_key,'status',o.status,
        'total_minor',o.total_minor,'currency',o.currency,'settlements',(SELECT jsonb_agg(jsonb_build_object('id',s.id,'vendor_id',s.vendor_id,
         'status',s.status,'commission_minor',s.commission_minor,'net_minor',s.net_minor,'currency',s.currency))
         FROM public.marketplace_vendor_settlements s WHERE s.tenant_id=_tenant AND s.order_id=o.id)) ORDER BY o.created_at DESC)
         FROM (SELECT * FROM public.marketplace_orders WHERE tenant_id=_tenant AND product_key=_product ORDER BY created_at DESC LIMIT 100) o),'[]')
   );
 END IF;
 IF _input IS NULL OR jsonb_typeof(_input)<>'object' OR octet_length(_input::text)>65536 THEN RAISE EXCEPTION 'Invalid request'; END IF;
 IF _action<>'order' AND member_role NOT IN ('admin','owner') THEN RAISE EXCEPTION 'Administrator required'; END IF;
 IF _action IN ('vendor','stock','rewards') AND coalesce(length(btrim(_input->>'name')),0) NOT BETWEEN 1 AND 160 THEN RAISE EXCEPTION 'Name required'; END IF;
 CASE _action
 WHEN 'vendor' THEN
   IF coalesce(_input->>'vendorKey','') !~ '^[a-z0-9-]{1,100}$' OR _input->>'brandId' IS NOT NULL THEN RAISE EXCEPTION 'Invalid vendor'; END IF;
   INSERT INTO public.marketplace_vendors(tenant_id,product_key,name,vendor_key,commission_bps)
   VALUES(_tenant,_product,btrim(_input->>'name'),_input->>'vendorKey',(_input->>'commissionBps')::integer) RETURNING id INTO entity;
 WHEN 'stock' THEN
   IF coalesce(length(btrim(_input->>'locationName')),0) NOT BETWEEN 1 AND 160 OR coalesce(length(btrim(_input->>'externalRef')),0) NOT BETWEEN 1 AND 160
    OR coalesce((_input->>'quantity')::numeric,-1) NOT BETWEEN 0 AND 1000000000 THEN RAISE EXCEPTION 'Invalid stock'; END IF;
   INSERT INTO public.inventory_stock_locations(tenant_id,product_key,name,location_kind)
   VALUES(_tenant,_product,btrim(_input->>'locationName'),'store')
   ON CONFLICT(tenant_id,product_key,name) DO UPDATE SET name=excluded.name RETURNING id INTO location_id_value;
   INSERT INTO public.inventory_items(tenant_id,product_key,name,external_ref,sku)
   VALUES(_tenant,_product,btrim(_input->>'name'),btrim(_input->>'externalRef'),_input->>'sku') RETURNING id INTO entity;
   INSERT INTO public.inventory_stock_balances(tenant_id,item_id,stock_location_id,on_hand)
   VALUES(_tenant,entity,location_id_value,(_input->>'quantity')::numeric);
   INSERT INTO public.inventory_stock_movements(tenant_id,item_id,stock_location_id,movement_type,quantity,source_ref)
   VALUES(_tenant,entity,location_id_value,'receipt',(_input->>'quantity')::numeric,'opening:'||entity);
 WHEN 'listing' THEN
   vendor:=(_input->>'vendorId')::uuid; item_id_value:=(_input->>'inventoryItemId')::uuid;
   location_id_value:=(_input->>'stockLocationId')::uuid; tracked:=coalesce((_input->>'trackInventory')::boolean,false);
   IF NOT EXISTS(SELECT FROM public.marketplace_vendors WHERE id=vendor AND tenant_id=_tenant AND product_key=_product AND status='active')
    OR coalesce(length(btrim(_input->>'title')),0) NOT BETWEEN 1 AND 200 OR coalesce((_input->>'priceMinor')::bigint,-1) NOT BETWEEN 0 AND 1000000000 THEN RAISE EXCEPTION 'Invalid listing'; END IF;
   IF tracked AND NOT EXISTS(SELECT FROM public.inventory_stock_balances b JOIN public.inventory_items i ON i.id=b.item_id
      JOIN public.inventory_stock_locations l ON l.id=b.stock_location_id WHERE b.tenant_id=_tenant AND i.tenant_id=_tenant AND l.tenant_id=_tenant
      AND i.product_key=_product AND l.product_key=_product AND b.item_id=item_id_value AND b.stock_location_id=location_id_value)
      OR (NOT tracked AND (item_id_value IS NOT NULL OR location_id_value IS NOT NULL)) THEN RAISE EXCEPTION 'Invalid stock link'; END IF;
   INSERT INTO public.marketplace_listings(tenant_id,product_key,vendor_id,inventory_item_id,stock_location_id,title,external_ref,price_minor,currency,inventory_tracked)
   VALUES(_tenant,_product,vendor,item_id_value,location_id_value,btrim(_input->>'title'),_input->>'externalRef',(_input->>'priceMinor')::bigint,_input->>'currency',tracked) RETURNING id INTO entity;
 WHEN 'rewards' THEN
   INSERT INTO public.loyalty_programmes(tenant_id,product_key,name,loyalty_currency)
   VALUES(_tenant,_product,btrim(_input->>'name'),_input->>'loyaltyCurrency') RETURNING id INTO entity;
 WHEN 'order' THEN
   order_key:=btrim(_input->>'idempotencyKey');
   IF coalesce(length(order_key),0) NOT BETWEEN 8 AND 160 OR coalesce(length(btrim(_input->>'buyerRef')),0) NOT BETWEEN 1 AND 200
    OR jsonb_typeof(_input->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(_input->'items') NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'Invalid order';
   END IF;
   SELECT jsonb_build_object('buyer',btrim(_input->>'buyerRef'),'lines',jsonb_agg(value ORDER BY value->>'listingId'))
   INTO payload FROM jsonb_array_elements(_input->'items');
   -- One transaction per scope and reference. Reject changed payloads rather than silently reusing another buyer's order.
   PERFORM pg_advisory_xact_lock(hashtextextended(jsonb_build_array(_tenant,_product,order_key)::text,0));
   SELECT * INTO previous FROM public.marketplace_orders WHERE tenant_id=_tenant AND product_key=_product AND idempotency_key=order_key;
   IF FOUND THEN
    IF previous.metadata->'request' IS DISTINCT FROM payload THEN RAISE EXCEPTION 'Order reference conflict'; END IF;
    RETURN jsonb_build_object('id',previous.id,'replayed',true,'status',previous.status);
   END IF;
   IF (SELECT count(DISTINCT (value->>'listingId')::uuid) FROM jsonb_array_elements(payload->'lines'))<>jsonb_array_length(payload->'lines') THEN RAISE EXCEPTION 'Duplicate or missing listing'; END IF;
   INSERT INTO public.marketplace_orders(tenant_id,product_key,buyer_ref,idempotency_key,metadata)
   VALUES(_tenant,_product,payload->>'buyer',order_key,jsonb_build_object('request',payload)) RETURNING id INTO entity;
   -- Lock stock in deterministic order even when different listings share balances.
   PERFORM b.item_id FROM public.inventory_stock_balances b JOIN public.marketplace_listings l
    ON l.inventory_item_id=b.item_id AND l.stock_location_id=b.stock_location_id
    WHERE b.tenant_id=_tenant AND l.tenant_id=_tenant AND l.product_key=_product AND l.id IN
     (SELECT (value->>'listingId')::uuid FROM jsonb_array_elements(payload->'lines'))
    ORDER BY b.item_id,b.stock_location_id FOR UPDATE OF b;
   FOR row_item IN SELECT value FROM jsonb_array_elements(payload->'lines') LOOP
    qty:=(row_item->>'quantity')::integer;
    SELECT l.* INTO line FROM public.marketplace_listings l JOIN public.marketplace_vendors v ON v.id=l.vendor_id
      AND v.tenant_id=l.tenant_id AND v.product_key=l.product_key
      WHERE l.tenant_id=_tenant AND l.product_key=_product AND l.id=(row_item->>'listingId')::uuid AND l.status='active' AND v.status='active'
      FOR SHARE OF l,v;
    IF NOT FOUND OR line.price_minor IS NULL OR coalesce(qty,0) NOT BETWEEN 1 AND 999 THEN RAISE EXCEPTION 'Listing unavailable'; END IF;
    IF (row_item->>'expectedMinor')::bigint IS DISTINCT FROM line.price_minor OR row_item->>'currency' IS DISTINCT FROM line.currency THEN RAISE EXCEPTION 'Listing unavailable'; END IF;
    IF unit_currency IS NOT NULL AND unit_currency<>line.currency THEN RAISE EXCEPTION 'Mixed currencies'; END IF;
    unit_currency:=line.currency; amount:=line.price_minor*qty; total:=total+amount;
    IF line.inventory_tracked THEN
      UPDATE public.inventory_stock_balances SET reserved=reserved+qty,updated_at=now()
       WHERE tenant_id=_tenant AND item_id=line.inventory_item_id AND stock_location_id=line.stock_location_id AND on_hand-reserved>=qty;
      IF NOT FOUND THEN RAISE EXCEPTION 'Insufficient stock'; END IF;
      INSERT INTO public.inventory_stock_reservations(tenant_id,item_id,stock_location_id,quantity,context_type,context_id,idempotency_key)
       VALUES(_tenant,line.inventory_item_id,line.stock_location_id,qty,'order',entity::text,entity::text||':'||line.id);
    END IF;
    INSERT INTO public.marketplace_order_items(tenant_id,order_id,vendor_id,listing_id,quantity,unit_price_minor,total_minor)
    VALUES(_tenant,entity,line.vendor_id,line.id,qty,line.price_minor,amount);
   END LOOP;
   UPDATE public.marketplace_orders SET subtotal_minor=total,total_minor=total,currency=unit_currency WHERE id=entity;
   INSERT INTO public.marketplace_vendor_settlements(tenant_id,order_id,vendor_id,gross_minor,commission_minor,net_minor,currency)
    SELECT _tenant,entity,v.id,sum(i.total_minor),round(sum(i.total_minor)*v.commission_bps/10000),
       sum(i.total_minor)-round(sum(i.total_minor)*v.commission_bps/10000),unit_currency
    FROM public.marketplace_order_items i JOIN public.marketplace_vendors v ON v.id=i.vendor_id
    WHERE i.order_id=entity AND i.tenant_id=_tenant AND v.tenant_id=_tenant AND v.product_key=_product GROUP BY v.id;
 WHEN 'cancel' THEN
   entity:=(_input->>'orderId')::uuid;
   SELECT * INTO previous FROM public.marketplace_orders WHERE id=entity AND tenant_id=_tenant AND product_key=_product FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Order unavailable'; END IF;
   IF previous.status='cancelled' THEN RETURN jsonb_build_object('id',entity,'replayed',true); END IF;
   IF previous.status<>'draft' OR previous.payment_intent_id IS NOT NULL OR EXISTS(
       SELECT FROM public.marketplace_vendor_settlements WHERE order_id=entity AND status<>'calculated') THEN RAISE EXCEPTION 'Draft cancellation unavailable'; END IF;
   FOR row_item IN SELECT to_jsonb(r) FROM public.inventory_stock_reservations r WHERE tenant_id=_tenant AND context_type='order' AND context_id=entity::text
       AND status='active' ORDER BY item_id,stock_location_id FOR UPDATE LOOP
    UPDATE public.inventory_stock_balances SET reserved=reserved-(row_item->>'quantity')::numeric,updated_at=now()
     WHERE tenant_id=_tenant AND item_id=(row_item->>'item_id')::uuid AND stock_location_id=(row_item->>'stock_location_id')::uuid;
    IF NOT FOUND THEN RAISE EXCEPTION 'Stock balance unavailable'; END IF;
    UPDATE public.inventory_stock_reservations SET status='released' WHERE id=(row_item->>'id')::uuid;
   END LOOP;
   UPDATE public.marketplace_vendor_settlements SET status='reversed' WHERE order_id=entity AND tenant_id=_tenant;
   UPDATE public.marketplace_orders SET status='cancelled',updated_at=now() WHERE id=entity;
 ELSE RAISE EXCEPTION 'Unsupported marketplace operation';
 END CASE;
 INSERT INTO public.marketplace_order_events(tenant_id,product_key,actor,entity_id,action) VALUES(_tenant,_product,actor_id,entity,_action);
 RETURN jsonb_build_object('id',entity,'replayed',false);
END $desk$;
REVOKE ALL ON FUNCTION public.marketplace_desk(uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.marketplace_desk(uuid,text,text,jsonb) TO authenticated;
