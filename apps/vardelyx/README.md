# Vardelyx | Security and facilities operations

Standalone Vite client with Capacitor Android and iOS projects. See [the integration and verification guide](INTEGRATION.md). Deploy this directory as its own HTTPS origin. It uses Omniqora Auth, PostgREST, the existing tenant directory and the active `aegis-command` entitlement. The working brand has no implied trademark clearance, SIA endorsement or ACS status.

## Start a private pilot

1. Use a disposable Omniqora database and apply migrations in order through `20270101101500_vardelyx_timesheets.sql` with pgcrypto available in a trusted schema. Keep production activation separate. The migration installs tables, RLS, scoped functions and triggers. It creates no customer, membership or entitlement.
2. Configure the existing tenant with an owner, an agent and an active Aegis product using your authorised provisioning process. Use synthetic records only for rehearsal.
3. In this directory run `npm ci` on Node 24. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (public key only) and `VITE_OMNIQORA_URL` (HTTPS origin). Run `npm run dev` or `npm run build` and serve dist. Never expose a service-role key. Sessions are memory only. Records opens protected Omniqora pages with their own sign-in.
4. As admin create and activate a site. Register points by surveyed coordinates. Download each new QR or write its NFC text record before dismissing the one-time value. Disable lost tags. Select a tenant member, enter a manual eligibility reference and expiry covering the shift and activate it. Use local browser time. Protected assignments remain admin only.
5. As that member register this browser under My shift. Have another tenant administrator verify and approve it in Patrol log. Clock in online, check welfare, scan, log an incident and clock out. Verify that the supervisor sees the same engagement, that post-shift position submissions fail and that another organisation cannot see it. Raise an asset service job, complete with evidence and inspect its successor.
6. Run `node --test sensors.test.mjs`. From repository root with root dependencies installed run `node --test verification/aegis/*.test.mjs`, `node verification/aegis/operations.database.mjs` and `npm run test:security`. The database suite uses disposable PGlite. No real deployments or hardware are exercised.

## Supervisor checks and finance

Open **Records → Check connections** for a read-only check of the current tenant’s Omniqora data and financial registers. The field log loads 50 events at a time. Open attendance comes from the roster joined to the assigned officer’s clock events, independently of the size of the log.

