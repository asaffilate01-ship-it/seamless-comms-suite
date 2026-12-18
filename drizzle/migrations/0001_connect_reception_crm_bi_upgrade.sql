-- Hosted upgrade for the partial Omniqora baseline. Drizzle owns the transaction.
-- Stop on conflicting installations. Never replay legacy fixture migrations.
set local lock_timeout='5s';
do $preflight$
begin
 if to_regclass('public.communication_events') is not null
    or to_regclass('public.order_intake_channels') is not null
    or to_regclass('public.reception_sessions') is not null
    or to_regclass('public.masked_voice_sessions') is not null
    or to_regclass('public.twilio_reception_message_receipts') is not null
    or to_regclass('public.bi_powerbi_connections') is not null
    or exists (select from pg_class where relnamespace='public'::regnamespace and left(relname,8)='connect_')
    or exists (select from public.whatsapp_channels)
    or exists (select from public.product_connections)
    or (select count(*) from public.service_catalogue where service_key in
        ('dishbee.assisted-ordering','omniqora.connect','omniqora.crm','omniqora.voice')) <> 4
    or not exists(select from public.product_catalogue where product_key='dishbee')
 then raise exception 'Unexpected Omniqora baseline. Reconcile before upgrading.'; end if;
end $preflight$;

-- 20260926233000
-- Omniqora Connect: multi-number SaaS/tenant communications layer

ALTER TABLE public.whatsapp_channels
  ADD COLUMN IF NOT EXISTS label text,
  ADD COLUMN IF NOT EXISTS product_key text NOT NULL DEFAULT 'omniqora',
  ADD COLUMN IF NOT EXISTS external_tenant_id text,
  ADD COLUMN IF NOT EXISTS scope_kind text NOT NULL DEFAULT 'tenant',
  ADD COLUMN IF NOT EXISTS scope_id text,
  ADD COLUMN IF NOT EXISTS is_primary boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ai_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS human_handoff_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS inbound_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS outbound_enabled boolean NOT NULL DEFAULT true;

ALTER TABLE public.whatsapp_channels
  DROP CONSTRAINT IF EXISTS whatsapp_channels_scope_kind_check;
ALTER TABLE public.whatsapp_channels
  ADD CONSTRAINT whatsapp_channels_scope_kind_check
  CHECK (scope_kind IN ('platform','tenant','location','department'));

CREATE INDEX IF NOT EXISTS whatsapp_channels_product_scope_idx
  ON public.whatsapp_channels (tenant_id, product_key, external_tenant_id, scope_kind, scope_id);

CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_channels_one_primary_scope
  ON public.whatsapp_channels (
    tenant_id,
    product_key,
    COALESCE(external_tenant_id, ''),
    scope_kind,
    COALESCE(scope_id, '')
  )
  WHERE is_primary;

CREATE TABLE IF NOT EXISTS public.communication_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL,
  external_tenant_id text NOT NULL,
  scope_id text NOT NULL,
  source_event_id text NOT NULL,
  event_type text NOT NULL,
  direction text NOT NULL CHECK (direction IN ('source_to_connect','connect_to_source')),
  recipient jsonb,
  message jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processing','delivered','failed','skipped','blocked')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, product_key, source_event_id)
);

CREATE INDEX IF NOT EXISTS communication_events_queue_idx
  ON public.communication_events (status, created_at);
CREATE INDEX IF NOT EXISTS communication_events_scope_idx
  ON public.communication_events (tenant_id, product_key, external_tenant_id, scope_id, created_at DESC);

GRANT SELECT ON public.communication_events TO authenticated;
GRANT ALL ON public.communication_events TO service_role;
ALTER TABLE public.communication_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "communication events tenant read" ON public.communication_events;
CREATE POLICY "communication events tenant read"
ON public.communication_events
FOR SELECT TO authenticated
USING (public.is_tenant_member(tenant_id, auth.uid()));

DROP POLICY IF EXISTS "communication events admin write" ON public.communication_events;
CREATE POLICY "communication events admin write"
ON public.communication_events
FOR ALL TO authenticated
USING (public.has_tenant_role(tenant_id, auth.uid(), ARRAY['owner','admin']::public.app_role[]))
WITH CHECK (public.has_tenant_role(tenant_id, auth.uid(), ARRAY['owner','admin']::public.app_role[]));

DROP VIEW IF EXISTS public.whatsapp_channel_status;
CREATE VIEW public.whatsapp_channel_status
WITH (security_invoker = true)
AS
SELECT
  c.id,
  c.tenant_id,
  c.display_phone,
  c.status,
  c.updated_at,
  c.label,
  c.product_key,
  c.external_tenant_id,
  c.scope_kind,
  c.scope_id,
  c.is_primary,
  c.ai_enabled,
  c.human_handoff_enabled,
  c.inbound_enabled,
  c.outbound_enabled
FROM public.whatsapp_channels c;

GRANT SELECT ON public.whatsapp_channel_status TO authenticated;
GRANT ALL ON public.whatsapp_channel_status TO service_role;

-- 20261002100000
-- Universal Connect + AI Reception + assisted ordering v2.
-- Omniqora owns channel/intake/payment state; vertical products remain order-authoritative.

CREATE TABLE IF NOT EXISTS public.order_intake_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
  brand_id uuid REFERENCES public.tenant_brands(id) ON DELETE CASCADE,
  location_id uuid REFERENCES public.tenant_locations(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('voice','whatsapp','sms','manual','webchat')),
  provider text NOT NULL DEFAULT 'twilio',
  address text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  ai_reception_enabled boolean NOT NULL DEFAULT false,
  human_handoff_enabled boolean NOT NULL DEFAULT true,
  greeting text,
  routing jsonb NOT NULL DEFAULT '{}'::jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider,channel,address)
);

CREATE TABLE IF NOT EXISTS public.reception_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
  brand_id uuid REFERENCES public.tenant_brands(id) ON DELETE SET NULL,
  location_id uuid REFERENCES public.tenant_locations(id) ON DELETE SET NULL,
  channel_id uuid REFERENCES public.order_intake_channels(id) ON DELETE SET NULL,
  channel text NOT NULL CHECK (channel IN ('voice','whatsapp','sms','webchat')),
  provider text NOT NULL,
  provider_session_id text,
  customer_phone text,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  mode text NOT NULL DEFAULT 'human' CHECK (mode IN ('human','ai','hybrid')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','ai_active','human_active','handoff','completed','abandoned','failed')),
  intent text,
  summary text,
  transcript jsonb NOT NULL DEFAULT '[]'::jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS reception_provider_session_uq
 ON public.reception_sessions(provider,provider_session_id)
 WHERE provider_session_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.order_intake_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
  brand_id uuid REFERENCES public.tenant_brands(id) ON DELETE SET NULL,
  location_id uuid REFERENCES public.tenant_locations(id) ON DELETE SET NULL,
  channel_id uuid REFERENCES public.order_intake_channels(id) ON DELETE SET NULL,
  reception_session_id uuid REFERENCES public.reception_sessions(id) ON DELETE SET NULL,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  channel text NOT NULL CHECK (channel IN ('voice','whatsapp','sms','manual','webchat')),
  provider text NOT NULL DEFAULT 'omniqora',
  provider_session_id text,
  idempotency_key text NOT NULL,
  customer_phone text,
  customer_name text,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','awaiting_payment','paid','handoff_ready','claimed','submitted','cancelled','expired','failed')),
  order_draft jsonb NOT NULL DEFAULT '{}'::jsonb,
  total_minor integer CHECK (total_minor IS NULL OR total_minor >= 0),
  currency text NOT NULL DEFAULT 'GBP' CHECK (currency ~ '^[A-Z]{3}$'),
  claimed_at timestamptz,
  claimed_by_key_id text,
  target_order_id text,
  submitted_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now()+interval '2 hours'),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,product_key,idempotency_key)
);
CREATE UNIQUE INDEX IF NOT EXISTS order_intake_provider_session_uq
 ON public.order_intake_sessions(provider,provider_session_id)
 WHERE provider_session_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS order_intake_handoff_idx
 ON public.order_intake_sessions(tenant_id,product_key,status,created_at)
 WHERE status IN ('paid','handoff_ready','claimed');

CREATE TABLE IF NOT EXISTS public.order_payment_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.order_intake_sessions(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE CASCADE,
  provider_key text REFERENCES public.provider_catalogue(provider_key) ON DELETE SET NULL,
  provider_reference text,
  idempotency_key text NOT NULL,
  amount_minor integer NOT NULL CHECK (amount_minor >= 0),
  currency text NOT NULL DEFAULT 'GBP' CHECK (currency ~ '^[A-Z]{3}$'),
  payment_url text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','sent','paid','expired','cancelled','failed','refunded')),
  expires_at timestamptz,
  paid_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,product_key,idempotency_key)
);
CREATE UNIQUE INDEX IF NOT EXISTS order_payment_provider_ref_uq
 ON public.order_payment_requests(provider_key,provider_reference)
 WHERE provider_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.order_intake_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES public.order_intake_sessions(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.order_intake_touch()
RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN NEW.updated_at=now(); RETURN NEW; END; $$;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['order_intake_channels','reception_sessions','order_intake_sessions','order_payment_requests']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS order_intake_touch ON public.%I',t);
    EXECUTE format('CREATE TRIGGER order_intake_touch BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.order_intake_touch()',t);
  END LOOP;
END $$;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['order_intake_channels','reception_sessions','order_intake_sessions','order_payment_requests','order_intake_events']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon,authenticated',t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated',t);
  END LOOP;
END $$;
GRANT INSERT,UPDATE ON public.order_intake_sessions,public.order_payment_requests TO authenticated;
GRANT INSERT,UPDATE,DELETE ON public.order_intake_channels TO authenticated;

CREATE POLICY "order channels tenant read" ON public.order_intake_channels FOR SELECT TO authenticated
 USING(public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid()));
