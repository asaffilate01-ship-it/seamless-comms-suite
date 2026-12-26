# WhatsApp pilot · five applications

Open /app/whatsapp in Omniqora as owner or administrator and choose Open test workspace. The app also accepts ?pilot=mealdeck, epos, unipathways, fastremit or motoresq to select a test brand. This parameter grants no rights. The existing connected inbox and sender controls are separate.

The MealDeck operations inbox, Café 1 store settings, UniPathway admissions inbox, MoneyBridge platform page and MotoResQ connections card run a local product check followed by a credential-free GET on the Omniqora Connect events route with only the wa-test product key. No business payload can be supplied. A fixed vector runs in a fresh journal using the source SDK and service-v1 handler. There are no provider calls. A pass says nothing about live account ownership, order placement, delivery, settlements or dispatch. A failed check must not be retried as a POST.

The owner-only Sites tracker is separate. It is linked for reference and never imported into customer tenants. The GitHub console defaults to temporary data. For shared storage after database review, install the additive whatsapp_pilot_state migration and configure OQ_WA_PILOT_STORAGE on the server. Only the literal true enables shared test storage. Require MFA, preserve prior records and disable that setting to revert to temporary mode. This setting never enables real operations.

Use node --import tsx --test verification/control-plane/whatsapp-pilot-bridge.test.ts and bun run test:whatsapp-services. Run each site's tests/omniqora-whatsapp.test.mjs with Node 24. Check the real site origin and network policy separately after deployment. Keep service workers, provider callbacks, consent, approved senders and payment approvals under the existing release checklist in whatsapp-service-desk.md. No automatic switches from test mode.

## Cross-repository checks

With trusted local checkouts and their dependencies installed, put pixel-perfect-71, cafe1-connect-dash, ascent-education-cloud, screen-shot-magic-526 and all-road-aid under one parent directory. From the Omniqora repository, run `OQ_WHATSAPP_SOURCE_ROOT=/path/to/parent node --import tsx --test verification/control-plane/whatsapp-services.test.ts`. Use an isolated development environment with no production credentials. The optional tests execute code from these local checkouts. They do not download repositories or contact providers. Missing modules or a changed source contract fail the run.

The source tests join MealDeck’s basket confirmation, Café 1’s public order policy, UniPathway’s signed admissions parser, MoneyBridge’s support-only rules and MotoResQ’s intake guard to the service handler and disposable PostgreSQL journal. Test doubles hold the order, trial, message and payment operations. No callback ownership changes.

The console records failed connection checks separately from the 104 local policy cases. A failed probe blocks the QA task. Rerun the brand suite and review the result before explicitly completing QA. The server replays positive connection results when shared storage is enabled. Test results never grant live authority.

## Lovable Cloud

Omniqora uses the tracked Drizzle migration 0035_whatsapp_rehearsal_storage after 0034_motoresq_workspace. It combines the service journal and pilot state schemas in one transaction. The separate dated Supabase migrations are for the standalone replay path only. Never install both paths on one database. Reconcile any pre-existing objects before proceeding. No product database changes are required for this test workspace.

Check the project, recent recovery point, Drizzle history, connect_authorised signature and tenant ownership first. Apply through the managed migration runner. Confirm both tables are empty with row security, no client grants, no service deletion grants and a service-only append function. Check signed MFA owner and administrator access, refusal of a viewer, a different tenant and a stale revision, then read back a synthetic change from a second session. Shared writes require OQ_WA_PILOT_STORAGE=true on the server. To pause storage, unset it and retain the tables. Keep all live delivery flags off throughout. This migration creates no sender, token, connection, membership or provider permission.

MoneyBridge uses the exact https://fastremit.co.uk browser origin for its fixed test vector. The previous domain, www aliases, financial actions, credentialed requests and external chat links remain excluded. A demo page is not evidence of a staff login.
