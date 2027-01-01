-- Isolated candidate only. Run through rehearsal.mjs in a disposable database.
-- New tables from the October source history. No legacy grants, policies,
-- provider seeds, tenant activation, data import or production credentials.
SET LOCAL lock_timeout = '3s';
CREATE TABLE public.dispatch_job_stops(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),job_id uuid NOT NULL REFERENCES public.dispatch_jobs(id) ON DELETE CASCADE,
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,position integer NOT NULL,stop_kind text NOT NULL CHECK(stop_kind IN('pickup','dropoff','service','return')),
 latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90),longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 address text,contact_name text,contact_phone text,instructions text,window_start timestamptz,window_end timestamptz,service_seconds integer NOT NULL DEFAULT 0,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','arrived','completed','skipped','failed')),metadata jsonb NOT NULL DEFAULT '{}'::jsonb,UNIQUE(job_id,position));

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

CREATE TABLE public.payment_intents(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 provider_key text REFERENCES public.provider_catalogue(provider_key) ON DELETE SET NULL,
 provider_intent_ref text,
 idempotency_key text NOT NULL,
 purpose text NOT NULL,
 context_type text,
 context_id text,
 customer_ref text,
 amount_minor bigint NOT NULL CHECK(amount_minor>=0),
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 capture_mode text NOT NULL DEFAULT 'automatic' CHECK(capture_mode IN('automatic','manual')),
 status text NOT NULL DEFAULT 'created' CHECK(status IN('created','requires_action','pending','authorised','captured','failed','cancelled','partially_refunded','refunded')),
 payment_url text,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,product_key,idempotency_key)
);
ALTER TABLE public.marketplace_orders ADD CONSTRAINT marketplace_orders_payment_intent_id_fkey FOREIGN KEY(payment_intent_id) REFERENCES public.payment_intents(id) ON DELETE SET NULL;
CREATE TABLE public.payment_refunds(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 payment_intent_id uuid NOT NULL REFERENCES public.payment_intents(id) ON DELETE CASCADE,
 provider_ref text,
 amount_minor bigint NOT NULL CHECK(amount_minor>0),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','succeeded','failed','cancelled')),
 reason text,idempotency_key text NOT NULL,metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,idempotency_key)
);

CREATE TABLE public.booking_services(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 location_id uuid REFERENCES public.tenant_locations(id) ON DELETE SET NULL,
 name text NOT NULL,duration_minutes integer NOT NULL CHECK(duration_minutes>0),capacity integer NOT NULL DEFAULT 1 CHECK(capacity>0),
 price_minor bigint CHECK(price_minor IS NULL OR price_minor>=0),currency text CHECK(currency IS NULL OR currency ~ '^[A-Z]{3}$'),
 active boolean NOT NULL DEFAULT true,metadata jsonb NOT NULL DEFAULT '{}'::jsonb,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.booking_resources(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 location_id uuid REFERENCES public.tenant_locations(id) ON DELETE SET NULL,
 name text NOT NULL,resource_type text NOT NULL,capacity integer NOT NULL DEFAULT 1 CHECK(capacity>0),active boolean NOT NULL DEFAULT true,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.bookings(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 service_id uuid NOT NULL REFERENCES public.booking_services(id) ON DELETE RESTRICT,
 resource_id uuid REFERENCES public.booking_resources(id) ON DELETE SET NULL,
 location_id uuid REFERENCES public.tenant_locations(id) ON DELETE SET NULL,
 customer_ref text NOT NULL,starts_at timestamptz NOT NULL,ends_at timestamptz NOT NULL,timezone text NOT NULL,
 party_size integer NOT NULL DEFAULT 1 CHECK(party_size>0),
 status text NOT NULL DEFAULT 'hold' CHECK(status IN('hold','confirmed','checked_in','completed','cancelled','no_show','expired')),
 channel text NOT NULL DEFAULT 'web',idempotency_key text NOT NULL,hold_expires_at timestamptz,
 payment_intent_id uuid REFERENCES public.payment_intents(id) ON DELETE SET NULL,metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,product_key,idempotency_key),CHECK(ends_at>starts_at)
);

CREATE TABLE public.loyalty_programmes(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 name text NOT NULL,loyalty_currency text NOT NULL CHECK(loyalty_currency IN('points','stamps','credit')),
 earn_rule jsonb NOT NULL DEFAULT '{}'::jsonb,expiry_days integer CHECK(expiry_days IS NULL OR expiry_days>0),
 active boolean NOT NULL DEFAULT true,metadata jsonb NOT NULL DEFAULT '{}'::jsonb,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.loyalty_accounts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 programme_id uuid NOT NULL REFERENCES public.loyalty_programmes(id) ON DELETE CASCADE,customer_ref text NOT NULL,tier_key text,balance numeric NOT NULL DEFAULT 0,
 lifetime_earned numeric NOT NULL DEFAULT 0,lifetime_redeemed numeric NOT NULL DEFAULT 0,status text NOT NULL DEFAULT 'active' CHECK(status IN('active','paused','closed')),
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(programme_id,customer_ref)
);
CREATE TABLE public.loyalty_ledger(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 programme_id uuid NOT NULL REFERENCES public.loyalty_programmes(id) ON DELETE CASCADE,account_id uuid NOT NULL REFERENCES public.loyalty_accounts(id) ON DELETE CASCADE,
 entry_type text NOT NULL CHECK(entry_type IN('earn','redeem','adjust','expire','reverse')),quantity numeric NOT NULL,balance_after numeric NOT NULL,
 source_ref text NOT NULL,reason text,occurred_at timestamptz NOT NULL DEFAULT now(),created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(tenant_id,source_ref)
);


CREATE TABLE public.delivery_provider_accounts(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
  location_id uuid REFERENCES public.tenant_locations(id) ON DELETE CASCADE,
  provider_key text NOT NULL REFERENCES public.integration_provider_catalogue(provider_key) ON DELETE RESTRICT,
  account_model text NOT NULL DEFAULT 'merchant_account'
    CHECK(account_model IN('merchant_account','platform_managed','own_fleet')),
  external_account_ref text,
  credential_handle text,
  enabled boolean NOT NULL DEFAULT false,
  priority integer NOT NULL DEFAULT 100 CHECK(priority BETWEEN 0 AND 10000),
  health_status text NOT NULL DEFAULT 'not_checked'
    CHECK(health_status IN('not_checked','testing','connected','degraded','disabled','blocked')),
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_health_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,product_key,location_id,provider_key,account_model)
);

