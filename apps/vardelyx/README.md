# Vardelyx | Security and facilities operations

Standalone Vite client. Deploy this directory as its own HTTPS origin. It uses Omniqora Auth, PostgREST, the existing tenant directory and the active `aegis-command` entitlement. The working brand has no implied trademark clearance, SIA endorsement or ACS status.

## Start a private pilot

1. Use a disposable Omniqora database and apply migrations in order through `20261231233000_vardelyx.sql`. Keep production activation separate. The migration installs tables, RLS, scoped functions and triggers. It creates no customer, membership or entitlement.
2. Configure the existing tenant with an owner, an agent and an active Aegis product using your authorised provisioning process. Use synthetic records only for rehearsal.
3. In this directory run `npm ci` on Node 24. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (public key only) and `VITE_OMNIQORA_URL` (HTTPS origin). Run `npm run dev` or `npm run build` and serve dist. Never expose a service-role key. Sessions are memory only. Records opens protected Omniqora pages with their own sign-in.
4. As admin create and activate a site. Register points by surveyed coordinates. Download each new QR or write its NFC text record before dismissing the one-time value. Disable lost tags. Select a tenant member, enter a manual eligibility reference and expiry covering the shift and activate it. Use local browser time. Protected assignments remain admin only.
5. As that member clock in, check welfare, scan, log an incident and clock out. Verify that the supervisor sees the same engagement, that post-shift position submissions fail and that another organisation cannot see it. Raise an asset service job, complete with evidence and inspect its successor.
6. Run `node --test sensors.test.mjs`. From repository root with root dependencies installed run `node --test verification/aegis/*.test.mjs`, `node verification/aegis/operations.database.mjs` and `npm run test:security`. The database suite uses disposable PGlite. No real deployments or hardware are exercised.

## Recovery map

The integrated source on main already contains the original phases. Preserve these modules and their existing RLS policies.

| Phase | Authority in Omniqora |
|---|---|
| 1 | Factory product and tenant readiness, src/modules/aegis/functions.ts |
| 2 | Sites, engagements and incidents, aegis_operations |
| 3 | Attendance, welfare and manual observations, aegis_field_events |
| 4 | Visitor approval and equipment/key custody, CustodyPanel |
| 5 | Inspections and report findings, ReportsPanel |
| 6 | Corrective actions and verification, CorrectivePanel |
| 7 | Named recipient shift acknowledgements, HandoversPanel |

The dashboard uses phases 1–3 directly and links to 4–7 through Records. Immoviq Phase 7's SLA and service scheduling logic was ported from the supplied starter. Emergency, urgent, normal and low jobs receive 4, 24, 72 and 168 hours respectively. Completion creates the next dated job for recurring maintenance. Asset references and spaces are text, not a full asset, parking or floor-plan inventory.

## Operational limits

- Human eligibility checks only. Service and venue are classifications. No live licence checks, dog health or handling records, CCTV streams, dispatch guarantee or government accreditation. Review site-specific protection and vetting before use.
- Positions are foreground only, every minute when enabled. Dashboard polls every 15 seconds and shows the latest 250 fixes. A stale or absent fix cannot indicate safety. Do not use as emergency dispatch or lone-worker protection. Limit each returned dataset to under 1,000 records for this pilot. Review pagination before scale.
- The server checks freshness, role, open shift, distance plus reported uncertainty, tag digest and checkpoint status. QR and NFC secrets are static and copyable. Client coordinates and sensor modality are assertions. Only vx_fixes is evidence of a server match. Manual notes cannot establish this. Use managed device attestation and dynamic tags for higher assurance.
- Prior to staff trials, agree a lawful purpose, review worker notices and monitoring impact, set a retention/deletion schedule for precise locations, test revocation, backups and recovery. No automated purge is installed. Physically test camera, tag writing, permission denial, indoor accuracy, background suspension and network loss. No offline queuing.
- Release gates include MFA integration, per-organisation onboarding and billing, independent access review, supervision and customer acceptance. To withdraw a pilot stop the static client and suspend its tenant product through an authorised owner. This also suspends that tenant's Aegis access. Preserve evidence and restore a tested backup in isolation before any database rollback.
