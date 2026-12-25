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

## Automatic local verification

For a private loopback service use Node 24 and the PostgreSQL client (psql on PATH). Supply EDU_APPROVAL_SYNC as a protected JSON object with studio and receiver set to two distinct libpq service names and bindings set to the verified ACADEMIC_DESK_BINDINGS array. Use the same org, tenant, studio tenant, portal origin, service origin, roster, exchange course and revision as above. Configure verified TLS and restricted read-only accounts outside the app in the system service file or PGSERVICEFILE and protected PGPASSFILE. Never supply administrator or service-role credentials. The source queries in sync.mjs specify the columns required. Provision access only in the relevant institution, with the approved scope enforced at the database. No automatic mode on public listeners.

SkillFinch, UniPathway and TrainDirekt must have the identity_review table from 006. On other receivers without that table, automatic reads require the enabled duplicate guard, no conflicting draft and a fresh absence check. Once the table exists the review checks are mandatory. Use the Aviation schema for Aviation. Use only the table, RLS and revokes while a link is awaiting independent review. The remainder of 006 is a separate change to the receiver guard and must stay off until independently reviewed. Use a tracked migration for managed projects.

The service checks both databases on demand. It reads the current enabled studio, latest exact revision, independent approval, verified reviewer, acknowledged release, receiver draft, mapping status and MFA-backed grants. A local reviewer must record the normal curriculum review after those records exist. The event and local decision are saved in the same transaction. Existing reviews without this binding cannot be upgraded automatically. Use a new reviewed registration. The binding configuration is supplied by the operator and must track gateway changes.

Each request has its own evidence with a 15-second deadline. A timeout, missing decision, new revision, disabled grant, missing relation or unavailable source blocks release. A valid manual file cannot override this. An automatic-mode database refuses a restart with synchronisation removed. Withdrawing the local review blocks subsequent learner and pending exchange reads. Previously delivered copies cannot be recalled. Retain withdrawn runs and use a new registration after a fresh review. Restore the service and its approval configuration together. Never restore old credentials or superseded approvals to re-enable delivery.

Run npm test and npm run test:storage before commissioning. The simulated identity provider and isolated PostgreSQL tests do not establish real MFA, network access or staff authorisation.

## Running all ten local destinations

From services/content-creator-lab use Node 24 with development dependencies installed and run `npm run start:local-readers`. The command starts isolated PostgreSQL through PGlite, creates a studio and receiver role per institution, binds ten private delivery services to ephemeral loopback ports and prints the path of a private status file. Each service has a separate temporary SQLite database. The monitor reads the twenty reports every 30 seconds and replaces the status file atomically. A stale timestamp means the monitor is no longer current. Stop with Ctrl+C. Restart creates a new empty rehearsal environment.

This local process intentionally has no production identity provider, real approvals, imported users or public access. Its HTTP endpoints deny sign-in. The readiness signal covers local reports and service health only. Use `node --test delivery/readers.test.mjs` for a separate synthetic rehearsal covering every role, inaccessible source tables, receipt removal, recovery and grant withdrawal. Synthetic decisions never enter the running monitor.

### Restricted view connections for a separately provisioned installation

Use the named service configuration described above with `mode` set to `views` inside EDU_APPROVAL_SYNC. Use exactly oq_INSTITUTION_studio and oq_INSTITUTION_receiver as service names, substituting the lowercase institution key. The process never accepts SQL from a browser. Each reader selects only the pre-bound run view and requires read-only transaction mode. Removing restricted mode on the same SQLite database fails at startup.

The deployment utilities in sync.mjs only return SQL strings. On each respective database review roleDDL(org, runID, side) once and viewDDL(config, runID, side, noQueue) per run. The side is studio or receiver. Use noQueue=true only after confirming that a receiver outside the three legacy conflicts has no identity review table. Use a tracked migration for managed installations and a trusted view owner with the minimum required access. Provision each isolated reader as a restricted login through the database administrator's secure channel, or use a dedicated restricted login configured to assume that exact role. Set read-only defaults, verified TLS and service-file access limited to the process owner. Verify that the role cannot read base tables or other reports. Never supply the application with the view owner or administrator credentials. The local rehearsal does not install these objects on Lovable.