CREATE POLICY "order channels tenant write" ON public.order_intake_channels FOR ALL TO authenticated
 USING(public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]))
 WITH CHECK(public.is_platform_admin(auth.uid()) OR public.has_tenant_role(tenant_id,auth.uid(),ARRAY['owner','admin']::public.app_role[]));

CREATE POLICY "reception tenant read" ON public.reception_sessions FOR SELECT TO authenticated
 USING(public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid()));
CREATE POLICY "order sessions tenant read" ON public.order_intake_sessions FOR SELECT TO authenticated
 USING(public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid()));
CREATE POLICY "order sessions tenant write" ON public.order_intake_sessions FOR ALL TO authenticated
 USING(public.can_write(tenant_id,auth.uid())) WITH CHECK(public.can_write(tenant_id,auth.uid()));
CREATE POLICY "payment requests tenant read" ON public.order_payment_requests FOR SELECT TO authenticated
 USING(public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid()));
CREATE POLICY "payment requests tenant write" ON public.order_payment_requests FOR ALL TO authenticated
 USING(public.can_write(tenant_id,auth.uid())) WITH CHECK(public.can_write(tenant_id,auth.uid()));
CREATE POLICY "order events tenant read" ON public.order_intake_events FOR SELECT TO authenticated
 USING(public.is_platform_admin(auth.uid()) OR public.is_tenant_member(tenant_id,auth.uid()));

