-- Forward-only candidate for a tracked migration. Rehearse first; apply once.
-- Follows PR #298: the server now writes channels and reads their credentials
-- with the service role after its own role checks, so the browser needs neither.
-- Removes every right visitors and signed-in users hold on the WhatsApp channel
-- table and its status view, then gives signed-in users read access to the
-- non-secret columns only: the ones the app lists (channelSelect in
-- src/lib/whatsapp.functions.ts), tenant_id, created_at, and the status view.
-- access_token, verify_token and app_secret are readable by the service role only.
-- Row-level security, both policies, the service role, the trigger and every row
-- are untouched. It stops if the table or view differ from what was read beforehand.
DO $$
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.whatsapp_channels'::regclass) THEN
    RAISE EXCEPTION 'WhatsApp channel row-level security is off';
  END IF;
  IF (SELECT string_agg(attname::text,',' ORDER BY attname) FROM pg_attribute
      WHERE attrelid='public.whatsapp_channels'::regclass AND attnum>0 AND NOT attisdropped)
     IS DISTINCT FROM 'access_token,ai_enabled,app_secret,created_at,display_phone,external_tenant_id,human_handoff_enabled,id,inbound_enabled,is_primary,label,outbound_enabled,phone_number_id,product_key,scope_id,scope_kind,status,tenant_id,updated_at,verify_token,waba_id'
     OR (SELECT string_agg(attname::text,',' ORDER BY attname) FROM pg_attribute
      WHERE attrelid='public.whatsapp_channel_status'::regclass AND attnum>0 AND NOT attisdropped)
     IS DISTINCT FROM 'ai_enabled,display_phone,external_tenant_id,human_handoff_enabled,id,inbound_enabled,is_primary,label,outbound_enabled,product_key,scope_id,scope_kind,status,tenant_id,updated_at'
     OR (SELECT reloptions::text FROM pg_class WHERE oid='public.whatsapp_channel_status'::regclass)
     IS DISTINCT FROM '{security_invoker=true}' THEN
    RAISE EXCEPTION 'Check WhatsApp channel hosted baseline';
  END IF;
END $$;

REVOKE ALL ON public.whatsapp_channels FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.whatsapp_channel_status FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, label, product_key, external_tenant_id, scope_kind, scope_id, is_primary, ai_enabled,
  human_handoff_enabled, inbound_enabled, outbound_enabled, display_phone, phone_number_id, waba_id,
  status, updated_at, tenant_id, created_at) ON public.whatsapp_channels TO authenticated;
GRANT SELECT ON public.whatsapp_channel_status TO authenticated;

DO $$
BEGIN
  IF has_column_privilege('authenticated','public.whatsapp_channels','access_token','select')
     OR has_column_privilege('authenticated','public.whatsapp_channels','verify_token','select')
     OR has_column_privilege('authenticated','public.whatsapp_channels','app_secret','select')
     OR has_table_privilege('authenticated','public.whatsapp_channels','insert,update,delete,truncate')
     OR has_any_column_privilege('authenticated','public.whatsapp_channels','insert,update')
     OR has_any_column_privilege('anon','public.whatsapp_channels','select,insert,update')
     OR has_table_privilege('anon','public.whatsapp_channel_status','select')
     OR NOT has_table_privilege('service_role','public.whatsapp_channels','select,insert,update,delete') THEN
    RAISE EXCEPTION 'WhatsApp channel privileges did not narrow as intended';
  END IF;
END $$;
