# Vardelyx integration and release review

1 January 2027 · Engineering review. No customer activation, staff tracking or external message delivery.

## What connects

| Area | Working path | Remaining boundary |
|---|---|---|
| Omniqora identity | Memory-only Supabase login, tenant selection and active aegis-command product. Role policies apply on the server. | Validate the deployed Auth provider, expiry, MFA and revocation separately. |
| Roster and attendance | Eligibility reference, protected assignments, activation, clock-in, welfare and clock-out on existing Aegis tables. | No background monitoring, payroll approval or automatic licence decisions. |
| Patrol evidence | Encrypted outbox, retry-safe server receipts, optional single-use checkpoints and independent review. | No offline login. Location and time are device claims. Never use a queued event as an alert. |
| Operations | Mobile shift-first navigation, desktop sidebar, exception links and task search. A supervisor can reassign open jobs with an audited reason. Technicians start and complete work with evidence. Recurrence creates the next job. | Use the full register for historical reviews. Reassignment is intentionally limited to open work. |
| Handover | Site-scoped source references populate an editable draft. An authorised outgoing person offers it. Only the named eligible recipient can return or acknowledge it. | Reconcile unsent evidence before reliance. The draft uses deterministic rules and does not contact a model. |
| Control room | Independent Vardelyx panel under Omniqora Aegis reads vx_control_snapshot through authenticated middleware and invoker RLS. Six aggregate counters exclude coordinates, pay and narrative. Records links open the protected phase workspaces. | Both apps need the same backend and tenant. Set VITE_VARDELYX_URL on the Omniqora build and VITE_OMNIQORA_URL on this build to approved HTTPS origins. They require separate sign-in. |
| Costing | Admin-only revisioned GBP hourly rates per operation. Analysis shows completed attendance hours, rated totals, balance, missing rates and jobs completed by deadline. Unrated work stays out of money totals. | Planning only. Reconcile contracts, breaks, overtime, tax and authorisation before any accounting export. No Stripe charges or payroll writes. |
| Intelligence and dispatch | Existing Aegis agents, permissions and provider gates are preserved. Four draft use cases remain governed by Omniqora. | No external LLM, MCP write tool, emergency dispatch, WhatsApp, autonomous employment decisions or client distribution is enabled. These need service-specific evidence, consent and approvals. |

## Shift review and accounting files

The source requires PostgreSQL 15 or later and migration `20270101101500_vardelyx_timesheets.sql` before the new client is used. Rehearse in isolation. Roll back the client first if required. Keep all rate locks, decisions, batch reservations and history intact. No provider, payment run or production tenant is enabled by this change.

1. After clock-out, an owner or administrator completes the shift in Roster. Under Analysis, save an hourly cost and client rate. Planning figures are gross elapsed estimates before breaks.
2. In Review & export, select the site, confirm the clock pair and enter unpaid minutes explicitly. This first version applies the same break deduction to both rates. If the contract differs, hold the shift for separate handling. The database uses elapsed whole seconds, rejects nonpositive net time and attendance exceeding 24 hours, and rounds each GBP amount once per shift to the nearest penny.
3. The reviewer must be an owner or administrator distinct from the officer, rate author and submitter. Check the time, rates, contract and net amounts, then record a reason. A return preserves the prior review and requires a new rate revision, even if only the break changes. Approval permanently locks this shift. Handle any later correction through a separate authorised reconciliation process. No automated reversals are provided.
4. Use the UTC clock-in dates and site to choose up to 100 unbatched approvals for one stream. Confirm the summary. Each approved shift can be reserved once per stream. Concurrent requests cannot create a second reservation. After an interrupted request reload the history before retrying. History covers all sites and dates in the tenant.
5. Download from the web workspace. The native app can review and prepare batches. File download is web-only. The payroll review CSV carries an officer ID and labour amount. The billing review CSV carries a site ID and client amount. Both include timestamps, time quantities and stable reconciliation IDs. No names, notes, GPS or opposite-side prices are exported. Treat the files as confidential. Deduplicate any downstream import by stream and timesheet ID. A reprint is the same reservation. It is not proof of payment, invoicing or import.
6. Before commercial use, reconcile overtime, minimum time units, breaks, taxes, contractual rates and correction procedures. Map IDs and agree secure transfer, retention and duplicate handling with the chosen provider. No vendor API is called.

### What the checks establish

**Records → Check connections** validates the six-counter response and attempts tenant-filtered financial reads on demand. It does not probe external destinations, test SSO, or obtain hardware assurance. Check the named tenant in both applications independently. Records pages use the exact server timestamp and event ID to handle ties. Refresh latest to include newer arrivals. The field history and rate history no longer count towards the original 1,000-row workspace guard. Other loaded collections including operations and shifts still have that pilot limit. The review register also stops at 1,000 sheets or batches. Use the default 1,000-row API limit in the rehearsal. Operation, attendance, current rate, timesheet and batch reads check exact counts and reject partial responses. Lower caps could still truncate other lists. Paginate those remaining collections before a large deployment.

### Design choices

