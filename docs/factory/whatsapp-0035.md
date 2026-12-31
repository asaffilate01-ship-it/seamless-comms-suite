# Omniqora WhatsApp storage through GitHub

This change prepares private rehearsal storage only. It does not deploy a product, configure Meta, add staff, enable storage in the application or allow live traffic.

## Before running

Use the Omniqora repository and its protected production environment. Limit deployments to reviewed main commits with an authorised reviewer. Keep the existing application settings OQ_WA_SERVICES_ENABLED and OQ_WA_PILOT_STORAGE false. Keep all source workers paused.

Use only an authorised, time-limited PostgreSQL migration connection for this project if the hosting operator supplies one and permits external Drizzle migrations. Store it privately as LOVABLE_DB_MIGRATION_URL in the environment. Never paste it into workflow inputs, a PR, a browser bundle, a log or chat. Remove temporary access afterwards. A service key, API token, or general Supabase workflow does not substitute for that connection.

The runner accepts the direct database host for mqbmbzsadypjzirbfhja or a Supabase session pooler with that project suffix on the user. It requires database postgres on port 5432, verified TLS, percent-encoded credentials and no query options except optional sslmode=verify-full. Use a supported trusted certificate chain. Stop if no authorised endpoint is available. Keep the tracked migration pending with the managed runner in that case.

## Operator procedure

1. Review the pull request and confirm the PostgreSQL rehearsal passes. Pull requests receive only the disposable fixture. After merge, use Actions → WhatsApp storage 0035 → Run workflow on main. Choose check. A successful run must include the storage job. A skipped job provides no database evidence.
2. Require the exact 0000–0034 hashes and times, the correct disabled MotoResQ workspace and no conflicting objects. The check runs read-only. An already installed result verifies empty storage and grants. Do not reapply or delete existing data.
3. Confirm a current restorable recovery point for this project and pause competing schema work. With database approval, launch a new run on the same reviewed main commit, choose apply, confirm the recovery point and enter APPLY-OMNIQORA-0035. Never use the dated Supabase deployment workflow for this Drizzle installation.
4. The installer locks the ledger, rechecks the baseline and uses the existing Drizzle migrator. It verifies one additional ledger entry, both empty RLS tables, the expected service grants, client denial and the disabled MotoResQ connection before committing. Start another check to verify the committed state. Record the commit and Actions run privately.
5. A failed precondition or postcondition aborts the transaction. On connection loss, run check first to resolve whether it committed. Never edit the ledger manually or drop the tables to retry. If a later release needs to pause shared writes, keep OQ_WA_PILOT_STORAGE false and retain records.

## Remaining acceptance

- Leave MotoResQ owner assignment pending. After a verified owner or administrator with MFA is approved, test tenant isolation, viewer denial, stale updates and two-session readback separately. The storage runner cannot grant membership.
- MotoResQ PR 141 sends only a confirmed staff handover receipt. Verify the separate held intake package, mobile_intake_turns and reserve_mobile_turn in MotoResQ. Use its sole verified WhatsApp receiver. Keep MOTORESQ_WHATSAPP_AI_INTAKE and MOTORESQ_OQ_REVIEW_ENABLED off. Reconcile the matched bridge secret, approved project and service identity, sender, WABA and recovery-uk scope privately. Do not infer live readiness from an isolated test.
- The existing 0008 Connect predicate limits MealDeck to communication_event. The 0035 service append also requires whatsapp.service. A successful simulated MealDeck service test cannot authorise hosted service traffic. Resolve this in a separately reviewed scoped policy change before onboarding. Preserve the merchant and existing app history.
- Keep Café 1 and UniPathway on their existing Business apps pending coexistence. MoneyBridge stays support-only with transactions in its authenticated site or app. SkillFinch, Kindelo UK and Dulcis remain catalogue rehearsals.
