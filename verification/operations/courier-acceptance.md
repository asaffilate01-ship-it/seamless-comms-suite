# Courier sandbox acceptance

Keep external provider accounts disabled until the broker schema, service-role procedures, tenant entitlements and provider sandbox have been verified. Migration 0042 installs broker storage, server-only procedures and a planned own-fleet catalogue option. It creates no accounts, credentials or tenant grants.

## Server binding

Choose a unique prefix such as OQ_COURIER_PILOT. Set the account credential handle to OQ_COURIER_PILOT_TOKEN. Store its value only in the server secret store. Use the same prefix for these server settings.

| Suffix | Exact expected value |
| --- | --- |
| _ACCOUNT | Provider account UUID |
| _TENANT | Tenant UUID |
| _PRODUCT | Product key |
| _PROVIDER | Provider key |
| _URL | Approved HTTPS connector base URL without a trailing slash, query or fragment |

The account connectorBaseUrl must match. Use an operator-controlled endpoint. Redirects are refused. Existing accounts without the binding will be skipped. Never use live provider credentials for acceptance.

## Verify before enabling

1. Run the operations concurrency job on a clean disposable database. Its courier test uses synthetic records and makes no external calls.
2. With an authorised tenant and sandbox provider, request a quote. Require a non-empty quoteRef, integer priceMinor, pickupEtaMinutes, deliveryEtaMinutes and a future timestamp with timezone in expiresAt. The GBP adapter also accepts pricePence. Check wrong currency, stale quote and revoked account refusal.
3. Attempt the same booking concurrently. Verify one provider reference, one final broker job and one charge in the sandbox. Repeat with a second tenant and verify isolation.
4. Simulate a lost provider response. A claimed request stays in booking pending reconciliation. Look up the original request ID at the provider before any recovery. Never blindly resubmit. Check driver state, job and stops for interrupted fleet requests. Own-fleet booking requires the separate server_book_own_fleet procedure and broker tables. The tracked implementation is in drizzle/migrations/0042_delivery_broker.sql. Never replay the candidate SQL separately. There is no fallback to separate reservation and job writes. Use a connected own_fleet account, a linked available driver and active agent, dispatch and broker entitlements. A request replay returns the existing own-fleet booking without allocating another driver.
5. Verify signed status updates, cancellation and reconciliation against the provider sandbox before permitting production bookings.

## Tracked Operations release

Use the Operations release 0040 through 0042 workflow from main. Check first. Confirm a current recovery point and the target project before using apply with APPLY-OMNIQORA-0040-0042. The previous confirmation cannot release the expanded set. Recheck both activation-check.sql and broker-check.sql after deployment. Expect 19 restricted tables including the three dispatch prerequisites, two authenticated desks, six restricted broker tables and seven service-only functions.

For synthetic acceptance use a connected test account scoped to an approved tenant, product and location. An own-fleet account needs account_model own_fleet and an explicit integer effectiveCostMinor. Verify a finite quote lifetime, a changed routing limit, duplicate order references, retries and stale selection. The server leaves an uncertain external booking in booking for reconciliation. Never automatically rebook after a lost confirmation. Production provider callbacks and settlement require separate acceptance.
