-- Private rehearsal records only. No client grants or channel activation.
create table public.whatsapp_pilot_state (
 tenant_id uuid primary key references public.tenants(id),
 revision integer not null check (revision > 0),
 state jsonb not null check (jsonb_typeof(state)='object' and octet_length(state::text) < 262144),
 changed_by uuid not null
);
alter table public.whatsapp_pilot_state enable row level security;
revoke all on public.whatsapp_pilot_state from public, anon, authenticated;
grant select,insert,update on public.whatsapp_pilot_state to service_role;