[TrackTik](https://www.trackforce.com/products/tracktik/business-administration/) informed the separation of completed attendance, costing and financial approval. [Connecteam](https://connecteam.com/industries/security-app/) informed the officer-first mobile workflow. [MaintainX](https://www.getmaintainx.com/) informed the maintenance queue and completion KPIs. Existing Aegis and Vardelyx sources govern permissions and records. This is a workflow comparison, with no claim of vendor parity. A separate workforce directory, second authentication store, automated disciplinary scoring and continuous location capture would duplicate existing controls or create unnecessary exposure.

## Reproduce in isolation

Use a disposable checkout with Node 24 and the repository dependencies installed. Use an isolated database only. The new migrations are ordered patrol, integrity, control, then timesheets. Provision pgcrypto in a trusted schema before enrolment. Apply the source migration chain before switching clients. Never put production keys into a fixture build.

From the repository root in a disposable checkout, install test-only tooling without saving it to the product manifest. For the SQL adapter test, point POSTGREST at a local PostgREST 13 executable. A private empty cluster is initialised on loopback, with temporary random test credentials. No existing database URL is read.

```sh
npm install --no-save --package-lock=false --legacy-peer-deps embedded-postgres@17.5.0-beta.15 pg@8 playwright-core@1.56.1
(cd apps/vardelyx && npm ci && VITE_SUPABASE_URL=https://fixture.invalid VITE_SUPABASE_PUBLISHABLE_KEY=test-public npm run native)
(cd apps/vardelyx/integrity && npm ci && npm test)
node --test apps/vardelyx/*.test.mjs verification/aegis/*.test.mjs
node --test verification/aegis/integrity.database.mjs verification/aegis/patrol.database.mjs verification/aegis/timesheets.database.mjs
POSTGREST=/path/to/postgrest node verification/aegis/patrol.concurrent.mjs
CHROMIUM=/path/to/chromium node verification/aegis/patrol.browser.mjs
```

The targeted fixtures supply synthetic product, membership and identity tables and use actual Aegis and Vardelyx schemas. The browser intercepts Auth and REST requests. The separate API suite uses local PostgREST with synthetic signed sessions. Run the full repository security, migration, build and type checks separately before hosting.

## Native projects

Run npm run native in apps/vardelyx. This builds local assets, scaffolds the two platforms if missing, applies the native bridges and runs Capacitor sync. The generated folders are ignored. Review and preserve any external signing configuration before regeneration. The proposed application ID is uk.co.itechlounge.vardelyx. Confirm ownership before distribution. Use Android SDK 36, JDK 21 and Gradle 8.14.3, then run ./gradlew :app:assembleDebug from android. Open ios/App/App.xcodeproj on macOS with Xcode and an authorised signing team. Configure NFC tag reading and App Attest entitlements. Android and iOS use foreground location and NDEF text readers. Web NFC writing is limited to compatible browser sessions. Haptics confirm a local write only. The application never asks for background location. VITE_ENABLE_FOREGROUND_SHARING is off by default. Leave it unset for this review.

## Native integrity verifier

The private Node 24 service in integrity listens on loopback. Place it behind an approved HTTPS reverse proxy with rate limits, short timeouts, no request-body logging, no credential logging and restricted egress. Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and the server-only SUPABASE_SERVICE_ROLE_KEY via a secret manager. The verifier accepts the two local Capacitor origins and verifies the Auth user. Configure VITE_INTEGRITY_URL on the app as the verifier origin. Never put service credentials into the client. No verifier is provisioned by merging the source.

- Android uses [Play Integrity standard requests](https://developer.android.com/google/play/integrity/standard) bound to the account, tenant, device, nonce and local credential. Set VITE_PLAY_PROJECT on the app. The verifier needs a linked Cloud project, authorised Google application default credentials, PLAY_CERT_SHA256_BASE64URL and a positive PLAY_MIN_BUILD. Require a recognised licensed Play build, matching package and signing digest, and both device and strong integrity verdicts. Configure Play to supply the required labels. A sideloaded debug APK cannot establish this result.
- iOS uses [Apple App Attest](https://developer.apple.com/documentation/devicecheck/validating-apps-that-connect-to-your-server) and [node-app-attest](https://github.com/uebelack/node-app-attest). Configure APPLE_TEAM_ID. The verifier rejects development attestations. Initial registration stores the public key. Further checks require a valid assertion with a strictly higher counter. A lost installation requires revocation and new enrolment.
- Enrol the device, verify it from My shift, then have a different administrator check identity and approval. Only the server verifier can consume a two-minute challenge. Receipts record a verification within the 12 hours before the claimed sample. This records device history, not per-scan sensor attestation. Browser-only credentials remain supported and are labelled separately. A native check does not itself authorise access. Do not use this mixed policy for a hardware-only contract.

## Release and rollback

Complete DEVICE-ACCEPTANCE.md. Verify independent sign-off, worker privacy and retention, full migration compatibility, real service configuration and incident escalation before using staff data. To pause, stop new pilot enrolments and capture, reconcile pending evidence on the original profile and retain an isolated database backup. Avoid dropping receipt tables, deleting profiles or restoring unsigned flows. A database rollback and production deployment require separate approval.
