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

## Third follow-up the same day: entries 0027–0029

Applied at 20:51 UTC under the same authorisation and restore point. Insert-only catalogue rows; each file was rehearsed first and applied byte for byte; one scoped rollback covering all three was committed beforehand.

| Entry | File | SHA-256 | Ledger time |
|---|---|---|---|
| 0027_platform_prerequisite_services | `docs/factory/platform-prerequisite-services-candidate.sql` | `d863454911e7aad677b6bd19dca9aec137be2fd895a0780f4b2307b2aebb470b` | 1798231863708 |
| 0028_haccora_remaining_services | `docs/factory/haccora-remaining-services-candidate.sql` | `f50be4a6021d1ce867e33d8815bd9bdc1e5d5e88bce34d5120d588aa0e6702fd` | 1798231873507 |
| 0029_fleetpulse_blueprints | `docs/factory/fleetpulse-blueprints-candidate.sql` | `1370acd6faacbfb8f6630a7979b74d40cdbe531273722894fc6ec55e1ebab390` | 1798231883867 |

Rollback: `docs/factory/rollback/hosted-forward-0027-0029.rollback.sql` (`815e7ca7635f2d54458a67d560e7d53783816e9b3c7bdb2699786f18a54599fa`). Rehearsal: `node verification/hosted-forward-0027-0029-rehearsal.mjs`.

* **0027** adds `omniqora.ai-governance`, `omniqora.connectors`, `omniqora.graphrag` and `omniqora.regulatory-monitoring` with their five requirements. They are linked to no product: the source switched them on by default for the Omniqora product, which a tenant holds.
* **0028** adds `haccora.ai-copilot`, `haccora.graphrag`, `haccora.regulatory-intelligence` and `haccora.dishbee-sync` with ten requirements and five optional, default-off links. The Haccora catalogue now holds all 15 services and all 24 reviewed requirements, every one resolvable.
* **0029** adds the three FleetPulse/Fleetora blueprints as drafts with their source contents, and fourteen optional, default-off product links. A draft cannot be applied to a tenant.

## What Fleetora still needs (not changed)

* Identity: `fleetora` would need role `landlord` (today `product`, status `internal`) and `fleetpulse-uae` would need parent `fleetora` (today none). The source also sets both active, `fleetora` hybrid and both in category logistics. References to the two rows today: 16 product links, 3 blueprint product rows, and three functions that name them; no tenant product, connection, binding, landlord instance or any of the other 68 referencing tables holds a row.
* Blueprints: the three drafts would need to be active before a tenant can be bound.
* Dispatch: the readiness report needs `dispatch_exceptions` with `tenant_id`, `product_key`, `severity` and `status`. That table comes from `20261004103000_dispatch_fleet_operations_v3.sql` (11 tables, 4 functions) and gains `product_key` in `20261004140000_fleetora_sla_intelligence_v6.sql` (2 tables, 5 functions, 1 trigger); it references `dispatch_jobs` from `20261002113000_geo_dispatch_tracking_v2.sql` (9 tables, 3 functions). None of those 22 tables exists in the hosted database.

## Blockers that remain after 0029

* No platform administrator exists; with one, enabling Haccora for a tenant that holds Dishbee would now record requests.
* Fleetora: the identity, blueprint activation and dispatch items above.

## Fourth follow-up the same day: entry 0031 (dispatch foundation)

Applied under the same authorisation and the 00:41:40 UTC restore point, after tracked 0030. Prepared from the reviewed sources, rehearsed, committed with its scoped rollback (`c2d4c2f`) and then applied byte for byte.

| Entry | File | SHA-256 | Ledger time |
|---|---|---|---|
| 0031_dispatch_foundation | `docs/factory/dispatch-foundation-candidate.sql` | `51bbdef39cc70373d80f6862e8d415c2ee3afd5d3ef407b66d645977248ba5e8` | 1798233732315 |

Rollback: `docs/factory/rollback/hosted-forward-0031.rollback.sql` (`039eb5e6f5943a7d5cdc681a9c6645bfd460bd9ac9eceb992f0b9f533701a3ca`), refuses while any table holds a row, no CASCADE. Rehearsal: `node verification/hosted-forward-0031-rehearsal.mjs`.

* Adds five empty tables: `dispatch_agents`, `dispatch_vehicles`, `dispatch_jobs` (from v2), `dispatch_sla_policies`, `dispatch_exceptions` (from v3), with the six later exception columns and the breach index from v6, and the `dispatch_jobs_external_uq` index.
* Differences from source: plain CREATE (fails on conflict), account ids are plain uuid with no reference into the sign-in schema, no policies and no visitor or signed-in privilege (source allowed tenant browser writes). Row security on; service role only.
* Production: ledger 32; 195 tables (0 without RLS), 326 policies, 226 functions, 36 triggers; the five tables empty, 0 policies, 0 triggers; pre-existing policy, ACL, function and product fingerprints and every row count unchanged; identities unchanged.