Finish the shift in Roster after clock-out. Set the rates in **Analysis → Costs & rates**, then select **Review & export** to submit unpaid minutes and request an independent decision. Check the [review procedure and limits](INTEGRATION.md#shift-review-and-accounting-files) before preparing files. Only synthetic evaluation has been performed.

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

## Patrol recording and recovery

**Before losing coverage**, sign in on the dedicated HTTPS origin, select the tenant, enrol and obtain independent approval, then clock in online. Keep the authorised shift open. QR decoding loads with the application. A network loss stops optional sharing and leaves the last known active personal shift in memory. GPS, QR plus GPS and NFC plus GPS checks use the same outbox online and offline. Attendance, incidents, welfare, job changes and continuous location are never queued. After a cold restart, connect and authenticate as the same officer in the same workspace and browser profile. There is no offline sign-in or service worker caching personnel records.

**Local storage.** The browser uses IndexedDB per API, tenant and user, a non-exportable AES-256-GCM key, fresh 96-bit IVs and authenticated scope and request ID. Timestamps for queue management, opaque IDs, retry state and errors remain readable locally. A second non-exportable key authenticates the exact submission bytes with HMAC-SHA-256. The server delivers the shared secret once over TLS at enrolment and holds its copy in the private schema until revocation. Disable body logging, restrict database owner and backup access, protect the origin from script injection and use managed, locked profiles. This verifies possession of a browser credential. It cannot attest hardware, prove who operated it or prevent a compromised origin from using its keys. Storage eviction, profile deletion or device loss can destroy unsynced evidence. Do not share profiles. Test support for Web Crypto, IndexedDB CryptoKey persistence, Web Locks, AbortSignal timeout and composition, precise location and the required scan method.

**Receipts.** A committed local write is pending. The visible app retries on connectivity, visibility and a ten-second timer, using a 15-second request timeout and per-record backoff up to five minutes. Retry sync retries held items too. The browser coordinates tabs with Web Locks and removes an item only on a matching ID, content fingerprint and terminal receipt, including a recorded rejection. Server refusal and corrupt data remain held. Protect that profile and escalate. A replacement device cannot resubmit an old device’s evidence. A lost registration response may leave an orphan pending device for the supervisor to revoke.

**Server decisions.** The migration adds scoped devices and receipts, private keys and token digests, and restricted RPCs. The server locks the assignment during verification, checks active entitlement, actor, approval, assignment, attendance boundaries, site, checkpoint, method, tag, GPS accuracy and distance including uncertainty. Payload replay returns the existing receipt subject to current access. A different body under the same request ID fails. Separate IDs at the same point within three seconds of a valid sample receive a repeat rejection. New signed matches create one Aegis observation. Manual events remain operator-reported. Delayed and rejected scans never enter live fixes, and review never backdates Aegis.

| Pilot default | Handling |
|---|---|
| Fresh GPS, no more than 50 m uncertainty | Sample must fit inside the surveyed perimeter with the full uncertainty included. |
| Reported offline, more than 45 seconds old, or delivered after shift closure | Valid in-shift evidence goes to independent review. Client time and connectivity are assertions. |
| More than 24 hours old, over five seconds in the future or outside attendance | Reject. Rejected receipts omit coordinates. |
| Single-use QR or NFC | A supervisor can permanently convert an individual point. Each pass is valid for ten minutes by claimed capture time and consumed once, atomically. Multiple issued codes can coexist. A copied code could be submitted first. Reconcile pending static scans before conversion. |
| Oversight | Patrol log shows the latest 250 receipts and outstanding reviews. Admins see device history and can confirm or dispute delayed evidence once with a reason. A disconnected queue is visible only on its device. |

For rollback, stop captures and reconcile receipts before changing software. Preserve the client origin and database while queues exist. Revocation destroys the server credential and prevents further submission. Never downgrade to unsigned evidence to recover a queue.

### Synthetic verification

From the repository root use Node 24 with the root PGlite dependency and Playwright Core available. The browser test intercepts requests, simulates Auth and the REST transport, and runs actual migrations and RPCs on disposable PGlite. Use a clean local build without real environment settings. Example for a disposable checkout with a local Chromium executable follows.

```sh
npm install --no-save --package-lock=false --ignore-scripts playwright-core@1.56.1
(cd apps/vardelyx && npm ci && VITE_SUPABASE_URL=https://fixture.invalid VITE_SUPABASE_PUBLISHABLE_KEY=test-public npm run build)
node --test apps/vardelyx/sensors.test.mjs
node verification/aegis/patrol.database.mjs
CHROMIUM=/usr/bin/chromium node verification/aegis/patrol.browser.mjs
```

The targeted fixture provides synthetic Auth, catalogue and tenant tables. Use the wider repository checks above as a separate gate. PGlite serialises transactions. Run the separate PostgreSQL concurrency suite described in the integration guide and test actual Auth expiry in isolation before rollout. Complete [physical-device acceptance](DEVICE-ACCEPTANCE.md) with synthetic assignments.

## Operational limits

- Human eligibility checks only. Service and venue are classifications. No live licence checks, dog health or handling records, CCTV streams, dispatch guarantee or government accreditation. Review site-specific protection and vetting before use.
- Foreground sharing is disabled by default. If separately authorised and explicitly enabled it is foreground only, every minute. Dashboard polls every 15 seconds and shows the latest 250 fixes. A stale or absent fix cannot indicate safety. Do not use as emergency dispatch or lone-worker protection. Limit each returned dataset to under 1,000 records for this pilot. Review pagination before scale.
- Static QR and NFC values remain copyable until conversion. Sensor modality and location are client assertions. Signed patrol evidence lives in vx_patrol_receipts. Legacy unsigned checkpoint records remain separately labelled and cannot be created through vx_record for enrolled officers or converted points. The legacy path remains available for unenrolled officers at unconverted points. Optional foreground positions still use vx_fixes.
- Prior to staff trials, agree a lawful purpose, review worker notices and monitoring impact, set a retention/deletion schedule for precise locations, test revocation, backups and recovery. Physically test camera, tag writing, permission denial, indoor accuracy, background suspension and network loss. No automatic retention purge is performed for the outbox or server receipts.
- Release gates include MFA integration, per-organisation onboarding and billing, independent access review, supervision and customer acceptance. To withdraw a pilot stop the static client and suspend its tenant product through an authorised owner. This also suspends that tenant's Aegis access. Preserve evidence and restore a tested backup in isolation before any database rollback.
