# Teaching setup desk

Run `npm run start:staff` from services/content-creator-lab with Node 24 and the package dependencies installed. Open the printed loopback address on the same machine. With no configuration file, all ten platforms have synthetic accounts and a fictional identity discrepancy. Rehearsal data lives in memory and disappears on shutdown. The test account menu exists only in rehearsal.

1. Choose an institution and the director account. Accept the nomination using a synthetic evidence reference.
2. Use each staff account to accept or decline its nomination. Inspect the qualification and conflict evidence for the reviewer. The learner is outside staff onboarding.
3. Return to the director to confirm each accepted assignment. Only the director can assign staff. An expired or withdrawn director invalidates existing assignments until reconfirmed.
4. The assigned reviewer compares the original private editions, course IDs, revisions, matching fingerprint and rights record. Record an exact match or return for correction. Replacing or withdrawing the reviewer invalidates the mapping decision.
5. With all nine staff and any required mapping confirmed, download the private review record as director. Compare the current record immediately before use. Offline copies cannot reflect later withdrawals. The desk never grants roles, enrols learners, creates a release or submits a mapping to the receiver.

## Separate private operation

Keep this mode off for rehearsal. A trusted operator supplies EDU_STAFF_CONFIG as the absolute path of a private JSON file containing an array with one entry per institution. Use a separate private parent directory with mode 0700 and file mode 0600. The ledger sits alongside the file with a .sqlite suffix. Preserve it together with its WAL during backups. Never change the input for an existing run or reuse a registration. For corrected evidence, withdraw the affected assignment, retain the ledger and provision a new run and registration. Use only verified accounts and reference codes, never raw documents or personal contact information.

- Each entry has org, auth (recipient HTTPS Supabase origin), publicKey (publishable key), tenant, studioTenant, run, registration, author, course, revision, expires, plan, market and people. Use UUIDs for identifiers, positive integers for revisions and UTC ISO timestamps for expiry. Use the actual regional plan and UK, PK or DE.
- Supply distinct nominees for director, author, reviewer, registrar, finance, tutor, assessor, moderator, appealReviewer and learner. Each needs role, id, label, evidence and until. Labels and references use 2–80 letters, digits, underscores or dashes. The reviewer also needs qualification and independence evidence references. Independently verify those documents before configuring the account. The author must match the source author. The director already needs an active scoped director grant. Nomination does not require a teaching grant.
- For conflicting identities supply mapping.central and mapping.inbox from the private reconciliation exports, including the author, plus mapping.rights. Supply only the one inbox draft, with the full relevant central history. SkillFinch, UniPathway and TrainDirekt require this evidence. Missing, duplicate, stale or ambiguous candidates are rejected. Other institutions can omit mapping when there is no discrepancy.
- Private login uses the configured provider. An existing authenticator requires a challenge. Explicit first-time setup creates a TOTP factor on that provider. Never share a QR code or sign-in code. No email invitation is sent. The service rechecks the provider, subject, verified TOTP, MFA session, expiry and nomination on each request. No service-role key is used.

After external sign-off, use the reviewed references with the separate protected procedures in education/reconciliation.md and delivery/RELEASE.md. The reviewer is a destination reviewer. An independent central Studio appointment and decision are still required. No test user or rehearsal packet may be imported into a real institution.

## Verification

Run `npm test`, `npm run test:storage` and `npm run test:staff-browser`. The browser tests use installed Playwright Firefox and WebKit, optionally selected by FIREFOX_PATH and WEBKIT_PATH. They use a local identity substitute and make no provider calls.

## First lesson and stop controls

Each institution has a first lesson checklist. In the local rehearsal use synthetic references only. For a separate private run include a build field in the institution entry (1–64 letters, digits, dots, underscores or dashes). Use an immutable build identifier. A changed build requires a fresh run and registration.

1. Complete nominations and any required identity decision. Eight staff roles then own 13 checks covering materials, academic quality, learner support, fees, room and hybrid teaching, assessment, recovery, appeals and five device checks.
2. The owner tests the named build and records a reference to the result. A director inspects that evidence and confirms with a different reference or returns the check. Use a failure report if a previously confirmed check breaks. The director seals the checklist only after all 13 confirmations. A reference alone cannot establish that the test happened. Keep the actual evidence in the protected register.
3. A tutor, reviewer or director can pause teaching. A director clears a staff pause and the reviewer clears a director pause. Resuming and changing assignments or identity decisions reset the checklist. A failed check requires new evidence and confirmation followed by a new seal.

## Connect a private local delivery process

Set EDU_STAFF_CONFIG to the same absolute file path for both local services and EDU_STAFF_BUILD to the reviewed build for delivery. Keep the adjacent SQLite file at mode 0600. Both processes must see the same directory. This link is opt-in and restricted to local hosting. Once linked the delivery database refuses startup without the link. Check run, registration, tenants, provider, roster, market, plan and edition against the delivery configuration. Rehearsal ledgers and downloaded records cannot be used for this connection.

Use the local mapping decision UUID as the protected register reference only after independent acceptance. The receiver export must include mappingDecision for a mapped edition. Regenerate the restricted reader views with the current queries before relying on this field. A missing or superseded decision blocks access. Keep all existing independent academic approval, MFA, grant, receipt and release checks in place.

Withdrawal blocks that staff assignment on the next protected request. An incomplete checklist or pause blocks learner access, new enrolment, scheduling and delivery while staff can still investigate. Already downloaded files cannot be recalled. Close any external classroom session separately. The desk does not provision hosting or change provider permissions.