CREATE TABLE public.delivery_routing_policies(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
  location_id uuid REFERENCES public.tenant_locations(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Default',
  enabled boolean NOT NULL DEFAULT true,
  own_fleet_preferred boolean NOT NULL DEFAULT true,
  own_fleet_effective_cost_minor bigint CHECK(own_fleet_effective_cost_minor IS NULL OR own_fleet_effective_cost_minor>=0),
  max_provider_cost_minor bigint CHECK(max_provider_cost_minor IS NULL OR max_provider_cost_minor>=0),
  max_delivery_eta_minutes integer CHECK(max_delivery_eta_minutes IS NULL OR max_delivery_eta_minutes>0),
  eta_value_minor_per_minute integer NOT NULL DEFAULT 5 CHECK(eta_value_minor_per_minute>=0),
  fastest_within_cost_delta_minor integer NOT NULL DEFAULT 50 CHECK(fastest_within_cost_delta_minor>=0),
  require_manager_above_minor bigint CHECK(require_manager_above_minor IS NULL OR require_manager_above_minor>=0),
  rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,product_key,location_id,name)
);

CREATE TABLE public.delivery_quote_requests(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
  location_id uuid REFERENCES public.tenant_locations(id) ON DELETE SET NULL,
  external_order_ref text NOT NULL,
  fulfilment_context text NOT NULL DEFAULT 'delivery',
  pickup jsonb NOT NULL,
  dropoff jsonb NOT NULL,
  ready_at timestamptz,
  order_value_minor bigint NOT NULL DEFAULT 0 CHECK(order_value_minor>=0),
  currency text NOT NULL DEFAULT 'GBP',
  status text NOT NULL DEFAULT 'pending'
    CHECK(status IN('pending','quoting','quoted','selected','booking','booked','cancelled','failed','expired')),
  selected_quote_id uuid,
  requested_by text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,product_key,external_order_ref)
);

CREATE TABLE public.delivery_quotes(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  request_id uuid NOT NULL REFERENCES public.delivery_quote_requests(id) ON DELETE CASCADE,
  provider_account_id uuid REFERENCES public.delivery_provider_accounts(id) ON DELETE SET NULL,
  provider_key text NOT NULL REFERENCES public.integration_provider_catalogue(provider_key) ON DELETE RESTRICT,
  provider_quote_ref text NOT NULL,
  price_minor bigint NOT NULL CHECK(price_minor>=0),
  pickup_eta_minutes integer CHECK(pickup_eta_minutes IS NULL OR pickup_eta_minutes>=0),
  delivery_eta_minutes integer CHECK(delivery_eta_minutes IS NULL OR delivery_eta_minutes>=0),
  expires_at timestamptz,
  available boolean NOT NULL DEFAULT true,
  selected boolean NOT NULL DEFAULT false,
  score numeric,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(request_id,provider_key,provider_quote_ref)
);


