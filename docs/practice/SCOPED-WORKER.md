# Practice recurring work and reminders

The supported worker is a server-side command. It has no public route or default schedule. The historical #10 workflow expects tenant_products.id, which does not exist on this platform. Use tenant_id and product_key together. The user interface lives at /app/practice and /practice-portal.

## Before commissioning

Confirm the target schema contains Practice Delivery and run_scoped_practice_batch. The hosted 0005 upgrade does not install Practice Delivery. Keep this worker disabled until those dependencies have a reviewed hosted upgrade, role checks and a verified tenant assignment. Never replay the full historical database directory on the hosted project.

Provide SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY through a trusted server secret manager only. Set PRACTICE_TENANT_ID and PRACTICE_PRODUCT_KEY from the approved assignment. PRACTICE_BATCH_LIMIT defaults to 10 and accepts 1–100 per queue. Each worker must use one fixed scope. Only set PRACTICE_WORKER_ENABLED to true following operator approval.

## Invocation and recovery

Run `node scripts/practice-batch.mjs REQUEST_UUID` on the worker host. Use a new UUID for each planned batch. Keep the scope, limit and UUID unchanged when retrying after a timeout. A successful retry returns the recorded counts. A different limit for the same request fails. A new request may advance another overdue period. Both queues share a single SQL transaction. The reminder queue emits internal platform events only. External delivery requires separate consent, configuration and approval.

Disable the worker to stop new runs. Retain receipts and generated work for audit. Verify in a disposable database with `node verification/control-plane/practice-delivery.test.mjs`.
