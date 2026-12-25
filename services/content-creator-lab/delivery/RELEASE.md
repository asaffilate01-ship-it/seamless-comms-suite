# Private release controls

Render and every service bound to all interfaces start with learner access on hold. Loopback development can opt in with EDU_RELEASE_DIR. Configure EDU_STUDIO_TENANT for the independent central tenant, EDU_PORTAL_ORIGIN for the exact institution origin and EDU_SERVICE_ORIGIN for the exact delivery origin. The Render external URL is the default service origin on Render. Do not include trailing slashes. Use a dedicated protected volume for each tenant. The service validates roster role separation across all runs on startup.

## Stage evidence

Only a trusted operator with server filesystem access can install a review file. Signed-in users cannot upload one through the service. Keep exports off the public site, out of Git and outside the browser. On Render, use the releases directory directly inside EDU_DATA_DIR. Give only the service account read access. The path must be a regular file named with the run UUID and the .json extension. Use mode 0600 in a 0700 directory. Install through a temporary private file and an atomic rename on the same volume. Remove the file immediately to withdraw access. Do not restore obsolete approvals from a database backup.

For each run, verify the actual central decision and local evidence before constructing the following private JSON object. Use the approved export, never a staff assertion from a browser.

- org, tenant, studioTenant, origin, service, run and registration must match trusted configuration. The run needs exchange.course and exchange.revision.
- issued and expires are ISO timestamps for the authorised validity window. revoked must be false. Withdraw the file if any underlying credential, assignment or decision changes.
- central and inbox are single-element arrays from the reconciliation queries for this exact release. Include v.author and e.reviewer in the central export. Do not relabel an unmatched or superseded draft. The inbox state must be pending_local_review. The separate local decision below supplies the local evidence without rewriting the original receipt.
- payloadText is the exact value of payload::text from the matching receiver draft. Preserve its original formatting within the JSON string. Its SHA-256 must match both stored fingerprints. Its parsed fields must match the current learner projection including the slides.
- Supply bindings, grants and reviewers as described in READINESS.md. Use the current identity store and verified factors. No passwords, private keys or bearer tokens belong in the file.
- local contains the decision UUID, reviewer UUID, registration UUID, event UUID and boolean approved from an independent local review. The reviewer must be the assigned reviewer for that run. The local review action in the service remains mandatory.

The director's programme setup panel reports outstanding checks. The learner listing and individual learner routes use the same evidence. An absent, expired, mis-scoped or malformed file blocks enrolment, scheduling and exchange release. The service rechecks the signed-in user's MFA and active grant on each request. Other evidence is a trusted snapshot, so renew it from the source and withdraw it promptly when a decision changes. Revocation is effective on subsequent requests and cannot recall material already downloaded.

## Acceptance

Run npm test. Use synthetic identities and an isolated database for rehearsal. Verify the director warning before any approval, a denied enrolment, correct enrolment after both reviews, and loss of learner access on withdrawal. Test wrong school, role, event, payload and registration. A healthy service alone does not establish learner readiness.