ALTER TABLE public.delivery_quote_requests
  ADD CONSTRAINT delivery_quote_requests_selected_quote_id_fkey
  FOREIGN KEY(selected_quote_id) REFERENCES public.delivery_quotes(id) ON DELETE SET NULL;

CREATE TABLE public.delivery_broker_jobs(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
  location_id uuid REFERENCES public.tenant_locations(id) ON DELETE SET NULL,
  request_id uuid NOT NULL UNIQUE REFERENCES public.delivery_quote_requests(id) ON DELETE CASCADE,
  quote_id uuid REFERENCES public.delivery_quotes(id) ON DELETE SET NULL,
  provider_account_id uuid REFERENCES public.delivery_provider_accounts(id) ON DELETE SET NULL,
  provider_key text NOT NULL REFERENCES public.integration_provider_catalogue(provider_key) ON DELETE RESTRICT,
  external_delivery_ref text,
  dispatch_job_id uuid REFERENCES public.dispatch_jobs(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'requested'
    CHECK(status IN(
      'requested','accepted','driver_assigned','arriving_pickup','picked_up',
      'arriving_dropoff','delivered','cancelled','failed'
    )),
  price_minor bigint CHECK(price_minor IS NULL OR price_minor>=0),
  currency text NOT NULL DEFAULT 'GBP',
  tracking_url text,
  courier jsonb NOT NULL DEFAULT '{}'::jsonb,
  proof_of_delivery jsonb NOT NULL DEFAULT '{}'::jsonb,
  booked_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.delivery_broker_events(
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES public.delivery_broker_jobs(id) ON DELETE CASCADE,
  provider_key text NOT NULL,
  event_type text NOT NULL,
  external_event_ref text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX delivery_broker_event_dedupe_idx
  ON public.delivery_broker_events(provider_key,external_event_ref)
  WHERE external_event_ref IS NOT NULL;


CREATE TABLE public.billing_plan_catalogue(
 plan_key text PRIMARY KEY,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 name text NOT NULL,
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 billing_interval text NOT NULL CHECK(billing_interval IN('monthly','annual','usage','one_time')),
 price_minor bigint NOT NULL DEFAULT 0 CHECK(price_minor>=0),
 trial_days integer CHECK(trial_days IS NULL OR trial_days BETWEEN 0 AND 365),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','active','retired')),
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.billing_subscriptions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
 product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
 plan_key text NOT NULL REFERENCES public.billing_plan_catalogue(plan_key) ON DELETE RESTRICT,
 provider_key text REFERENCES public.provider_catalogue(provider_key) ON DELETE SET NULL,
 provider_subscription_ref text,
 status text NOT NULL DEFAULT 'active' CHECK(status IN('trialing','active','past_due','paused','cancelled','ended')),
 starts_at timestamptz NOT NULL DEFAULT now(),
 current_period_start timestamptz,
 current_period_end timestamptz,
 trial_ends_at timestamptz,
 cancel_at timestamptz,
 metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX billing_subscription_one_live_uq
 ON public.billing_subscriptions(tenant_id,product_key)
 WHERE status IN('trialing','active','past_due','paused');


CREATE TABLE public.routing_plan_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE RESTRICT,
  external_route_id text NOT NULL CHECK(length(external_route_id) BETWEEN 1 AND 200),
  input_fingerprint text NOT NULL CHECK(length(input_fingerprint) BETWEEN 16 AND 128),
  plan_hash text NOT NULL CHECK(plan_hash ~ '^[a-f0-9]{64}$'),
  engine text NOT NULL,
  plan jsonb NOT NULL,
  status text NOT NULL DEFAULT 'review' CHECK(status IN ('review','approved','rejected','applied','expired','superseded')),
  source_service text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text,
  applied_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Reject collisions and keep every new relation closed to browser roles.
DO $isolate$
DECLARE relation_name text;
BEGIN
 FOREACH relation_name IN ARRAY ARRAY[
  'dispatch_job_stops',
  'marketplace_vendors',
  'inventory_items',
  'inventory_stock_locations',
  'inventory_stock_balances',
  'inventory_stock_movements',
  'inventory_stock_reservations',
  'marketplace_listings',
  'marketplace_orders',
  'marketplace_order_items',
  'marketplace_vendor_settlements',
  'payment_intents',
  'payment_refunds',
  'booking_services',
  'booking_resources',
  'bookings',
  'loyalty_programmes',
  'loyalty_accounts',
  'loyalty_ledger',
  'delivery_provider_accounts',
  'delivery_routing_policies',
  'delivery_quote_requests',
  'delivery_quotes',
  'delivery_broker_jobs',
  'delivery_broker_events',
  'billing_plan_catalogue',
  'billing_subscriptions',
  'routing_plan_proposals'
 ] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',relation_name);
  EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC,anon,authenticated',relation_name);
 END LOOP;
END
$isolate$;
