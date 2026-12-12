# Generic intelligence worker settlement contract — 11 December 2026

This is a source change to the generic intelligence service, not live worker certification.

- `job.claim` and `job.finish` require an active product-wide service credential. Brand/location-restricted credentials are refused because the job tables do not implement those dimensions.
- Workers must echo the integer `attempts` returned by `job.claim` when submitting `job.finish`. An older client omitting this field receives 422, not an unscoped fallback.
- Settlement uses one database UPDATE filtered by job ID, tenant, product, authenticated worker key, processing state, exact attempt and an unexpired ten-minute lock. A stale, foreign or duplicate claim receives 409. No old unscoped completion RPC is called by this route.
- Explicit failures retain the legacy retry backoff, with a terminal failure after five attempts. This is not an exactly-once paid model execution guarantee: generic workers can still reclaim stale processing jobs. Dedicated budgeted CricLume execution remains separate.
- The parent run is a separate projection, scoped to the same tenant/product and eligible status. Retryable failure does not mark the parent terminal. A confirmed job settlement followed by an unavailable/denied projection returns `JOB_RUN_RECONCILIATION_REQUIRED`, `jobSettled:true` and the recorded status. Inspect the recorded job and reconcile the parent without replaying execution.
- If settlement itself is unconfirmed, inspect the job record before any retry. Do not interpret an HTTP failure as proof that the database write did not commit.

## Release gates

Update and inventory all external generic worker clients before rollout. Verify the existing table grants and current hosted schema, exercise two tenants, two products, distinct workers, reclaim races, expired claims, revoked credentials and missing/foreign/cancelled parent runs. No new SQL migration, live credentials or provider calls are included. The application update is an atomic predicate-guarded job write, not a transaction spanning job and parent; a later reviewed database transaction should settle both together. Reconcile the legacy claim/retry policy before enabling paid generic execution.

12 December: reconcile merged analytics PR #234 without removing either CI check. Verify any attached proposal run against exact tenant/product/run before insertion, and filter retrieved proposals by product as well as tenant/run. Scope the step projection update by tenant/product. No automatic execution, hosted migration or live credential test. App-level relationship checks are not a substitute for a database foreign-key/transaction boundary; keep generic worker rollout held pending hosted grants and external attempts-contract acceptance.
