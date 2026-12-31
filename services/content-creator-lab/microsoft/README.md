# Microsoft private review
Use Node 24 with the Content Creator Lab dependencies. Keep the supplied edition outside the repository. The importer accepts only the externally generated review edition with the pinned catalogue digest. Its portable packages were produced with the private interoperability kit's exporter. Re-exporting with a different launch implementation requires fresh verification and new pins.

    node microsoft/stage.mjs /private/review skillfinch AZ-900
    node microsoft/test.mjs /private/review

The first command validates one edition. The second uses the service with test identities, simulated storage and simulated staging receipts for 204 drafts. No approval or learner publication is performed. For an authorised private first save only, use the dedicated approved Omniqora origin and a short-lived, MFA-authenticated staff session through the approved environment, then append --save-draft. Reconcile the stored revision before retrying. Never put credentials in arguments or logs.

modulesForReview translates a verified projection to the module representation for the separate education-link worker. Run only after the authorised review workflow. Never send that representation to the v1 classes RPC. Real delivery, authenticated staff roles, tenant bindings, institutional decisions, licensing and publishing remain subject to the established controls. Local test fixtures are not releases.

## Private MS3 and MS4 transition

Keep the two sealed roots separate and read-only. These versions share a course UUID per institution and exam. Edition and revision are independent. For a first save omit the revision. For an authorised upgrade, supply the verified current integer revision as the fourth prepare argument, or after --save-draft. Apply the reviewed edition-guard.sql after 008 before enabling upgrades. This is an additive trigger for new revisions. It does not clean up historical rows. Quarantine existing regressions for reconciliation.

A lost save acknowledgement must never cause a blind revision increment. Read the expected successor as the authenticated author, compare its full draft with prepare().data.draft using structural equality, and reconcile any mismatch. Retrying the identical expected revision is protected by the RPC lock and compare-and-set. A new revision requires a new independent workflow and fresh interoperability evidence.

The currentRelease helper is for a trusted internal operator connection. Supply a verified institution, tenant, space, release, exam and revision. It checks the current clearance, immutable draft, learner projection and profile receipts before returning the flat module payload for a separate private worker. Hold the existing per-course transaction lock during a hand-off and recheck at use. This does not provision a connection, make a release or replace role, MFA, enrolment or rights checks. Never send its result as a v1 classes event.

The optional sittings adapter uses the existing learningStore in a dedicated local SQLite database. It has no HTTP endpoint. Bind roots 3 and 4 server-side. A synchronous authorise(principal, assignment, storedBinding) callback must return a fresh, trusted entitlement or deny. Include org, tenant, person, assignment, course, exam, version, revision, release, bankHash, courseHash, minutes and current. Permit a new session only for a current cleared release. Explicitly recheck historical continuation policy, withdrawals and assignment on every resume, save and submit. Never infer historical access from an old local decision. No default grant exists. A missing or altered original bank must hold the session. Retain encrypted backups of the database and both protected archives. The server deadline continues during disconnection. This adapter supports open responses, numeric answers and choices. Submission is ungraded.

The launcher change affects future exports. Do not silently repackage existing signed-off artifacts or reuse old catalogue hashes, decisions, evidence or registrations. Keep historical state on its original activity and registration. An incompatible state requires a separate authorised mapping or a new start.
