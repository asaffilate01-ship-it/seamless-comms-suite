# Private WhatsApp test workers

Run from Omniqora with Node 24 and the five trusted checkouts described in [the pilot guide](whatsapp-pilot-bridge.md). The broker runs each product’s server module from workers/omniqora-whatsapp.server.mjs against service-v1. Keep the five product checkouts and dependencies available locally. No product application is granted an Omniqora access token.

    OQ_WHATSAPP_SOURCE_ROOT=/path/to/checkouts node --import tsx --test workers/whatsapp-broker.test.mjs
    OQ_WHATSAPP_SOURCE_ROOT=/path/to/checkouts node --import tsx workers/run-whatsapp-workers.mjs

The command starts one isolated session per brand. Product policy runs in the source module. Omniqora derives each intent, validates the review, tests duplicate confirmation and processes the source STOP claim. The service journal and credentials for that exercise are isolated. The synthetic payment_verified stage is a simulated receipt, never permission for fulfilment. MoneyBridge has no quote or checkout.

## Private hosted journal

Use --journal only on the trusted coordinator. Configure OQ_WORKER_TEST_ACCESS in the server secret manager for private Sites access. The Site must remain owner-only. Register a unique P-256 verification key per product in the Site’s OQ_TEST_WORKER_KEYS environment entry, with an expiry. Store each corresponding base64 PKCS8 test signing key in the coordinator’s restricted secret manager under OQ_WORKER_TEST_ followed by the uppercase product code. Never give Site access to a product, supply secrets on a command line, or put the spool inside source control. For short-lived rehearsals use in-memory keys and dispose of them after authenticated readback.

Use OQ_WORKER_TEST_SPOOL for a private directory specific to a single run. It holds only product, opaque UUID, mode and stage names. Retry from the same directory after uncertainty. A fresh directory represents a separate run. The receiver rejects a wrong key, product, timestamp, stage order, extra fields or reused ID for another product. Its historical receipts are separate from tenant or customer data. Retain evidence and expire worker credentials after use.

## Production boundary

The integration does not register a webhook, run a live scheduler or attach to customer databases. Production events are rejected. A separate source consumer and deployment approval are required before handling real records. Do not enable any live worker gates during these tests. The GitHub application’s multi-tenant PostgreSQL journal and MFA storage migrations are separate from the private test journal. Check the project identity and backup, migration history, scoped grants and membership before installing them. No client-facing database grants are needed for the new journal. Roll back by stopping the test consumer and retiring its keys, preserving existing receipts.
