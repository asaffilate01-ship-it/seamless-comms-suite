# Operations database rehearsal

These are review candidates outside the migration ledger. Do not run the candidate files in a hosted SQL editor. The app release does not install them.

Run `node verification/operations/rehearsal.mjs` from a disposable checkout with Node 24 and `@electric-sql/pglite@0.6.4` installed (`npm install --no-save --package-lock=false --ignore-scripts @electric-sql/pglite@0.6.4` in the disposable checkout). No credentials or database URLs are used.

The test creates synthetic parent relations and authorisation functions, replays the actual tracked 0031 dispatch baseline and exercises the candidate tables and functions in a transaction. It tests role denial, tenant and product isolation, driver and vehicle eligibility, failed reservation rollback, repeat assignment, reused order references, vendor splits and cost, time, account and venue filters. It executes the original order function only inside that fixture. All candidate changes are rolled back. No network calls are made by the rehearsal.

## Provenance and limits

Table definitions are selected from the October source migrations. They cover stops, commerce, booking, inventory, loyalty, payments, carrier quotes, billing plans, subscriptions and routing proposals. Existing objects cause the script to stop. As in 0031 the review user ID is a UUID without an auth schema dependency. Browser access is revoked. The assignment and quote procedures are intentionally ungranted. Provider seeds, service entitlements, real driver accounts and customer records are excluded.

This does not reproduce the entire hosted schema or a physical device, test simultaneous database sessions, prove end-to-end RLS on real JWTs, verify a customer handover, book a courier or transfer funds. The order fixture tests identical sequential retries only. Before a managed forward migration, reconcile every tenant-scoped foreign key, authorise narrow reads and writes, test order conflicts and concurrent reservations, add lifecycle release and audit events, check the actual service catalogue, rehearse restore and run hosted acceptance. Preserve the existing restricted browser grants on 0031 tables.

## Source files

- `supabase/migrations/20261002113000_geo_dispatch_tracking_v2.sql`
- `supabase/migrations/20261002130000_commerce_marketplace_v2.sql`
- `supabase/migrations/20261003195500_delivery_broker.sql`
- `supabase/migrations/20261003234500_omniqora_40day_reconciliation.sql`
- `supabase/migrations/20261004130000_route_proposals_agent_track_v5.sql`