CREATE OR REPLACE FUNCTION public.order_create_manual_session(
  _tenant uuid,_product text,_brand uuid,_location uuid,_channel text,
  _customer_phone text,_customer_name text,_order jsonb,_idempotency text,_expires_minutes integer DEFAULT 120
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result uuid; total integer; curr text;
BEGIN
  IF NOT public.can_write(_tenant,auth.uid()) AND NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Order intake write access denied';
  END IF;
  IF NOT public.has_tenant_entitlement(_tenant,'dishbee.assisted-ordering')
     AND NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Assisted ordering entitlement required';
  END IF;
  IF _brand IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.tenant_brands WHERE id=_brand AND tenant_id=_tenant) THEN
    RAISE EXCEPTION 'Brand does not belong to tenant';
  END IF;
  IF _location IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.tenant_locations WHERE id=_location AND tenant_id=_tenant) THEN
    RAISE EXCEPTION 'Location does not belong to tenant';
  END IF;
  total:=NULLIF((_order->>'total_minor'),'')::integer;
  curr:=COALESCE(NULLIF(_order->>'currency',''),'GBP');
  INSERT INTO public.order_intake_sessions(
    tenant_id,product_key,brand_id,location_id,channel,provider,idempotency_key,
    customer_phone,customer_name,status,order_draft,total_minor,currency,expires_at,created_by
  ) VALUES(
    _tenant,_product,_brand,_location,_channel,'omniqora',_idempotency,
    _customer_phone,_customer_name,'draft',COALESCE(_order,'{}'::jsonb),total,curr,
    now()+make_interval(mins=>GREATEST(5,LEAST(_expires_minutes,1440))),auth.uid()
  )
  ON CONFLICT(tenant_id,product_key,idempotency_key)
  DO UPDATE SET order_draft=EXCLUDED.order_draft,total_minor=EXCLUDED.total_minor,currency=EXCLUDED.currency,
    customer_phone=EXCLUDED.customer_phone,customer_name=EXCLUDED.customer_name,updated_at=now()
  RETURNING id INTO result;
  INSERT INTO public.order_intake_events(session_id,tenant_id,event_type,detail)
  VALUES(result,_tenant,'draft.saved',jsonb_build_object('productKey',_product,'channel',_channel));
  RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.order_create_manual_session(uuid,text,uuid,uuid,text,text,text,jsonb,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.order_create_manual_session(uuid,text,uuid,uuid,text,text,text,jsonb,text,integer) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.order_mark_payment_requested(
  _session uuid,_provider_key text,_provider_reference text,_payment_url text,
  _idempotency text,_expires_at timestamptz,_metadata jsonb DEFAULT '{}'::jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.order_intake_sessions%rowtype; result uuid;
BEGIN
  SELECT * INTO s FROM public.order_intake_sessions WHERE id=_session FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order intake session not found'; END IF;
  IF NOT public.can_write(s.tenant_id,auth.uid()) AND NOT public.is_platform_admin(auth.uid())
     AND COALESCE(current_setting('request.jwt.claim.role',true),'')<>'service_role' THEN
    RAISE EXCEPTION 'Payment request access denied';
  END IF;
  IF s.total_minor IS NULL THEN RAISE EXCEPTION 'Order total required'; END IF;
  INSERT INTO public.order_payment_requests(
    session_id,tenant_id,product_key,provider_key,provider_reference,idempotency_key,
    amount_minor,currency,payment_url,status,expires_at,metadata
  ) VALUES(
    s.id,s.tenant_id,s.product_key,_provider_key,_provider_reference,_idempotency,
    s.total_minor,s.currency,_payment_url,'sent',_expires_at,COALESCE(_metadata,'{}'::jsonb)
  )
  ON CONFLICT(tenant_id,product_key,idempotency_key)
  DO UPDATE SET provider_reference=EXCLUDED.provider_reference,payment_url=EXCLUDED.payment_url,
    status='sent',expires_at=EXCLUDED.expires_at,metadata=EXCLUDED.metadata,updated_at=now()
  RETURNING id INTO result;
  UPDATE public.order_intake_sessions SET status='awaiting_payment' WHERE id=s.id;
  INSERT INTO public.order_intake_events(session_id,tenant_id,event_type,detail)
  VALUES(s.id,s.tenant_id,'payment.link_sent',jsonb_build_object('paymentRequestId',result,'providerKey',_provider_key));
  RETURN result;
END; $$;
REVOKE ALL ON FUNCTION public.order_mark_payment_requested(uuid,text,text,text,text,timestamptz,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.order_mark_payment_requested(uuid,text,text,text,text,timestamptz,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.server_order_payment_status(
  _provider_key text,_provider_reference text,_status text,_metadata jsonb DEFAULT '{}'::jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE p public.order_payment_requests%rowtype; newstatus text; sess_status text;
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role',true),'')<>'service_role' THEN RAISE EXCEPTION 'Service role required'; END IF;
  SELECT * INTO p FROM public.order_payment_requests
  WHERE provider_key=_provider_key AND provider_reference=_provider_reference FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment request not found'; END IF;
  newstatus:=CASE _status WHEN 'paid' THEN 'paid' WHEN 'expired' THEN 'expired'
    WHEN 'cancelled' THEN 'cancelled' WHEN 'failed' THEN 'failed' WHEN 'refunded' THEN 'refunded'
    ELSE 'pending' END;
  UPDATE public.order_payment_requests SET status=newstatus,metadata=COALESCE(_metadata,'{}'::jsonb),
    paid_at=CASE WHEN newstatus='paid' THEN COALESCE(paid_at,now()) ELSE paid_at END
  WHERE id=p.id;
  sess_status:=CASE WHEN newstatus='paid' THEN 'handoff_ready'
    WHEN newstatus IN ('expired','cancelled') THEN 'expired'
    WHEN newstatus='failed' THEN 'failed' ELSE NULL END;
  IF sess_status IS NOT NULL THEN UPDATE public.order_intake_sessions SET status=sess_status WHERE id=p.session_id; END IF;
  INSERT INTO public.order_intake_events(session_id,tenant_id,event_type,detail)
  VALUES(p.session_id,p.tenant_id,'payment.'||newstatus,jsonb_build_object('providerKey',_provider_key,'reference',_provider_reference));
  RETURN p.session_id;
END; $$;
REVOKE ALL ON FUNCTION public.server_order_payment_status(text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.server_order_payment_status(text,text,text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.server_claim_order_handoff(
  _tenant uuid,_product text,_key_id text,_limit integer DEFAULT 20
) RETURNS SETOF public.order_intake_sessions
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role',true),'')<>'service_role' THEN RAISE EXCEPTION 'Service role required'; END IF;
  RETURN QUERY
  WITH claim AS (
    SELECT s.id FROM public.order_intake_sessions s
    WHERE s.tenant_id=_tenant AND s.product_key=_product AND s.status='handoff_ready'
      AND s.expires_at>now()
    ORDER BY s.created_at
    FOR UPDATE SKIP LOCKED
    LIMIT GREATEST(1,LEAST(_limit,50))
  )
  UPDATE public.order_intake_sessions s
  SET status='claimed',claimed_at=now(),claimed_by_key_id=_key_id,updated_at=now()
  FROM claim WHERE s.id=claim.id
  RETURNING s.*;
END; $$;
REVOKE ALL ON FUNCTION public.server_claim_order_handoff(uuid,text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.server_claim_order_handoff(uuid,text,text,integer) TO service_role;

CREATE OR REPLACE FUNCTION public.server_ack_order_handoff(
  _session uuid,_key_id text,_target_order_id text,_ok boolean,_detail jsonb DEFAULT '{}'::jsonb
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.order_intake_sessions%rowtype;
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role',true),'')<>'service_role' THEN RAISE EXCEPTION 'Service role required'; END IF;
  SELECT * INTO s FROM public.order_intake_sessions WHERE id=_session FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order intake session not found'; END IF;
  IF s.status<>'claimed' OR s.claimed_by_key_id IS DISTINCT FROM _key_id THEN RAISE EXCEPTION 'Order handoff claim mismatch'; END IF;
  UPDATE public.order_intake_sessions SET
    status=CASE WHEN _ok THEN 'submitted' ELSE 'handoff_ready' END,
    target_order_id=CASE WHEN _ok THEN _target_order_id ELSE target_order_id END,
    submitted_at=CASE WHEN _ok THEN now() ELSE submitted_at END,
    claimed_at=CASE WHEN _ok THEN claimed_at ELSE NULL END,
    claimed_by_key_id=CASE WHEN _ok THEN claimed_by_key_id ELSE NULL END,
    metadata=metadata||COALESCE(_detail,'{}'::jsonb)
  WHERE id=s.id;
  INSERT INTO public.order_intake_events(session_id,tenant_id,event_type,detail)
  VALUES(s.id,s.tenant_id,CASE WHEN _ok THEN 'handoff.submitted' ELSE 'handoff.released' END,
    COALESCE(_detail,'{}'::jsonb)||jsonb_build_object('targetOrderId',_target_order_id));
  RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.server_ack_order_handoff(uuid,text,text,boolean,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.server_ack_order_handoff(uuid,text,text,boolean,jsonb) TO service_role;

UPDATE public.service_catalogue SET implementation_status='built_main',provisioning_mode='automatic',updated_at=now()
WHERE service_key IN ('omniqora.voice','dishbee.assisted-ordering');

INSERT INTO public.product_services(product_key,service_key,default_enabled,required) VALUES
 ('dishbee','dishbee.assisted-ordering',true,false),
 ('dishbee','omniqora.connect',true,false),
 ('dishbee','omniqora.crm',true,false),
 ('dishbee','omniqora.voice',false,false)
ON CONFLICT(product_key,service_key) DO UPDATE SET default_enabled=EXCLUDED.default_enabled;

-- 20261011181000
-- Twilio masked-voice pilot. Never treat a catalogue entry as provider activation.
-- Only a platform administrator may start a short-lived routing session.
-- Participant numbers are service-role-only; tenant sessions never expose them.

CREATE TABLE IF NOT EXISTS public.masked_voice_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  product_key text NOT NULL REFERENCES public.product_catalogue(product_key) ON DELETE RESTRICT,
  channel_id uuid NOT NULL REFERENCES public.order_intake_channels(id) ON DELETE RESTRICT,
  mask_number text NOT NULL CHECK(mask_number ~ '^\+[1-9][0-9]{7,14}$'),
  participant_a text NOT NULL CHECK(participant_a ~ '^\+[1-9][0-9]{7,14}$'),
  participant_b text NOT NULL CHECK(participant_b ~ '^\+[1-9][0-9]{7,14}$'),
  provider_account_sid text NOT NULL CHECK(provider_account_sid ~ '^AC[a-fA-F0-9]{32}$'),
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked','expired')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  consent_attested_at timestamptz NOT NULL DEFAULT now(),
  CHECK(participant_a <> participant_b),
  CHECK(mask_number <> participant_a AND mask_number <> participant_b),
  CHECK(expires_at > created_at),
  CHECK(expires_at <= created_at + interval '60 minutes')
);
CREATE INDEX IF NOT EXISTS masked_voice_active_number_idx
  ON public.masked_voice_sessions(mask_number,status,expires_at);
CREATE INDEX IF NOT EXISTS masked_voice_tenant_idx
  ON public.masked_voice_sessions(tenant_id,product_key,created_at DESC);
ALTER TABLE public.masked_voice_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.masked_voice_sessions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.masked_voice_sessions TO service_role;

CREATE TABLE IF NOT EXISTS public.masked_voice_call_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.masked_voice_sessions(id) ON DELETE CASCADE,
  provider_account_sid text NOT NULL,
  provider_call_sid text NOT NULL CHECK(provider_call_sid ~ '^CA[a-fA-F0-9]{32}$'),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider_account_sid,provider_call_sid)
);
CREATE INDEX IF NOT EXISTS masked_voice_call_receipts_tenant_idx
  ON public.masked_voice_call_receipts(tenant_id,first_seen_at DESC);
ALTER TABLE public.masked_voice_call_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.masked_voice_call_receipts FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.masked_voice_call_receipts TO service_role;

CREATE OR REPLACE FUNCTION public.platform_create_masked_voice_session(
  _tenant uuid, _product text, _channel uuid,
  _participant_a text, _participant_b text,
  _provider_account_sid text, _ttl_minutes integer DEFAULT 30,
  _consent_attested boolean DEFAULT false
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  configured public.order_intake_channels%rowtype;
  created_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Platform administrator required';
  END IF;
  IF _consent_attested IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Participant consent attestation required';
  END IF;
  IF _ttl_minutes NOT BETWEEN 1 AND 60 OR
    _participant_a !~ '^\+[1-9][0-9]{7,14}$' OR
    _participant_b !~ '^\+[1-9][0-9]{7,14}$' OR
    _provider_account_sid !~ '^AC[a-fA-F0-9]{32}$' OR
    _participant_a = _participant_b THEN
    RAISE EXCEPTION 'Invalid masked call parameters';
  END IF;
  -- The tenant must have both a real product and an active voice entitlement.
  IF NOT EXISTS (
    SELECT 1 FROM public.tenant_products p
    WHERE p.tenant_id=_tenant AND p.product_key=_product AND p.status='active'
  ) OR NOT EXISTS (
    SELECT 1 FROM public.tenant_services s
    WHERE s.tenant_id=_tenant AND s.service_key='omniqora.voice'
      AND s.status IN ('active','trial')
      AND (s.valid_until IS NULL OR s.valid_until > now())
  ) THEN RAISE EXCEPTION 'Active voice product entitlement required'; END IF;

  SELECT * INTO configured FROM public.order_intake_channels c
  WHERE c.id=_channel AND c.tenant_id=_tenant AND c.product_key=_product
    AND c.provider='twilio' AND c.channel='voice' AND c.enabled
    AND c.address ~ '^\+[1-9][0-9]{7,14}$'
    -- Explicit server-managed approval after verifying number ownership.
    AND c.routing->>'masking_mode'='enabled'
    AND c.metadata->>'twilioAccountSid'=_provider_account_sid
  FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Approved Twilio masking number is unavailable'; END IF;
  IF configured.address IN (_participant_a,_participant_b) THEN
    RAISE EXCEPTION 'Mask number cannot equal a participant';
  END IF;

  -- One active two-party session per number. Prevent cross-tenant races.
  PERFORM pg_advisory_xact_lock(hashtextextended(configured.address, 211));
  IF EXISTS (
    SELECT 1 FROM public.masked_voice_sessions m
    WHERE m.mask_number=configured.address AND m.status='active'
      AND m.expires_at > now()
  ) THEN RAISE EXCEPTION 'Mask number is already assigned'; END IF;

  INSERT INTO public.masked_voice_sessions(
    tenant_id,product_key,channel_id,mask_number,
    participant_a,participant_b,provider_account_sid,expires_at,created_by
  ) VALUES (
    _tenant,_product,_channel,configured.address,
    _participant_a,_participant_b,_provider_account_sid,
    now() + make_interval(mins=>_ttl_minutes),auth.uid()
  ) RETURNING id INTO created_id;
  RETURN created_id;
END; $$;

REVOKE ALL ON FUNCTION public.platform_create_masked_voice_session(
  uuid,text,uuid,text,text,text,integer,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.platform_create_masked_voice_session(
  uuid,text,uuid,text,text,text,integer,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.platform_revoke_masked_voice_session(
  _tenant uuid, _session uuid
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_platform_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Platform administrator required';
  END IF;
  UPDATE public.masked_voice_sessions SET status='revoked'
  WHERE id=_session AND tenant_id=_tenant AND status='active';
  RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.platform_revoke_masked_voice_session(uuid,uuid)
  FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.platform_revoke_masked_voice_session(uuid,uuid)
  TO authenticated;

-- 20261011190000
-- Preserve multi-message Twilio reception transcripts atomically and idempotently.
-- Restrict receipt writes to service role after validating Twilio's signed callback.

CREATE TABLE IF NOT EXISTS public.twilio_reception_message_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.reception_sessions(id) ON DELETE CASCADE,
  provider_account_sid text NOT NULL CHECK(provider_account_sid ~ '^AC[a-fA-F0-9]{32}$'),
  provider_message_sid text NOT NULL CHECK(provider_message_sid ~ '^(SM|MM)[a-fA-F0-9]{32}$'),
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider_account_sid,provider_message_sid)
);
CREATE INDEX IF NOT EXISTS twilio_reception_message_receipts_session_idx
 ON public.twilio_reception_message_receipts(tenant_id,session_id,received_at DESC);
ALTER TABLE public.twilio_reception_message_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.twilio_reception_message_receipts FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.twilio_reception_message_receipts TO service_role;

CREATE OR REPLACE FUNCTION public.server_append_twilio_reception_message(
 _session uuid,_account_sid text,_message_sid text,_body text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 current_session public.reception_sessions%rowtype;
 receipt_id uuid;
BEGIN
 IF COALESCE(current_setting('request.jwt.claim.role',true),'') <> 'service_role' THEN
   RAISE EXCEPTION 'Service role required';
 END IF;
 IF _account_sid !~ '^AC[a-fA-F0-9]{32}$' OR
    _message_sid !~ '^(SM|MM)[a-fA-F0-9]{32}$' OR
    length(COALESCE(_body,'')) > 4096 THEN
   RAISE EXCEPTION 'Invalid reception message';
 END IF;
 SELECT * INTO current_session FROM public.reception_sessions
 WHERE id=_session AND provider='twilio' AND channel IN ('sms','whatsapp')
 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Reception session is unavailable'; END IF;

 INSERT INTO public.twilio_reception_message_receipts(
  tenant_id,session_id,provider_account_sid,provider_message_sid
 ) VALUES(
  current_session.tenant_id,_session,_account_sid,_message_sid
 ) ON CONFLICT(provider_account_sid,provider_message_sid) DO NOTHING
 RETURNING id INTO receipt_id;
 IF receipt_id IS NULL THEN RETURN false; END IF;

 UPDATE public.reception_sessions SET
  transcript=COALESCE(transcript,'[]'::jsonb) ||
   jsonb_build_array(jsonb_build_object(
     'direction','inbound',
     'body',COALESCE(_body,''),
     'messageSid',_message_sid,
     'at',now()
   )),
  intent='order',
  updated_at=now()
 WHERE id=_session AND tenant_id=current_session.tenant_id;
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.server_append_twilio_reception_message(
 uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.server_append_twilio_reception_message(
 uuid,text,text,text) TO service_role;

-- 20261218180000
-- A competing write may fail the unique index. The previous primary then survives.
create function public.connect_primary_guard() returns trigger language plpgsql
set search_path=public,pg_temp as $$
begin
 if tg_op='UPDATE' and
    (old.tenant_id,old.product_key,old.external_tenant_id,old.scope_kind,old.scope_id,old.phone_number_id)
    is distinct from
    (new.tenant_id,new.product_key,new.external_tenant_id,new.scope_kind,new.scope_id,new.phone_number_id)
 then raise exception 'Channel identity cannot be reassigned'; end if;
 if new.is_primary then
   update public.whatsapp_channels set is_primary=false
    where tenant_id=new.tenant_id and product_key=new.product_key
      and external_tenant_id is not distinct from new.external_tenant_id
      and scope_kind=new.scope_kind and scope_id is not distinct from new.scope_id
      and phone_number_id<>new.phone_number_id and is_primary;
 end if;
 return new;
end $$;
create trigger connect_primary_guard before insert or update on public.whatsapp_channels
for each row execute function public.connect_primary_guard();

-- Trusted inbound timestamps and sender-specific opt-outs cannot be asserted by an inbox client.
create table public.connect_permissions(
 channel_id uuid references public.whatsapp_channels on delete cascade,
 contact_id uuid references public.contacts on delete cascade,
 last_inbound timestamptz not null, stopped boolean not null default false, command_at timestamptz,
 primary key(channel_id,contact_id)
);
create table public.connect_template_grants(
 channel_id uuid references public.whatsapp_channels on delete cascade,
 contact_id uuid references public.contacts on delete cascade,
 template_name text, language text, purpose text not null, evidence_ref text not null,
 expires_at timestamptz not null, primary key(channel_id,contact_id,template_name,language)
);
create table public.connect_receipts(
 channel_id uuid references public.whatsapp_channels on delete cascade,
 provider_id text, delivery text not null, updated_at timestamptz not null default now(),
 primary key(channel_id,provider_id)
);
alter table public.messages add column connect_event_id uuid references public.communication_events on delete set null,
 add column connect_attempt uuid, add column connect_sender uuid;
create unique index connect_attempt_once on public.messages(connect_attempt) where connect_attempt is not null;
create unique index connect_event_once on public.messages(connect_event_id) where connect_event_id is not null;
create unique index connect_sender_receipt on public.messages(connect_sender,direction,wa_message_id)
 where connect_sender is not null and wa_message_id is not null;
-- Prevent a client from changing a recipient or forging a delivery record.
revoke insert,update,delete on public.messages,public.conversations from authenticated,anon;
revoke update on public.contacts from authenticated,anon;
grant update(display_name,locale,consent_marketing,updated_at) on public.contacts to authenticated;
alter table public.connect_permissions enable row level security;
alter table public.connect_template_grants enable row level security;
alter table public.connect_receipts enable row level security;
revoke all on public.connect_permissions,public.connect_template_grants,public.connect_receipts from public,anon,authenticated;
grant all on public.connect_permissions,public.connect_template_grants,public.connect_receipts to service_role;

create function public.connect_receive(p_channel uuid,p_tenant uuid,p_provider text,p_sender text,
 p_name text,p_kind text,p_body text,p_time timestamptz) returns void language plpgsql
set search_path=public,pg_temp as $$
declare
 ch public.whatsapp_channels%rowtype;
 cid uuid; thread uuid; cmd text; private_mode boolean; content text; received timestamptz;
begin
 select * into strict ch from public.whatsapp_channels
 where id=p_channel and tenant_id=p_tenant and inbound_enabled for share;
 if p_time is null or p_time>now()+interval '5 minutes' or nullif(p_provider,'') is null then
   raise exception 'Invalid provider envelope';
 end if;
 received:=least(now(),p_time);
 perform pg_advisory_xact_lock(hashtextextended(p_channel::text||':'||p_sender,0));
 if exists(select 1 from public.messages m join public.conversations c on c.id=m.conversation_id
   where m.tenant_id=p_tenant and c.channel_id=p_channel and m.direction='inbound' and m.wa_message_id=p_provider)
 then return; end if;
 private_mode:=ch.product_key='nafsi';
 if p_kind='text' and upper(trim(p_body)) in ('START','STOP','HELP') then cmd:=upper(trim(p_body)); end if;
 content:=case when not private_mode then p_body when cmd is null then '[redacted-unsupported-message]'
   else '[normalized-command:'||cmd||']' end;
 insert into public.contacts(tenant_id,wa_id,display_name)
 values(p_tenant,p_sender,case when not private_mode then p_name end)
 on conflict(tenant_id,wa_id) do update set updated_at=now() returning id into cid;
 insert into public.connect_permissions(channel_id,contact_id,last_inbound,stopped,command_at)
 values(p_channel,cid,received,coalesce(cmd='STOP',false),case when cmd in ('STOP','START') then received end)
 on conflict(channel_id,contact_id) do update set last_inbound=greatest(connect_permissions.last_inbound,received),
   stopped=case when excluded.command_at>coalesce(connect_permissions.command_at,'-infinity')
    or (excluded.command_at=connect_permissions.command_at and excluded.stopped)
    then excluded.stopped else connect_permissions.stopped end,
   command_at=greatest(connect_permissions.command_at,excluded.command_at);
 if cmd='STOP' then
   delete from public.connect_template_grants where channel_id=p_channel and contact_id=cid;
 end if;
 if private_mode and cmd in ('START','STOP') then
   update public.contacts set consent_marketing=(cmd='START') where id=cid and exists(
     select 1 from public.connect_permissions where channel_id=p_channel and contact_id=cid
     and command_at=received and stopped=(cmd='STOP'));
 end if;
 select id into thread from public.conversations where tenant_id=p_tenant and channel_id=p_channel
   and contact_id=cid and status='open' order by created_at desc limit 1 for update;
 if thread is null then
   insert into public.conversations(tenant_id,contact_id,channel_id,last_inbound_at,last_message_at)
    values(p_tenant,cid,p_channel,received,received) returning id into thread;
 else
   update public.conversations set last_inbound_at=greatest(last_inbound_at,received),
    last_message_at=greatest(last_message_at,received) where id=thread;
 end if;
 insert into public.messages(tenant_id,conversation_id,direction,msg_type,body,wa_message_id,status,connect_sender,created_at)
 values(p_tenant,thread,'inbound',p_kind,content,p_provider,'received',p_channel,received);
 if ch.ai_enabled and ch.external_tenant_id is not null and (not private_mode or cmd is not null)
    and not exists(select 1 from public.conversations where id=thread and assignee is not null) then
   insert into public.communication_events(tenant_id,product_key,external_tenant_id,scope_id,source_event_id,
     event_type,direction,recipient,message,metadata)
   values(p_tenant,ch.product_key,ch.external_tenant_id,coalesce(ch.scope_id,ch.external_tenant_id),p_provider,
     case when private_mode then 'command.received' else 'whatsapp.inbound' end,'connect_to_source',
     case when private_mode then jsonb_build_object('contactRef','wa-contact:'||cid)
       else jsonb_build_object('phone',p_sender,'name',p_name) end,
     case when private_mode then jsonb_build_object('kind','command','command',cmd)
       else jsonb_build_object('kind','inbound','type',p_kind,'body',content) end,
     jsonb_build_object('channelId',p_channel,'waMessageId',p_provider)||
       case when private_mode then '{}'::jsonb else jsonb_build_object('conversationId',thread) end);
 end if;
end $$;

create function public.connect_reserve(p_tenant uuid,p_channel uuid,p_thread uuid,p_to text,p_actor uuid,
 p_event uuid,p_attempt uuid,p_body text,p_template text,p_language text) returns uuid
language plpgsql set search_path=public,pg_temp as $$
declare ch public.whatsapp_channels%rowtype; c public.conversations%rowtype; mid uuid;
begin
 select * into strict ch from public.whatsapp_channels where tenant_id=p_tenant and id=p_channel
   and outbound_enabled and status='configured' for share;
 perform pg_advisory_xact_lock(hashtextextended(p_channel::text||':'||p_to,0));
 select * into strict c from public.conversations where tenant_id=p_tenant and id=p_thread
   and channel_id=p_channel and status='open' for update;
 if not exists(select 1 from public.contacts where id=c.contact_id and tenant_id=p_tenant and wa_id=p_to)
   or p_attempt is null then raise exception 'Invalid sender binding'; end if;
 if p_actor is not null then
   if p_event is not null or p_template is not null or not public.has_tenant_role(p_tenant,p_actor,
      array['owner','admin','agent']::public.app_role[]) or (c.assignee is not null and c.assignee<>p_actor)
   then raise exception 'Invalid agent'; end if;
 else
   if c.assignee is not null or not exists(select 1 from public.communication_events where id=p_event
    and direction='source_to_connect' and tenant_id=p_tenant and product_key=ch.product_key
    and external_tenant_id=ch.external_tenant_id and scope_id=coalesce(ch.scope_id,ch.external_tenant_id)
    and status='queued') then raise exception 'Invalid event'; end if;
 end if;
 if exists(select 1 from public.connect_permissions where channel_id=p_channel and contact_id=c.contact_id and stopped)
   then raise exception 'Opted out'; end if;
 if p_template is null then
   if not exists(select 1 from public.connect_permissions where channel_id=p_channel and contact_id=c.contact_id
     and last_inbound>now()-interval '24 hours' and last_inbound<=now()) then raise exception 'Window closed'; end if;
 elsif not exists(select 1 from public.connect_template_grants where channel_id=p_channel and contact_id=c.contact_id
   and template_name=p_template and language=p_language and expires_at>now() and length(trim(evidence_ref))>0
   and length(trim(purpose))>0) then raise exception 'Template or permission missing'; end if;
 insert into public.messages(tenant_id,conversation_id,direction,msg_type,body,status,sent_by,connect_event_id,connect_attempt,connect_sender)
 values(p_tenant,p_thread,'outbound',case when p_template is null then 'text' else 'template' end,
   p_body,'processing',p_actor,p_event,p_attempt,p_channel) returning id into mid;
 update public.communication_events set status='processing',attempts=attempts+1, updated_at=now() where id=p_event;
 update public.conversations set last_message_at=now() where id=p_thread;
 return mid;
end $$;

-- A receipt can arrive before the HTTP response. Serialize both paths on the same key.
create function public.connect_receipt(p_tenant uuid,p_channel uuid,p_provider text,p_status text,p_message uuid default null)
returns text language plpgsql set search_path=public,pg_temp as $$
declare effective text; eid uuid;
begin
 if p_status not in ('accepted','sent','delivered','read','failed') or nullif(p_provider,'') is null
   or not exists(select 1 from public.whatsapp_channels where tenant_id=p_tenant and id=p_channel)
 then raise exception 'Invalid receipt'; end if;
 insert into public.connect_receipts(channel_id,provider_id,delivery) values(p_channel,p_provider,p_status)
 on conflict(channel_id,provider_id) do update set updated_at=now(),
 delivery=case when array_position(array['accepted','sent','failed','delivered','read'],excluded.delivery)>
    array_position(array['accepted','sent','failed','delivered','read'],connect_receipts.delivery)
   then excluded.delivery else connect_receipts.delivery end returning delivery into effective;
 update public.messages m set status=effective,wa_message_id=p_provider where m.tenant_id=p_tenant and m.direction='outbound'
   and (m.connect_sender=p_channel or (m.connect_sender is null and exists(
    select 1 from public.conversations where id=m.conversation_id and channel_id=p_channel and tenant_id=p_tenant)))
   and ((p_message is null and m.wa_message_id=p_provider)
    or (m.id=p_message and (m.wa_message_id is null or m.wa_message_id=p_provider)))
 returning m.connect_event_id into eid;
 if p_message is not null and not found then raise exception 'Message binding mismatch'; end if;
 update public.communication_events set status=case when effective in ('delivered','read') then 'delivered'
    when effective='failed' then 'failed' else 'processing' end,
    metadata=metadata||jsonb_build_object('waMessageId',p_provider,'delivery',effective),
    updated_at=now() where id=eid and tenant_id=p_tenant;
 return effective;
end $$;

create function public.connect_claim(p_thread uuid,p_tenant uuid,p_release boolean) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null or not public.has_tenant_role(p_tenant,auth.uid(),array['owner','admin','agent']::public.app_role[])
 then raise exception 'Membership required'; end if;
 update public.conversations set assignee=case when not p_release then auth.uid() end
  where tenant_id=p_tenant and id=p_thread and status='open'
    and ((p_release and assignee=auth.uid()) or (not p_release and assignee is null));
 if not found then raise exception 'Assignment changed'; end if;
 insert into public.audit_log(tenant_id,actor,action,entity,entity_id)
 values(p_tenant,auth.uid(),case when p_release then 'thread.release' else 'thread.claim' end,'conversation',p_thread::text);
end $$;
revoke all on function public.connect_claim from public,anon;
grant execute on function public.connect_claim to authenticated;
revoke all on function public.connect_receive,public.connect_reserve,public.connect_receipt from public,anon,authenticated;
grant execute on function public.connect_receive,public.connect_reserve,public.connect_receipt to service_role;

-- 20261218181500
-- Credentials alone never grant a service. Use the Factory product key and external workspace together.
create function public.connect_authorised(p_tenant uuid,p_product text,p_external text,p_capability text)
returns boolean language sql stable set search_path=public,pg_temp as $$
 select exists(
   select 1 from public.tenant_services s
   join public.tenant_products p on p.tenant_id=s.tenant_id and p.status='active'
   join public.product_connections b on b.tenant_id=p.tenant_id and b.product_key=p.product_key
   where s.tenant_id=p_tenant and s.service_key='omniqora.connect'
    and (s.status='active' or (s.status='trial' and s.valid_until is not null))
    and s.valid_from<=now() and (s.valid_until is null or s.valid_until>now())
    and p.product_key=case p_product when 'unipathways' then 'unipathway'
      when 'motoresq' then 'all-road-aid' when 'epos' then 'dishbee' else p_product end
    and (p.product_key=p_product or b.metadata->>'connectProduct'=p_product)
    and b.external_tenant_id=p_external
    and b.status='connected' and b.last_verified_at is not null and b.last_verified_at<=now()
    and p_capability=any(b.capabilities)
 );
$$;
revoke all on function public.connect_authorised from public,anon,authenticated;
grant execute on function public.connect_authorised to service_role;

-- Authoritative count of reserved product sends. No monetary transactions.
create table public.connect_daily_usage(
 tenant_id uuid references public.tenants on delete cascade, product_key text,
 external_tenant_id text, usage_day date, attempts integer not null check(attempts>0),
 primary key(tenant_id,product_key,external_tenant_id,usage_day)
);
alter table public.connect_daily_usage enable row level security;
revoke all on public.connect_daily_usage from public,anon,authenticated;
grant all on public.connect_daily_usage to service_role;
create function public.connect_meter() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare ev public.communication_events%rowtype; ceiling integer;
begin
 if new.connect_event_id is null then return new; end if;
 select * into strict ev from public.communication_events where tenant_id=new.tenant_id and id=new.connect_event_id;
 if not public.connect_authorised(ev.tenant_id,ev.product_key,ev.external_tenant_id,'communication_event')
 then raise exception 'Inactive Connect product'; end if;
 select case when config->>'dailySendLimit' ~ '^[1-9][0-9]{0,5}$' then (config->>'dailySendLimit')::int end
 into ceiling from public.tenant_services where tenant_id=new.tenant_id and service_key='omniqora.connect';
 if ceiling is null then raise exception 'Missing daily allowance'; end if;
 insert into public.connect_daily_usage as d values(ev.tenant_id,ev.product_key,ev.external_tenant_id,(now() at time zone 'UTC')::date,1)
 on conflict(tenant_id,product_key,external_tenant_id,usage_day)
 do update set attempts=d.attempts+1 where d.attempts<ceiling;
 if not found then raise exception 'Daily allowance exhausted'; end if;
 return new;
end $$;
create trigger connect_meter before insert on public.messages for each row execute function public.connect_meter();

-- Lease identifiers are capabilities. They are never exposed through member queries.
create table public.connect_claims(
 event_id uuid primary key references public.communication_events on delete cascade,
 token uuid not null default gen_random_uuid(), consumer text not null,
 expires_at timestamptz not null
);
alter table public.connect_claims enable row level security;
revoke all on public.connect_claims from public, anon, authenticated;
grant all on public.connect_claims to service_role;

create function public.connect_consume(p_tenant uuid,p_product text,p_external text,p_scope text,
 p_consumer text,p_action text,p_event uuid,p_token uuid) returns jsonb
language plpgsql set search_path=public,pg_temp as $$
declare e public.communication_events%rowtype; lease public.connect_claims%rowtype;
begin
 if not public.connect_authorised(p_tenant,p_product,p_external,'connect.inbox') or p_product='nafsi' or p_action not in ('claim','ack','retry') or nullif(p_consumer,'') is null
 then raise exception 'Unsupported worker'; end if;
 if p_action='claim' then
   select ev.* into e from public.communication_events ev
    join public.whatsapp_channels ch on ch.id::text=ev.metadata->>'channelId'
     and ch.tenant_id=ev.tenant_id and ch.product_key=ev.product_key
     and ch.external_tenant_id=ev.external_tenant_id and coalesce(ch.scope_id,ch.external_tenant_id)=ev.scope_id
     and ch.ai_enabled and ch.inbound_enabled
    join public.conversations t on t.id::text=ev.metadata->>'conversationId' and t.channel_id=ch.id
     and t.tenant_id=ev.tenant_id and t.assignee is null and t.status='open'
    join public.connect_permissions cp on cp.channel_id=ch.id and cp.contact_id=t.contact_id and not cp.stopped
    left join public.connect_claims l on l.event_id=ev.id
    where ev.tenant_id=p_tenant and ev.product_key=p_product and ev.external_tenant_id=p_external
     and ev.scope_id=p_scope and ev.direction='connect_to_source' and ev.event_type='whatsapp.inbound'
     and ev.available_at<=now() and ev.created_at>now()-interval '24 hours'
     and (ev.status='queued' or (ev.status='processing' and l.expires_at<=now()))
    order by ev.created_at,ev.id limit 1 for update of ev,t skip locked;
   if not found then return null; end if;
   if e.attempts>=5 then
     update public.communication_events set status='failed',last_error='Lease attempts exhausted',updated_at=now() where id=e.id;
     delete from public.connect_claims where event_id=e.id;
     return null;
   end if;
   insert into public.connect_claims(event_id,consumer,expires_at)
    values(e.id,p_consumer,now()+interval '90 seconds')
    on conflict(event_id) do update set token=gen_random_uuid(),consumer=p_consumer,expires_at=excluded.expires_at
    returning * into lease;
   update public.communication_events set status='processing',claimed_at=now(),attempts=attempts+1,
    updated_at=now() where id=e.id;
   return jsonb_build_object('id',e.id,'lease',lease.token,'expiresAt',lease.expires_at,
    'conversation',e.metadata->>'conversationId','type',e.message->>'type','body',e.message->>'body');
 end if;
 select ev.* into e from public.communication_events ev join public.connect_claims l on ev.id=l.event_id
  where ev.id=p_event and ev.tenant_id=p_tenant and ev.product_key=p_product and ev.external_tenant_id=p_external
   and ev.scope_id=p_scope and ev.direction='connect_to_source' and ev.event_type='whatsapp.inbound'
   and ev.status='processing' and l.token=p_token and l.consumer=p_consumer and l.expires_at>now()
  for update of ev,l;
 if not found then raise exception 'Lease unavailable'; end if;
 delete from public.connect_claims where event_id=e.id;
 update public.communication_events set status=case when p_action='ack' then 'delivered'
   when attempts>=5 then 'failed' else 'queued' end,
   available_at=now()+interval '15 seconds'*power(2,attempts-1),
   last_error=case when p_action='retry' then 'Consumer requested retry' end,
   updated_at=now() where id=e.id returning * into e;
 return jsonb_build_object('id',e.id,'status',e.status);
end $$;
revoke all on function public.connect_consume from public,anon,authenticated;
grant execute on function public.connect_consume to service_role;

-- Aggregates expose no recipient, transcript, credential, or attempt identifier.
create function public.connect_usage(p_tenant uuid) returns table(
 product text,scope text,source text,activity text,state text,units bigint,oldest timestamptz)
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null or not public.has_tenant_role(p_tenant,auth.uid(),array['owner','admin']::public.app_role[])
 then raise exception 'Workspace administrator required'; end if;
 return query
 select ch.product_key,coalesce(ch.scope_id,ch.external_tenant_id), 'Meta'::text,m.direction,m.status,count(*),min(m.created_at)
 from public.messages m join public.whatsapp_channels ch on m.connect_sender=ch.id and m.tenant_id=ch.tenant_id
 where m.tenant_id=p_tenant and m.created_at>=now()-interval '30 days' group by 1,2,3,4,5
 union all
 select r.product_key,r.location_id::text,'Twilio'::text,r.channel,r.status,count(*),min(r.started_at)
 from public.reception_sessions r where r.tenant_id=p_tenant and r.provider='twilio'
 and r.started_at>=now()-interval '30 days' group by 1,2,3,4,5
 union all
 select e.product_key,e.scope_id,'Connect'::text,e.direction,e.status,count(*),min(e.created_at)
 from public.communication_events e where e.tenant_id=p_tenant and e.created_at>=now()-interval '30 days'
 group by 1,2,3,4,5 order by 1,2,3,4,5;
end $$;
revoke all on function public.connect_usage from public,anon;
grant execute on function public.connect_usage to authenticated;

-- 20261218183000
-- Only owners and admins have implicit all-number access. Membership removal cascades.
create table public.connect_staff_access(
 tenant_id uuid not null, user_id uuid not null, channel_id uuid not null references public.whatsapp_channels on delete cascade,
 primary key(tenant_id,user_id,channel_id),
 foreign key(tenant_id,user_id) references public.tenant_members(tenant_id,user_id) on delete cascade
);
alter table public.connect_staff_access enable row level security;
revoke all on public.connect_staff_access from public,anon,authenticated;
grant select on public.connect_staff_access to authenticated;
grant all on public.connect_staff_access to service_role;
create policy connect_access_admin on public.connect_staff_access for select to authenticated
 using(public.has_tenant_role(tenant_id,auth.uid(),array['owner','admin']::public.app_role[]));

create function public.connect_can_read(p_tenant uuid,p_channel uuid,p_actor uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select public.has_tenant_role(p_tenant,p_actor,array['owner','admin']::public.app_role[])
 or exists(select 1 from public.connect_staff_access a join public.whatsapp_channels w
  on w.id=a.channel_id and w.tenant_id=a.tenant_id
  where a.tenant_id=p_tenant and a.user_id=p_actor and a.channel_id=p_channel);
$$;
revoke all on function public.connect_can_read from public,anon;
grant execute on function public.connect_can_read to authenticated,service_role;

create function public.connect_set_access(p_tenant uuid,p_channel uuid,p_actor uuid,p_grant boolean)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null or not public.has_tenant_role(p_tenant,auth.uid(),array['owner','admin']::public.app_role[])
   or not exists(select 1 from public.whatsapp_channels where id=p_channel and tenant_id=p_tenant)
   or not public.is_tenant_member(p_tenant,p_actor) then raise exception 'Access denied'; end if;
 if p_grant then
   insert into public.connect_staff_access values(p_tenant,p_actor,p_channel) on conflict do nothing;
 else
   delete from public.connect_staff_access where tenant_id=p_tenant and user_id=p_actor and channel_id=p_channel;
 end if;
 insert into public.audit_log(tenant_id,actor,action,entity,entity_id,payload) values(p_tenant,auth.uid(),
   case when p_grant then 'sender.grant' else 'sender.revoke' end,'channel',p_channel::text,jsonb_build_object('member',p_actor));
end $$;
revoke all on function public.connect_set_access from public,anon;
grant execute on function public.connect_set_access to authenticated;

create policy connect_thread_boundary on public.conversations as restrictive for select to authenticated
 using(public.connect_can_read(tenant_id,channel_id,auth.uid()));
create policy connect_message_boundary on public.messages as restrictive for select to authenticated
 using(exists(select 1 from public.conversations c where c.id=messages.conversation_id and c.tenant_id=messages.tenant_id));
create policy connect_case_boundary on public.cases as restrictive for all to authenticated
 using(conversation_id is null or exists(select 1 from public.conversations c where c.id=cases.conversation_id and c.tenant_id=cases.tenant_id));
create policy connect_event_boundary on public.communication_events as restrictive for select to authenticated
 using(public.has_tenant_role(tenant_id,auth.uid(),array['owner','admin']::public.app_role[]));
-- Keep unrelated CRM contacts visible under the existing CRM policies.
create function public.connect_contact_visible(p_tenant uuid,p_contact uuid) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select public.is_tenant_member(p_tenant,auth.uid()) and (
  not exists(select 1 from public.conversations where tenant_id=p_tenant and contact_id=p_contact)
  or exists(select 1 from public.conversations where tenant_id=p_tenant and contact_id=p_contact
            and public.connect_can_read(p_tenant,channel_id,auth.uid())));
$$;
revoke all on function public.connect_contact_visible from public,anon;
grant execute on function public.connect_contact_visible to authenticated;
create policy connect_contact_boundary on public.contacts as restrictive for all to authenticated
 using(public.connect_contact_visible(tenant_id,id));

-- Enforce the same rule for service-role sends and security-definer assignment writes.
create function public.connect_staff_guard() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if tg_table_name='messages' then
   if new.sent_by is not null and new.direction='outbound' and not public.connect_can_read(new.tenant_id,new.connect_sender,new.sent_by)
   then raise exception 'Sender access required'; end if;
 elsif new.assignee is not null and not public.connect_can_read(new.tenant_id,new.channel_id,new.assignee)
 then raise exception 'Sender access required'; end if;
 return new;
end $$;
create trigger connect_staff_send before insert on public.messages for each row execute function public.connect_staff_guard();
create trigger connect_staff_claim before update of assignee on public.conversations for each row execute function public.connect_staff_guard();
create policy connect_twilio_boundary on public.reception_sessions as restrictive for select to authenticated
 using(provider<>'twilio' or public.has_tenant_role(tenant_id,auth.uid(),array['owner','admin']::public.app_role[]));

-- Revocation keeps the conversation in human hands until a supervisor releases it.
create or replace function public.connect_claim(p_thread uuid,p_tenant uuid,p_release boolean) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare supervisor boolean;
begin
 supervisor:=public.has_tenant_role(p_tenant,auth.uid(),array['owner','admin']::public.app_role[]);
 if auth.uid() is null or not public.has_tenant_role(p_tenant,auth.uid(),array['owner','admin','agent']::public.app_role[])
 then raise exception 'Membership required'; end if;
 update public.conversations set assignee=case when not p_release then auth.uid() end
  where tenant_id=p_tenant and id=p_thread and status='open' and public.connect_can_read(p_tenant,channel_id,auth.uid())
    and ((p_release and assignee=auth.uid()) or (not p_release and (assignee is null or (supervisor and assignee<>auth.uid()))));
 if not found then raise exception 'Assignment changed'; end if;
 insert into public.audit_log(tenant_id,actor,action,entity,entity_id)
 values(p_tenant,auth.uid(),case when p_release then 'thread.release' else 'thread.claim' end,'conversation',p_thread::text);
end $$;

-- 20261218184000
-- Additive Power BI pilot: existing tenant/entitlement authority remains canonical.
-- Provider tokens and PKCE verifiers are encrypted by the server, never client-readable.

create table public.bi_powerbi_connections (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  generation uuid not null,
  config_revision text not null check (config_revision ~ '^[0-9a-f]{64}$'),
  token_encrypted text check (length(token_encrypted) <= 100000),
  expires_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (tenant_id, user_id),
  check ((token_encrypted is null) = (expires_at is null))
);
create table public.bi_powerbi_oauth_states (
  state_hash text primary key check (state_hash ~ '^[0-9a-f]{64}$'),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  generation uuid not null,
  config_revision text not null check (config_revision ~ '^[0-9a-f]{64}$'),
  run_id uuid not null,
  verifier_encrypted text not null check (length(verifier_encrypted) <= 2000),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index bi_powerbi_oauth_expiry on public.bi_powerbi_oauth_states(expires_at);
create table public.bi_powerbi_runs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (action in ('connect','discover','investigate')),
  status text not null default 'running' check (status in ('running','completed','failed')),
  model_key text,
  request_hash text,
  query_hash text,
  provider_request_id text,
  error_code text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
alter table public.bi_powerbi_oauth_states add constraint bi_powerbi_oauth_run_fk foreign key (run_id) references public.bi_powerbi_runs(id) on delete cascade;
create index bi_powerbi_runs_rate on public.bi_powerbi_runs(tenant_id,user_id,created_at desc);

alter table public.bi_powerbi_connections enable row level security;
alter table public.bi_powerbi_connections force row level security;
alter table public.bi_powerbi_oauth_states enable row level security;
alter table public.bi_powerbi_oauth_states force row level security;
alter table public.bi_powerbi_runs enable row level security;
alter table public.bi_powerbi_runs force row level security;
revoke all on public.bi_powerbi_connections, public.bi_powerbi_oauth_states, public.bi_powerbi_runs from public, anon, authenticated;
grant all on public.bi_powerbi_connections, public.bi_powerbi_oauth_states, public.bi_powerbi_runs to service_role;
grant select on public.bi_powerbi_runs to authenticated;
-- Deliberately no authenticated policies on tokens or OAuth states.
create policy bi_powerbi_runs_own_read on public.bi_powerbi_runs for select to authenticated using (
  user_id = auth.uid()
  and exists (select 1 from public.tenant_members m where m.tenant_id = bi_powerbi_runs.tenant_id and m.user_id = auth.uid())
  and public.has_tenant_entitlement(tenant_id, 'omniqora.bi')
);

-- Atomic multi-instance limit; do not rely on an in-memory per-process counter.
create function public.bi_powerbi_reserve_run(_tenant uuid, _user uuid, _action text, _model text default null, _request_hash text default null)
returns uuid language plpgsql security invoker set search_path = public, pg_temp as $$
declare run_id uuid;
begin
  if _action not in ('connect','discover','investigate') then raise exception 'BI_INVALID_ACTION'; end if;
  perform pg_advisory_xact_lock(hashtextextended(_tenant::text || ':' || _user::text, 0));
  if (select count(*) from public.bi_powerbi_runs where tenant_id = _tenant and user_id = _user and created_at > clock_timestamp() - interval '1 minute') >= 20 then
    raise exception 'BI_RATE_LIMITED';
  end if;
  insert into public.bi_powerbi_runs(tenant_id,user_id,action,model_key,request_hash)
    values(_tenant,_user,_action,_model,_request_hash) returning id into run_id;
  return run_id;
end $$;
revoke all on function public.bi_powerbi_reserve_run(uuid,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.bi_powerbi_reserve_run(uuid,uuid,text,text,text) to service_role;
comment on table public.bi_powerbi_runs is 'Metadata only: no access tokens, raw queries, metric values, documents or AI prompts.';

-- 20261218184100
-- Keep stage, outcome, probability and the activity receipt in one transaction.
-- Invoker privileges preserve the existing CRM table RLS boundary.
CREATE OR REPLACE FUNCTION public.crm_move_opportunity(
  _tenant uuid, _opportunity uuid, _stage uuid, _expected_updated_at timestamptz
) RETURNS public.crm_opportunities
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  deal public.crm_opportunities;
  destination public.crm_pipeline_stages;
  previous_stage uuid;
  previous_status text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_write(_tenant, auth.uid()) THEN
    RAISE EXCEPTION 'CRM write access denied';
  END IF;
  IF NOT public.has_tenant_entitlement(_tenant, 'omniqora.crm') THEN
    RAISE EXCEPTION 'Omniqora CRM entitlement required';
  END IF;
  SELECT * INTO deal FROM public.crm_opportunities
    WHERE tenant_id = _tenant AND id = _opportunity FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CRM opportunity unavailable'; END IF;
  IF _expected_updated_at IS NULL OR deal.updated_at IS DISTINCT FROM _expected_updated_at THEN
    RAISE EXCEPTION 'This deal changed. Refresh and try again.';
  END IF;
  SELECT s.* INTO destination FROM public.crm_pipeline_stages s
    JOIN public.crm_pipelines p ON p.id = s.pipeline_id AND p.tenant_id = s.tenant_id
    WHERE s.tenant_id = _tenant AND s.id = _stage AND s.pipeline_id = deal.pipeline_id AND p.is_active;
  IF NOT FOUND THEN RAISE EXCEPTION 'CRM pipeline stage unavailable'; END IF;
  IF deal.stage_id = destination.id THEN RETURN deal; END IF;
  previous_stage := deal.stage_id;
  previous_status := deal.status;
  UPDATE public.crm_opportunities SET stage_id = destination.id,
    status = CASE WHEN destination.is_closed_won THEN 'won' WHEN destination.is_closed_lost THEN 'lost' ELSE 'open' END,
    probability_percent = CASE WHEN destination.is_closed_won THEN 100 WHEN destination.is_closed_lost THEN 0 ELSE destination.probability_percent END
    WHERE tenant_id = _tenant AND id = _opportunity RETURNING * INTO deal;
  INSERT INTO public.crm_activities(tenant_id, activity_type, summary, person_id, company_id,
    opportunity_id, actor_user_id, source_product_key, metadata)
  VALUES(_tenant, 'opportunity_event', 'Deal moved to ' || destination.name, deal.person_id, deal.company_id,
    deal.id, auth.uid(), 'omniqora', jsonb_build_object('fromStageId', previous_stage,
      'toStageId', destination.id, 'fromStatus', previous_status, 'status', deal.status));
  RETURN deal;
END;
$$;
REVOKE ALL ON FUNCTION public.crm_move_opportunity(uuid,uuid,uuid,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crm_move_opportunity(uuid,uuid,uuid,timestamptz) TO authenticated;

-- 20261218184200
CREATE OR REPLACE FUNCTION public.crm_convert_lead(
 _tenant uuid, _lead uuid, _stage uuid, _expected_updated_at timestamptz,
 _amount numeric DEFAULT NULL, _currency text DEFAULT NULL
) RETURNS public.crm_opportunities
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE lead public.crm_leads; stage public.crm_pipeline_stages; deal public.crm_opportunities;
BEGIN
 IF auth.uid() IS NULL OR NOT public.can_write(_tenant,auth.uid()) THEN RAISE EXCEPTION 'CRM write access denied'; END IF;
 IF NOT public.has_tenant_entitlement(_tenant,'omniqora.crm') THEN RAISE EXCEPTION 'Omniqora CRM entitlement required'; END IF;
 SELECT * INTO lead FROM public.crm_leads WHERE tenant_id=_tenant AND id=_lead FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CRM lead unavailable'; END IF;
 -- The locked lead is the idempotency record. Retries return its existing deal.
 IF lead.converted_opportunity_id IS NOT NULL THEN
  SELECT * INTO deal FROM public.crm_opportunities WHERE tenant_id=_tenant AND id=lead.converted_opportunity_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Converted deal unavailable'; END IF;
  RETURN deal;
 END IF;
 IF _expected_updated_at IS NULL OR lead.updated_at IS DISTINCT FROM _expected_updated_at THEN RAISE EXCEPTION 'This lead changed. Refresh and try again.'; END IF;
 IF lead.status NOT IN ('new','working','qualified') THEN RAISE EXCEPTION 'Only active leads can be converted'; END IF;
 IF _amount IS NOT NULL AND (_amount < 0 OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount >= 10000000000000000) THEN RAISE EXCEPTION 'Invalid deal value'; END IF;
 IF (_currency IS NOT NULL AND _currency !~ '^[A-Z]{3}$') OR (_amount IS NOT NULL AND _currency IS NULL) THEN RAISE EXCEPTION 'Deal currency required'; END IF;
 SELECT s.* INTO stage FROM public.crm_pipeline_stages s JOIN public.crm_pipelines p ON p.id=s.pipeline_id AND p.tenant_id=s.tenant_id
 WHERE s.tenant_id=_tenant AND s.id=_stage AND p.is_active AND NOT s.is_closed_won AND NOT s.is_closed_lost;
 IF NOT FOUND THEN RAISE EXCEPTION 'Open pipeline stage required'; END IF;
 IF lead.person_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.crm_people WHERE tenant_id=_tenant AND id=lead.person_id) THEN RAISE EXCEPTION 'CRM linked person unavailable'; END IF;
 IF lead.company_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.crm_companies WHERE tenant_id=_tenant AND id=lead.company_id) THEN RAISE EXCEPTION 'CRM linked company unavailable'; END IF;
 INSERT INTO public.crm_opportunities(tenant_id,pipeline_id,stage_id,person_id,company_id,title,amount,currency,
 probability_percent,status,owner_user_id,source_product_key,metadata)
 VALUES(_tenant,stage.pipeline_id,stage.id,lead.person_id,lead.company_id,lead.title,_amount,_currency,
 stage.probability_percent,'open',lead.owner_user_id,lead.source_product_key,jsonb_build_object('sourceLeadId',lead.id)) RETURNING * INTO deal;
 UPDATE public.crm_leads SET status='converted',converted_opportunity_id=deal.id WHERE tenant_id=_tenant AND id=_lead;
 INSERT INTO public.crm_activities(tenant_id,activity_type,summary,lead_id,opportunity_id,person_id,company_id,actor_user_id,metadata)
 VALUES(_tenant,'lead_event','Lead converted to deal',lead.id,deal.id,lead.person_id,lead.company_id,auth.uid(),jsonb_build_object('previousStatus',lead.status,'pipelineId',stage.pipeline_id));
 RETURN deal;
END; $$;
REVOKE ALL ON FUNCTION public.crm_convert_lead(uuid,uuid,uuid,timestamptz,numeric,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.crm_convert_lead(uuid,uuid,uuid,timestamptz,numeric,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.crm_complete_deal_followup(_tenant uuid,_task uuid,_expected_updated_at timestamptz)
RETURNS public.crm_tasks LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE task public.crm_tasks; deal public.crm_opportunities;
BEGIN
 IF auth.uid() IS NULL OR NOT public.can_write(_tenant,auth.uid()) THEN RAISE EXCEPTION 'CRM write access denied'; END IF;
 IF NOT public.has_tenant_entitlement(_tenant,'omniqora.crm') THEN RAISE EXCEPTION 'Omniqora CRM entitlement required'; END IF;
 SELECT * INTO task FROM public.crm_tasks WHERE tenant_id=_tenant AND id=_task FOR UPDATE;
 IF NOT FOUND OR task.related_type IS DISTINCT FROM 'opportunity' THEN RAISE EXCEPTION 'Deal follow-up unavailable'; END IF;
 SELECT * INTO deal FROM public.crm_opportunities WHERE tenant_id=_tenant AND id::text=task.related_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'CRM opportunity unavailable'; END IF;
 IF task.status='completed' THEN RETURN task; END IF;
 IF _expected_updated_at IS NULL OR task.updated_at IS DISTINCT FROM _expected_updated_at THEN RAISE EXCEPTION 'This follow-up changed. Refresh and try again.'; END IF;
 IF task.status NOT IN ('open','in_progress') THEN RAISE EXCEPTION 'Only active follow-ups can be completed'; END IF;
 UPDATE public.crm_tasks SET status='completed' WHERE tenant_id=_tenant AND id=_task RETURNING * INTO task;
 INSERT INTO public.crm_activities(tenant_id,activity_type,summary,opportunity_id,person_id,company_id,actor_user_id,metadata)
 VALUES(_tenant,'task','Follow-up completed: '||task.title,deal.id,deal.person_id,deal.company_id,auth.uid(),jsonb_build_object('taskId',task.id,'status','completed'));
 RETURN task;
END; $$;
REVOKE ALL ON FUNCTION public.crm_complete_deal_followup(uuid,uuid,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.crm_complete_deal_followup(uuid,uuid,timestamptz) TO authenticated;

-- 20261218184300
CREATE OR REPLACE FUNCTION public.crm_edit_deal(
 _tenant uuid,_deal uuid,_expected_updated_at timestamptz,_title text,_amount numeric,_currency text,_expected_close_at timestamptz
) RETURNS public.crm_opportunities LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE previous public.crm_opportunities; saved public.crm_opportunities;
BEGIN
 IF auth.uid() IS NULL OR NOT public.can_write(_tenant,auth.uid()) THEN RAISE EXCEPTION 'CRM write access denied'; END IF;
 IF NOT public.has_tenant_entitlement(_tenant,'omniqora.crm') THEN RAISE EXCEPTION 'Omniqora CRM entitlement required'; END IF;
 SELECT * INTO previous FROM public.crm_opportunities WHERE tenant_id=_tenant AND id=_deal FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CRM opportunity unavailable'; END IF;
 IF _expected_updated_at IS NULL OR previous.updated_at IS DISTINCT FROM _expected_updated_at THEN RAISE EXCEPTION 'This deal changed. Refresh and try again.'; END IF;
 IF _title IS NULL OR length(btrim(_title)) NOT BETWEEN 1 AND 240 THEN RAISE EXCEPTION 'Deal title required (maximum 240 characters)'; END IF;
 IF _amount IS NOT NULL AND (_amount<0 OR _amount::text IN ('NaN','Infinity','-Infinity') OR _amount>=10000000000000000) THEN RAISE EXCEPTION 'Invalid deal value'; END IF;
 IF _currency IS NOT NULL AND _currency !~ '^[A-Z]{3}$' OR _amount IS NOT NULL AND _currency IS NULL THEN RAISE EXCEPTION 'Deal currency required'; END IF;
 IF _expected_close_at IS NOT NULL AND NOT isfinite(_expected_close_at) THEN RAISE EXCEPTION 'Invalid close date'; END IF;
 IF ROW(previous.title,previous.amount,previous.currency,previous.expected_close_at) IS NOT DISTINCT FROM ROW(btrim(_title),_amount,_currency,_expected_close_at) THEN RETURN previous; END IF;
 UPDATE public.crm_opportunities SET title=btrim(_title),amount=_amount,currency=_currency,expected_close_at=_expected_close_at
 WHERE tenant_id=_tenant AND id=_deal RETURNING * INTO saved;
 INSERT INTO public.crm_activities(tenant_id,activity_type,summary,opportunity_id,person_id,company_id,actor_user_id,metadata)
 VALUES(_tenant,'opportunity_event','Deal details updated',saved.id,saved.person_id,saved.company_id,auth.uid(),jsonb_build_object(
 'before',jsonb_build_object('title',previous.title,'amount',previous.amount,'currency',previous.currency,'expectedCloseAt',previous.expected_close_at),
 'after',jsonb_build_object('title',saved.title,'amount',saved.amount,'currency',saved.currency,'expectedCloseAt',saved.expected_close_at)));
 RETURN saved;
END; $$;
REVOKE ALL ON FUNCTION public.crm_edit_deal(uuid,uuid,timestamptz,text,numeric,text,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.crm_edit_deal(uuid,uuid,timestamptz,text,numeric,text,timestamptz) TO authenticated;

-- 20261218184400
CREATE OR REPLACE FUNCTION public.crm_log_deal_activity(_tenant uuid,_deal uuid,_request uuid,_kind text,_summary text)
RETURNS public.crm_activities LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE deal public.crm_opportunities; receipt public.crm_activities;
BEGIN
 IF auth.uid() IS NULL OR NOT public.can_write(_tenant,auth.uid()) THEN RAISE EXCEPTION 'CRM write access denied'; END IF;
 IF NOT public.has_tenant_entitlement(_tenant,'omniqora.crm') THEN RAISE EXCEPTION 'Omniqora CRM entitlement required'; END IF;
 IF _request IS NULL OR _kind IS NULL OR _kind NOT IN ('note','call','meeting') THEN RAISE EXCEPTION 'Invalid activity request'; END IF;
 IF _summary IS NULL OR length(btrim(_summary)) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Activity text required (maximum 4000 characters)'; END IF;
 SELECT * INTO deal FROM public.crm_opportunities WHERE tenant_id=_tenant AND id=_deal FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CRM opportunity unavailable'; END IF;
 SELECT * INTO receipt FROM public.crm_activities WHERE tenant_id=_tenant AND source_product_key='omniqora-deal-log' AND external_ref=_request::text;
 IF FOUND THEN
  IF receipt.opportunity_id IS DISTINCT FROM _deal OR receipt.actor_user_id IS DISTINCT FROM auth.uid()
   OR receipt.activity_type IS DISTINCT FROM _kind OR receipt.summary IS DISTINCT FROM btrim(_summary) THEN
    RAISE EXCEPTION 'Activity request already used with different details';
  END IF;
  RETURN receipt;
 END IF;
 IF deal.person_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.crm_people WHERE id=deal.person_id AND tenant_id=_tenant) THEN RAISE EXCEPTION 'CRM linked person unavailable'; END IF;
 IF deal.company_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.crm_companies WHERE id=deal.company_id AND tenant_id=_tenant) THEN RAISE EXCEPTION 'CRM linked company unavailable'; END IF;
 INSERT INTO public.crm_activities(tenant_id,activity_type,summary,opportunity_id,person_id,company_id,actor_user_id,source_product_key,external_ref,metadata)
 VALUES(_tenant,_kind,btrim(_summary),deal.id,deal.person_id,deal.company_id,auth.uid(),'omniqora-deal-log',_request::text,'{"capture":"manual"}') RETURNING * INTO receipt;
 RETURN receipt;
END; $$;
REVOKE ALL ON FUNCTION public.crm_log_deal_activity(uuid,uuid,uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.crm_log_deal_activity(uuid,uuid,uuid,text,text) TO authenticated;

-- 20261218184500
CREATE OR REPLACE FUNCTION public.crm_edit_deal_followup(_tenant uuid,_task uuid,_expected_updated_at timestamptz,_title text,_due_at timestamptz,_priority text)
RETURNS public.crm_tasks LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE task public.crm_tasks; previous public.crm_tasks; deal public.crm_opportunities;
BEGIN
 IF auth.uid() IS NULL OR NOT public.can_write(_tenant,auth.uid()) THEN RAISE EXCEPTION 'CRM write access denied'; END IF;
 IF NOT public.has_tenant_entitlement(_tenant,'omniqora.crm') THEN RAISE EXCEPTION 'Omniqora CRM entitlement required'; END IF;
 SELECT * INTO task FROM public.crm_tasks WHERE tenant_id=_tenant AND id=_task FOR UPDATE;
 IF NOT FOUND OR task.related_type IS DISTINCT FROM 'opportunity' THEN RAISE EXCEPTION 'Deal follow-up unavailable'; END IF;
 SELECT * INTO deal FROM public.crm_opportunities WHERE tenant_id=_tenant AND id::text=task.related_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'CRM opportunity unavailable'; END IF;
 IF _expected_updated_at IS NULL OR task.updated_at IS DISTINCT FROM _expected_updated_at THEN RAISE EXCEPTION 'This follow-up changed. Refresh and try again.'; END IF;
 IF task.status NOT IN ('open','in_progress') THEN RAISE EXCEPTION 'Only active follow-ups can be edited'; END IF;
 IF _title IS NULL OR length(btrim(_title)) NOT BETWEEN 1 AND 240 THEN RAISE EXCEPTION 'Follow-up title required (maximum 240 characters)'; END IF;
 IF _priority IS NULL OR _priority NOT IN ('low','normal','high','urgent') THEN RAISE EXCEPTION 'Invalid priority'; END IF;
 IF _due_at IS NOT NULL AND NOT isfinite(_due_at) THEN RAISE EXCEPTION 'Invalid due date'; END IF;
 IF ROW(task.title,task.due_at,task.priority) IS NOT DISTINCT FROM ROW(btrim(_title),_due_at,_priority) THEN RETURN task; END IF;
 previous:=task;
 UPDATE public.crm_tasks SET title=btrim(_title),due_at=_due_at,priority=_priority WHERE tenant_id=_tenant AND id=_task RETURNING * INTO task;
 INSERT INTO public.crm_activities(tenant_id,activity_type,summary,opportunity_id,person_id,company_id,actor_user_id,metadata)
 VALUES(_tenant,'task','Follow-up updated: '||task.title,deal.id,deal.person_id,deal.company_id,auth.uid(),jsonb_build_object('taskId',task.id,
 'before',jsonb_build_object('title',previous.title,'dueAt',previous.due_at,'priority',previous.priority),
 'after',jsonb_build_object('title',task.title,'dueAt',task.due_at,'priority',task.priority)));
 RETURN task;
END; $$;
REVOKE ALL ON FUNCTION public.crm_edit_deal_followup(uuid,uuid,timestamptz,text,timestamptz,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.crm_edit_deal_followup(uuid,uuid,timestamptz,text,timestamptz,text) TO authenticated;

-- 20261218200500
-- Register missing Connect identities without provisioning or changing existing plans.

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
