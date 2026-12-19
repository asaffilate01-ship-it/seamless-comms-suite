# Practice recurring work and reminders

The supported worker is a server-side command. It has no public route or default schedule. The historical #10 workflow expects tenant_products.id, which does not exist on this platform. Use tenant_id and product_key together. The user interface lives at /app/practice and /practice-portal.

## Before commissioning

Confirm the target schema contains Practice Delivery and run_scoped_practice_batch. The hosted 0005 upgrade does not install Practice Delivery. Keep this worker disabled until those dependencies have a reviewed hosted upgrade, role checks and a verified tenant assignment. Never replay the full historical database directory on the hosted project.

Provide SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY through a trusted server secret manager only. Set PRACTICE_TENANT_ID and PRACTICE_PRODUCT_KEY from the approved assignment. PRACTICE_BATCH_LIMIT defaults to 10 and accepts 1–100 per queue. Each worker must use one fixed scope. Only set PRACTICE_WORKER_ENABLED to true following operator approval.

## Invocation and recovery

Run `node scripts/practice-batch.mjs REQUEST_UUID` on the worker host. Use a new UUID for each planned batch. Keep the scope, limit and UUID unchanged when retrying after a timeout. A successful retry returns the recorded counts. A different limit for the same request fails. A new request may advance another overdue period. Both queues share a single SQL transaction. The reminder queue emits internal platform events only. External delivery requires separate consent, configuration and approval.

Disable the worker to stop new runs. Retain receipts and generated work for audit. Verify in a disposable database with `node verification/control-plane/practice-delivery.test.mjs`.

## 19 December tracked migration review

Candidate: drizzle/migrations/0009_practice_delivery.sql. Hosted read-only inspection on 19 December found tracked 0000–0002 only, no Practice tables or worker and no Practice service catalogue rows; 0003–0008 require separate commissioning. The candidate rejects a partial or existing Practice baseline and does not replay unrelated v3 sources. It adds the prerequisite core and portal-user tables, optional Practice catalogue entries, workspace and scoped worker. No tenant assignments, default-enabled service mappings, provider bindings, scheduler or outbound activity are created. Legacy global workers are deliberately omitted.

The supported product mappings are Omniqora, Omniqora Accounts and TaxCenda. Tenant-wide entitlements alone cannot authorise a different product. Active tenant/product, a matching catalogue mapping, and a currently valid Practice Delivery entitlement are required; this does not grant any entitlement. Restrictive policies check current scope; composite references protect tenant/product/client parent links. The worker locks assignment/entitlement/mapping rows and records each request's counts in the same transaction. UTC date and due offsets are explicit; date arithmetic preserves rolling monthly/quarterly/annual clamp semantics (31 Jan to 29 Feb in a leap year; subsequent periods start from that date). Each eligible recurring row advances at most one period per request. Counts describe periods processed, not necessarily newly inserted engagements. Keep the request UUID, product, tenant and limit unchanged on uncertain completion; expired/revoked scope blocks even a retry. Distinct concurrent requests may skip a locked row and require a new request later.

The hosted PGlite rehearsal calls verification/practice-hosted.test.mjs. Real multi-session locking must additionally be verified on disposable PostgreSQL; PGlite uses one connection. Provider signature/submission verification, portal-file storage/download lifecycle (the current download path looks for storagePath in document metadata, while upload stores it in version metadata), hosted privileges/advisors, and owner approval remain separate release gates. No production SQL or Lovable agent changes were made.

A separate real PostgreSQL 16 CI job uses only a disposable loopback database to test actual concurrent transactions: same-key wait/commit, distinct-key SKIP LOCKED, rollback takeover, reminder deduplication and exact engagement counts. No external database URL is accepted. Manual engagements retain their nullable period dates; conflicting retries with different dates are refused.

## Lifecycle commissioning candidate — 0011

0011 is a forward-only migration, not a production activation. It removes the legacy anonymous growth RPC grant and adds active-product checks for active shared portal membership writes (unrelated products do not need a Practice entitlement). Practice upload commits use a service-role-only atomic RPC; the authenticated server verifies access and bytes, uploads to a **pre-provisioned private** `practice-client-documents` bucket (5 MB maximum, PDF/PNG/JPEG/CSV), then records the version, request link, response and audit in one SQL transaction. The bucket is never automatically created. On an ambiguous commit, retry the same document UUID and reconcile private orphan objects manually; do not delete an object referenced by a committed version. Signed URLs expire in 60 seconds, only after request and link reads succeed as the current user; version metadata and canonical scoped storage reference must match.

Staff can accept/reject submitted records or waive open requests via the controlled review RPC; direct request UPDATE/DELETE is revoked for ordinary authenticated users. An expected status prevents concurrent stale decisions. Signature and authority terminal states require a configured provider, matching provider reference, valid transition and scoped evidence for signed/accepted outcomes. They do not verify an external signature themselves. The trusted connector must authenticate callback origin, prove provider binding and persist the evidence with subject type `practice_signature_request` or `practice_submission` and the exact row ID before invoking the service-only RPC. No connectors, bucket provisioning, external signatures, filings, tenant onboarding or reminders are activated by this migration.

Before republication: apply the tracked migration with an approved backup; provision and confirm bucket privacy and storage policy; test genuine owner/contributor/viewer/agent sessions and storage upload/download/revocation; verify provider-specific signed callbacks in a sandbox. Keep external sends disabled. Review orphan objects operationally with read-only inventory before any explicit cleanup.
