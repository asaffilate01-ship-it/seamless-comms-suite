# Commission a private destination

Select only the institution's own file in delivery/blueprints when creating an approved paid deployment. The paths are relative to the repository root for a Render Blueprint linked to this repository. Each YAML file creates one service with one 1 GB disk in Frankfurt. Automatic deployment is off. The files do not activate hosting. For a new, verified empty volume use EDU_INITIALISE=true on first start only. Remove it and verify restart against the same disk before accepting the service. See COMMISSIONING.md for identity, credential and storage controls. Use a separate application origin for each tenant. Never reuse a database file or credentials across destinations.

Regenerate the manifests from this package directory with node delivery/blueprints.mjs. The test suite detects divergence.

## Read-only review

Run node delivery/preflight.mjs with a single JSON object on standard input from an authorised private export. Keep exports out of source control and remove temporary snapshots after review.

- org, tenant, runs, service and origin identify the receiver, roster and HTTPS endpoints. Use the same run structure as EDU_RUNS.
- bindings is the gateway binding array. It must contain exactly one matching destination, tenant and origin with a future expires date.
- grants is an array of user_id, role, tenant, org, active and mfa fields from the recipient identity store. Use verified factors for mfa. Do not supply access tokens.
- studioTenant, central and inbox come from the restricted queries in education/reconciliation.md. Include v.author in the central query for the reviewer check.
- reviewers contains institution, tenant_id, subject and mfa from independently verified central assignments. A run reviewer is not automatically a studio reviewer.

Exit 1 means invalid input. Exit 2 means there are outstanding checks. Exit 0 permits further review only. The report never enables delivery, assigns a role or approves academic content.

For the restricted mapping queue, run node delivery/preflight.mjs --mapping-review with just org, studioTenant, central and inbox. The output contains internal identifiers and must remain private. This requires a single matching payload, a pending inbox draft and no existing release. Never reissue a course, rewrite an event or manufacture a receipt on the strength of a match. The independent reviewer must compare the editions and record the decision separately.