Skipped, with reasons: `geo_zones`, `dispatch_job_stops`, `dispatch_agent_positions`, `dispatch_pod`, `tracking_snapshots`, `public_tracking_tokens` (not needed by readiness; public tracking tokens are a public path); `fleet_*` shift, attendance, maintenance, behaviour and wallet tables (wallet writes and operations excluded); `dispatch_rate_cards` (pricing); `carrier_connections` (provider credentials); `operations_recommendations`, `operations_recommendation_events` and `external_dispatch_jobs` (bring an audit trigger, SLA evaluator and projection routines); every function (`dispatch_create_job`, `dispatch_assign_job`, `dispatch_update_status`, `dispatch_auto_assign_job`, `fleet_post_wallet_entry`, `evaluate_external_dispatch_slas`, `project_external_dispatch_status`, `review_dispatch_exception`, `review_operations_recommendation`, `geo_haversine_km`) and all catalogue/blueprint updates.

## Blockers that remain after 0031

* No platform administrator exists.
* Fleetora identity (`fleetora` landlord role, `fleetpulse-uae` parent) and blueprint activation, not changed.
* Shadow routing evidence (10 passes) and cutover approvals must exist per tenant before any cutover is eligible.
* Exception review and SLA evaluation routines are not installed, so exceptions can only be written by the service role.

## Fifth follow-up the same day: entry 0032 (Fleetora hierarchy)

Applied under the owner's approval of the Fleetora hierarchy and the 00:41:40 UTC restore point, after
the live ledger and the repository journal matched at 32 entries (0000–0031) with nothing pending.

- Source: `docs/factory/fleetora-hierarchy-candidate.sql`, SHA256 `536cb0776828c48b9f0f6921c80b3cc49b4b6472e7765c68123d4772daff96c2`,
  recorded unchanged as `drizzle/migrations/0032_fleetora_hierarchy.sql` (ledger time 1798233988252).
- Scoped rollback, committed first (`172fd67`): `docs/factory/rollback/hosted-forward-0032.rollback.sql`,
  SHA256 `152bab5369b423ea1a4e011f331554104db43d8f2a3e20b440cc0db0881881df`. It restores the three fields only and
  refuses once the hierarchy is in use or is not in the applied state.
- Rehearsal: `verification/hosted-forward-0032-rehearsal.mjs` (throwaway database, synthetic tenants only).
- Change: `fleetora` role product → landlord; `fleetpulse-uae` role product → experience and parent none → `fleetora`,
  as in `20261004100000_fleetora_saas_factory_activation.sql`. Unlike that source, both stay `internal` and every other
  field (name, description, category, deployment mode, implementation status, metadata, timestamps) is kept.
- References checked before applying: 0 tenant products, connections, provider bindings, location links, data routes,
  domains, brands, landlord instances, landlord tenants, cutover approvals and provisioning jobs for either key;
  16 optional default-off service links; 3 blueprint product rows; 3 draft blueprints.
- Production after applying: ledger 33; 195 tables (0 without row security), 326 policies, 226 functions, triggers
  unchanged; policy, privilege and function fingerprints identical; every other product row (FleetSora included),
  every service, link, blueprint and blueprint product identical; all row counts unchanged (education 10/18/8/0/10).
- Still required before Fleetora can be used: a platform administrator, activating the three draft blueprints, and
  per tenant 10 passing shadow-routing checks plus an approved cutover request.

## Sixth follow-up the same day: entries 0033 (access findings) and 0034 (MotoResQ workspace)

Applied under the owner's authorisation and the 00:41:40 UTC restore point, with scoped
rollbacks committed first (`1118a9b`). Ledger and journal matched at 33 entries before.

| Entry | Source | SHA256 | Ledger time |
|---|---|---|---|
| `0033_access_findings` | `docs/factory/access-findings-candidate.sql` | `3bf64a1053b3a25561622cac504974ea7690d9efc95902ed48774f2c7eaf0b64` | 1798235384342 |
| `0034_motoresq_workspace` | `docs/factory/motoresq-workspace-candidate.sql` | `7fd7164c8503b3c42530ace7758038f69d321b0321281541d95e67bdec282c7a` | 1798235416283 |

Rollbacks: `docs/factory/rollback/hosted-forward-0033.rollback.sql` (`3dc79d7d…ecc6`),
`docs/factory/rollback/hosted-forward-0034.rollback.sql` (`28d7bada…9b87`).
Rehearsal: `verification/hosted-forward-0033-0034-rehearsal.mjs` (throwaway database, synthetic tenants).

- 0033: policy "tenants insert by authed" removed; INSERT on `tenants` revoked from visitors
  (signed-in users already held none; no column rights existed). `create_my_tenant` unchanged
  (same body hash, signed-in execute only). "practice fee approval control update" now uses the
  write policy's condition in USING; WITH CHECK, restrictive kind, command and role unchanged.
  Policies 326 -> 325. Catalogue and starter-pack reads for signed-in users reviewed and left.
  Not changed, outside the request: visitors still hold SELECT/UPDATE/DELETE table rights on
  `tenants`; no policy applies to visitors, so row security refuses every row.
- 0034: organisation `66276667-79f9-417e-8b4a-83a9bc9ea292` and tenant
  `02ea0c9b-e50f-4cef-b59e-13fbdd27027a` (slug `motoresq`, draft, GB/GBP/Europe/London);
  `all-road-aid` assignment requested / launch draft / not activated; one disabled, unverified
  connection without credential or capability. No member, administrator, service, job, event,
  binding or entitlement. Other tenants, assignments, policies, privileges and functions unchanged.
