# Hosted forward upgrade · 25 December 2026

Source revision `43dc002` (PR #295). The first sections record the preparation, when nothing had been applied; the applied entries are listed at the end.

## Why it was not applied

No recoverable backup or restore point could be confirmed from the build environment: the backup list is only visible to the owner under Database → Manage → Backups. The instruction for that case is to prepare and rehearse without applying.

## Hosted baseline, read-only, 20:04 UTC

| Item | Value |
|---|---|
| Tracked ledger | 15 entries, 0000–0014, none pending |
| Newest ledger entry | `b08fb109437c81916dbd55770c391cd35945a50ae4762cce039c074a494a29cf` at 1798217176629 |
| Tenants / organisations / members | 2 / 2 / 4 |
| Messages / conversations / contacts | 5 / 3 / 3 |
| Tenant products / tenant services / platform administrators | 1 / 0 / 0 |
| Accounts / second factors | 4 / 0 |
| Catalogue products / services / providers / product–service links / dependencies / locations | 34 / 61 / 20 / 93 / 41 / 0 |
| Public tables / policies / public functions | 181 / 317 / 209 |
| Education spaces / members / revisions / releases / delivery bindings | 8 / 16 / 8 / 0 / 8 |

## Apply order once a backup is confirmed

Each file is applied byte for byte as one tracked entry, in this order. The runner supplies the transaction.

| Entry | File | SHA-256 |
|---|---|---|
| 0015_portfolio_inventory | `docs/factory/portfolio-inventory-candidate.sql` | `d7cb6ed70c02bd8b1267b5ac28f4cfbd847e49a1b74ee5d8ae206eaad043ea4f` |
| 0016_portfolio_connect | `docs/factory/portfolio-connect-candidate.sql` | `e268c62e4360e9fd3f79ef47f607ad85cae0992d2cd47b63c5431169efcbc3a5` |
| 0017_quantminster_connect | `docs/factory/quantminster-connect-candidate.sql` | `7eb1b79b34bd119acd30fb9b087cf11f67ba6e5551ecbdc8d8f03cecb32a97da` |
| 0018_dishbee_family | `docs/factory/dishbee-family-candidate.sql` | `908ce3c3e228a934d6a5f1b014ee79ec97f909344d3af2ab9c2bf827933d9d62` |
| 0019_location_readiness | `docs/factory/location-readiness-candidate.sql` | `eebd626ae84b7bf5c2e325e6a48598407218245160e1bccd995f4696d22e7e7b` |

Stop if the ledger is no longer exactly 0000–0014 or any hash differs.

## Rehearsal

`node verification/hosted-forward-rehearsal.mjs` rebuilds the hosted path on a disposable embedded database (the 20 baseline sources, then tracked entries 0001–0014), runs every file once with rollback and once with commit, and checks tenant isolation, visitor denial, second-factor enforcement and that every pre-existing policy, grant, function and row count is identical afterwards. It uses synthetic tenants only.

The rebuilt path is close to, not identical with, the hosted catalogue: it holds 87 product–service links and 20 blueprints where the hosted database holds 93 and 22. Every catalogue statement is insert-only and skips rows whose references are absent, so the difference cannot overwrite a hosted row.

## What the files do

* **Portfolio inventory** restores `portfolio_assets` and `portfolio_migration_events`, empty, readable and writable by tenant owners and administrators only.
* **Connect coverage** adds the absent products as internal, receipt-only entries and an optional, default-off link to the shared messaging service. Eight products already present are left as they are.
* **Dishbee family** adds the absent products, services, dependencies, links and blueprints from the reviewed sources. Pre-existing rows are never updated.
* **Location and readiness** restores `product_location_links` with its two browser-facing functions and the three read-only readiness reports, plus two empty supporting tables reachable by the service role only.

## Remaining blockers after these files

* `dishbee-plus` keeps its present identity (status internal, no parent, role product), so the catalogue audit still reports it. Aligning it is an owner decision.
* Ten control-plane functions stay absent: the three Haccora enable/retry functions, which activate or re-queue provisioning for a tenant, and seven Fleetora functions, which need `landlord_instances`, `landlord_instance_tenants`, `fleetora_cutover_approvals` and `get_fleetora_migration_readiness`.
* Not restored from the Dishbee sources: offers and prices, provider registry rows and routes, the Buzz growth/pro/voice tiers, `haccora.compliance`, worker-only helper functions and the binding functions.
* No platform administrator exists, so the administrator-only functions cannot be called by anyone until one is provisioned with a verified second factor.

## Follow-up applied the same day: entries 0020–0022

Entries 0015–0019 above were applied at 20:15 UTC after the owner confirmed the restorable backup of 25 December 2026 00:41:40 UTC. Three further entries followed at 20:23–20:28 UTC under the same authorisation. Each file was rehearsed first and applied byte for byte through the tracked runner; a scoped rollback was committed before each.

| Entry | File | SHA-256 | Ledger time |
|---|---|---|---|
| 0020_portfolio_privileges | `docs/factory/portfolio-privileges-candidate.sql` | `9a7515b614f806855d14025c2aa9fb12a4bb5e9c31adf9bdffb709ee19eea346` | 1798230224657 |
| 0021_haccora_enablement | `docs/factory/haccora-enablement-candidate.sql` | `6d3f546bc774103cd8aed5970b4e499a6e15a0d1f83da20fee04c3de77c21796` | 1798230486694 |
| 0022_fleetora_control | `docs/factory/fleetora-control-candidate.sql` | `5e1e6e5fd4cf93a93a9f50bda5f1baded3b910df4a5c0da36125a80780afc157` | 1798230515395 |

Rollbacks: `docs/factory/rollback/portfolio-privileges-0020.rollback.sql` and `docs/factory/rollback/hosted-forward-0021-0022.rollback.sql`. Rehearsal: `node verification/hosted-forward-fleetora-haccora-rehearsal.mjs`.

* **0020** removes every visitor privilege on the two inventory tables and leaves signed-in users the grants the inventory file names. Policies and rows are untouched.
* **0021** installs the three Haccora enable/retry definitions unchanged from the reviewed sources. Nothing was called.
* **0022** installs four empty Fleetora tables, the readiness report and the seven control definitions. Nothing was called.

Differences from the reviewed Fleetora sources, each narrower than the source:

* The readiness report reads dispatch exceptions only when that table exists; while it is absent both cutovers are ineligible.
* Cutover approvals hold plain account ids instead of references into the managed accounts table.
* Signed-in users can only read the four tables; the source also let them insert and update cutover approvals directly.
* The trigger that marked a landlord active when a tenant was bound, and its function, are not restored.
* The catalogue and blueprint rows, the dispatch and operations functions and the replacement of `get_tenant_product_readiness` are not restored.

## Blockers that remain after 0022

* No platform administrator exists, so none of the administrator-only functions can be called.
* Haccora enabling stops at "Unknown service": the Haccora service catalogue and its dependencies are not in the hosted database.
* Fleetora landlord creation and tenant binding stop: `fleetora` is recorded as an internal product, not a landlord, `fleetpulse-uae` has no parent, and the FleetPulse blueprints are absent. Aligning those identities is an owner decision.
* Fleetora cutover stays ineligible until the dispatch exception records exist.
* The service role cannot read Fleetora readiness, because the existing tenant product readiness check was left as it is.
* `dishbee-plus` kept its identity at that point; entry 0023 below aligned it.
* Five foreign keys on the new Fleetora tables have no covering index, and the four read policies call the account lookup per row. Both follow the reviewed source; the tables are empty.
* WhatsApp privilege changes waited for PR 298; entry 0024 below made them.

## Second follow-up the same day: entries 0023–0026

Applied at 20:36–20:44 UTC under the same authorisation and the same restore point. Each file was rehearsed first and applied byte for byte; one scoped rollback covering all four was committed beforehand.

| Entry | File | SHA-256 | Ledger time |
|---|---|---|---|
| 0023_dishbee_plus_alignment | `docs/factory/dishbee-plus-alignment-candidate.sql` | `0fac9b9188de053de68d492bc3c39424d6a8c3919b55e77aa720ec98c35004e9` | 1798231008572 |
| 0024_whatsapp_channel_privileges | `docs/factory/whatsapp-channel-privileges-candidate.sql` | `a4fdac61723c7bafcb5937bd33783a214aa8d883c9833a0eedd642f36e316645` | 1798231394800 |
| 0025_landlord_instance_admin | `docs/factory/landlord-instance-admin-candidate.sql` | `69a04ed880fc74cf6950fdc24f84d4ce51919ccb5af3454be39ea53d59364ebe` | 1798231431975 |
| 0026_haccora_service_catalogue | `docs/factory/haccora-service-catalogue-candidate.sql` | `1d72a8d587afd6724af51e56ab689a09ab0d6d4acb94e49db3e2e0935bdfc35a` | 1798231443011 |

Rollback: `docs/factory/rollback/hosted-forward-0023-0026.rollback.sql` (`5d393538f62b69cabc70c864854c7579e2a02179a65bdb963abc918513c5a8a6`). Rehearsal: `node verification/hosted-forward-0023-0026-rehearsal.mjs`.

* **0023** makes `dishbee-plus` an active experience under `dishbee` (owner decision). Three fields change; `updated_at`, the three service links and the blueprint are as they were. The Dishbee catalogue audit now reports no gaps and `catalogue_deployed` true; `production_accepted` stays false.
* **0024** removes every visitor and signed-in privilege on `whatsapp_channels` and `whatsapp_channel_status`, then lets signed-in users read eighteen non-secret columns and the status view. `access_token`, `verify_token` and `app_secret` are readable by the service role only. Both policies remain.
* **0025** requires a platform administrator with a verified second factor to create a landlord instance, and that same person must also be an owner or administrator of the organisation.
* **0026** inserts eleven Haccora services, fourteen requirements and twelve product links, every link optional and off by default.

Left out of 0026, with the missing platform service each needs: `haccora.ai-copilot` (`omniqora.ai-governance`), `haccora.graphrag` (`omniqora.graphrag`), `haccora.regulatory-intelligence` (`haccora.graphrag`, `omniqora.regulatory-monitoring`), `haccora.dishbee-sync` (`omniqora.connectors`). The Haccora blueprints, the product row update and the `service_product_dependencies` table of the source were not applied.

## Blockers that remain after 0026

* No platform administrator exists.
* Enabling Haccora for a Dishbee tenant still stops at "Unknown service", because `haccora.dishbee-sync` and three AI services wait for four platform services that are not in the hosted catalogue.
* Fleetora landlord creation and binding still stop on the catalogue identity, which was preserved, and on the absent FleetPulse blueprints.
* The "channels writable by admin" policy on `whatsapp_channels` remains but no longer has any effect for signed-in users, who hold no write privilege.
