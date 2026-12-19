# Hosted upgrade review · 19 December 2026

## Branches

[Original 62 tips](pr-status-2026-12-19.csv) checked against the tree of #256 using git merge-base --is-ancestor. 53 tips are ancestors. Five earlier alternatives (#11, #37, #50, #95, #108) are superseded. Four have conflicting histories. Preserve #6, #9, #10 and #49 for selective work. #256 ports the scoped Practice batch and requires additional hosted dependencies. No original branch was discarded by this review.

## Schema

[Public table comparison](hosted-gaps-2026-12-19.csv) compares three paths. Each flag is 1 for presence and 0 for absence. Column lists are space separated.

* Live is a read-only catalogue inspection on 19 December. All 100 public tables have RLS enabled. Drizzle 0000–0002 match by timestamp and the first 12 hash characters.
* After 0006 is the disposable hosted rehearsal through the proposed connection repair in #257. It contains 157 tables, including factory_reviews which is specific to this path. The only added columns on the 100 shared live tables belong to product_connections and tenant_domains.
* Historical is an independent disposable database after 176 Supabase migration files through #256. It contains 615 public tables. First static DDL is a source locator. Foreign keys come from pg_constraint and include public targets only.

459 historical tables remain outside the rehearsed path. 268 of these have at least one direct reference to another missing table, potentially including self-references. Review each domain for relevance before adoption. Views, policies, triggers, function bodies, types, extension dependencies and data compatibility require separate checks. Do not use the CSV as an execution order.

## Forward work

1. Confirm backup and migration scope, verify journal and empty-binding guards again. Apply only authorised tracked versions. Stop on drift. The rehearsal grants no operator access. Confirm the named account and verified factor before assigning a platform role. Test ordinary and stepped-up sessions separately.
2. Close shared-column gaps in isolated batches. Account for CRM runtime versioning and frozen steps, communication queue timestamps, webhook subscriptions and AI proposal review references. Ensure foreign keys exist first. Preserve legacy records.
3. Prepare Practice clients and templates before engagements, recurring work, requests and receipts. Keep the Practice worker disabled until the complete transaction passes against the hosted path.
4. For a pilot, verify the exact tenant, product, external identity and service grants. Send both binding IDs during provisioning. A 202 acknowledgement proves credential possession only. Confirm independent activation and a scoped 200 response before enabling workers. Recheck denial on suspension, rotation and mismatched binding. Recheck DNS after challenge rotation and require HTTPS evidence.
5. Keep external messaging, AI spending, auction bids, financial execution and production campaigns off pending separate acceptance. If the deployment fails, stop workers, preserve audit evidence and reconcile the journal before a forward fix or an approved restore.
