# Hybrid programme review

Run in services/content-creator-lab on Node 24 using npm ci, npm test and npm run test:browser. Set CHROME_PATH to an installed Chromium binary. Run node portability/lab-browser.mjs separately to rehearse local restart and conflict handling. Follow existing Studio authentication and grant setup. No new credentials, automatic grants, cloud migration or deployment are required.

Run node portability/series-browser.mjs for an additional isolated browser test of every institution template. The test follows manifest resource order, checks separate completion state for each SCO, and resumes the first SCO per course. It does not validate LMS sequencing or rollup.

## Teaching workflow

Choose an institution, load a workshop, inspect the outcomes and revise the sessions. Generate separate learner and tutor materials. For a recorded lesson use the local media picker and captions. Select the pause time for a question. Confirm rights, language, accessible alternatives, subject accuracy and specialist moderation before any distribution.

Use the delivery exercise with fictional data only. Select each role to rehearse drafting, academic review, eligibility, cost allocation, tutor and room scheduling, participation, assessment, moderation, appeal and board review. The exercise has one case per signed-in editor and institution in process memory. It expires after an hour or on restart. Role switching is simulation only. Synthetic identities and MFA indicators must never become production authorisation. No real pupil, funding claim, result, transcript, staff assignment, external communication or award is created. Real use would need independent server-verified actors and institution membership, retention, backups, audit governance and approval.

The Ilmvero template and private pilots require an explicit Studio grant. Choose Ilmvero teacher preview for a restricted planning JSON file. Use the matching schooldash draft in the verified teacher class workspace. This manual exchange has no remote endpoint, trusted signature or automatic publication. Only use files from verified sources. Never send the editable source or tutor bank to a learner.

## Standards boundary

The existing single-SCO drafts support local practice. The series exporter creates a 2004 manifest with one resource per class and basic sequencing. Test launch, navigation, rollup, suspend, resume and completion in each intended third-party LMS before release. No general third-party content hosting or full sequencing engine is provided. Question banks include staff answers.

The learning store accepts a restricted profile of statement reads and writes in a local transport with 1.0.3 and 2.0.0 version headers. It is neither a deployed learning record store nor a conformance suite. External interoperability, full document APIs, cmi5, formal certification and vendor testing remain open.

Local read-only curriculum tools can report material coverage and planned teaching minutes by institution. Use the snapshot as a draft catalogue. It confers no awarding, funding or distribution rights.

## Private institutional delivery

The optional service runs separately from the Studio exercise. Keep it on a trusted staging environment with synthetic accounts until approved staff, content rights, real identity tests, retention and recovery have been verified. It does not change existing deployments or provision users.

Use Node 24 and the dependencies in this directory. Run npm test and set CHROME_PATH for npm run test:delivery. Use npm run start:delivery behind the institution's same-origin HTTPS proxy on a dedicated path ending in a slash, stripping the prefix. The listener binds to loopback on PORT (3041 by default). The browser uses the existing institution Supabase session on that origin. Sign in and complete MFA in the host institution first. There is no login or token entry on this page. Avoid logging authorisation, query strings or submission bodies. Limit requests and protect the admin environment at the proxy.

Configure one service per security boundary. Set EDU_ORG to the canonical institution key, EDU_TENANT to the centre UUID, SUPABASE_URL to the correct HTTPS origin and SUPABASE_ANON_KEY to a publishable sb_publishable_ key. No administrator key is needed. EDU_DB must be an absolute path on restricted persistent storage. Run a single process and protect its SQLite database and WAL. Use consistent database snapshots, verify a restore offline and stop writes before rollback. Never point the service at the case file database.

EDU_RUNS is a JSON object keyed by a new UUID per learner registration. Each value has the following fields.

- market is UK, PK or DE and binds budget currency to GBP, PKR or EUR.
- plan is a private curriculum identifier supported by that institution. Examples are uknumbers for SkillFinch, pkledger for UniPathway and deoffice for TrainDirekt.
- registration is a separate unique UUID for learning records.
- staff maps each of author, reviewer, registrar, finance, tutor, learner, assessor, moderator, appealReviewer and director to a different verified account UUID.

Set trusted app_metadata.academic_delivery[EDU_ORG] to an object with tenant, role and active set to true for approved accounts only. The service compares authenticated identity, current grant and assignment on every request. Removing the grant denies further requests. A changed assignment, course or tenant on existing storage blocks startup. Keep the original version for existing registrations until a reviewed migration is available. Do not edit binding rows to bypass this protection.

The private workspace supports evidence review, timetabling, ledger entries, study, human marking, moderation, appeals and board rehearsal. Reference fields are attestations. No source evidence, awarding authority, payment or funding eligibility is independently verified. No messages leave the workspace. The internal transcript remains explicitly synthetic. No real awards, payments, submissions to funders or certificates are issued.

### Interoperability profile

A signed-in learner uses GET runs/{run}/study for the current lesson and POST runs/{run}/sequence for revision-checked updates. The generated first-party SCORM 2004 series uses a single class per SCO. series-runtime.mjs adapts that profile for a host able to persist synchronously. The desk uses asynchronous server acknowledgements directly. Progress and associated learning statements commit together. Study completion and submitted statements cannot grant attendance or a grade.

The same registration has xapi/statements and xapi/activities/state routes. Statements support the existing limited verbs and versions. State is a restricted 1.0.3 JSON object profile with a required matching agent, activity and registration, up to 100 keys of 64 KiB each, conditional writes, merge and individual deletion. The service cannot host arbitrary third-party packages. Independent LRS interoperability, complete SCORM sequencing rules, full document APIs and conformance testing remain outstanding.

## Private delivery and institutional handoff

Use an isolated persistent database per institution and tenant. Test with synthetic staff, evidence and learner identifiers. Run npm test and CHROME_PATH=/path/to/chromium node delivery/desk-browser.mjs. LINK_MATRIX may point to an isolated directory of the partner adapters described in system.test.mjs.

Set requireAdmission to true on new EDU_RUNS entries to require acceptance before enrolment. Existing runs remain compatible. Use the assigned role in the private desk for admissions, reservations, attendance, time review, module assessment, CPD verification and internal graduation. Approval of hours does not issue payroll. Practice results do not change awarded grades. The timed practice attempt is persistent. Statistics are withheld for small cohorts and focus changes are observations only.

Supply JSON maps through EDU_ASSETS, EDU_STAFFTERMS, EDU_CONTRACTS and EDU_RECEIPTS only from verified records. See delivery/system.test.mjs for field-level fixtures. All monetary inputs use minor units. Missing verified schedules or contact references require review. A private run needs personalLiability evidence matching the learner before personal invoicing. Seven full local calendar days after the due date are protected. From day eight a director may review a restriction on unopened lessons. Record disputes, arrangements and receipts promptly. No automatic mail, claims submission, collection, account suspension or payment processing is performed.

For private LMS testing configure a separate EDU_CONNECTION per service with enabled, key (32 random bytes encoded as hex, server only), expires (UTC timestamp) and assetOrigins. Configure exchange.course (UUID) and exchange.revision (positive integer) on each approved run. Direct the matching institution worker to POST /api/education/v2 on this private service over HTTPS. Never use the browser API directory as a secret store. Each destination needs its own isolated local database, permissions, host integration and credentials, including separate DispatchDeck and Aviation services. Disable the connection and stop the worker to pause exchange. Retain receipts and databases for reconciliation. Local approval does not publish to a live course catalogue.

## Editing, evidence and review queues

Prepare a draft, choose Edit lesson and teaching materials and map each lesson to one or more outcomes. Every outcome needs a lesson. Saving creates a numbered edition. Restoring a previous edition makes a new revision. Reviewers should check the revised lesson, notes and marking guidance against the independent question bank before recording review. Editing closes at review. Release and SCORM exports use the saved edition. The practice bank is maintained separately. New original workshops cover hybrid assessment, sponsor reconciliation, group bookings and data interpretation. All require academic review.

Tutors can reserve consecutive weekly lessons in the browser's local timezone. Check the displayed local dates before attendance. A conflict cancels the whole batch. Teaching pay review groups approved time by staff and currency and excludes inconsistent terms. Payment evidence and verified invoice allocations are compared without counting them twice. Reminder prompts are internal. Recording reminder evidence suppresses another prompt for seven days. No communication, payroll or collection provider is called.

For correspondence, configure a per-run mailbox reference and optionally EDU_MAILINDEX as a server-side JSON array of verified metadata containing org, tenant, run, mailbox, verified, direction (incoming or outgoing), date (YYYY-MM-DD), thread and receipt. Use opaque references from the local institution archive. The desk does not retrieve mail or need mailbox credentials. Malformed and unbound entries are excluded. Review and refresh externally sourced records before startup. Use the registrar or director case file for follow-up dates and closure evidence.

Learners can download their registration-scoped activity statements while studying. After submitting timed practice, missed outcomes are practised separately. Incorrect items return to the end of the practice queue. Responses cannot replace the submitted result. These functions do not establish SCORM or xAPI certification or psychometric calibration.

## Private service commissioning

The default listener is local. Only set EDU_BIND_ALL=true behind a protected HTTPS ingress. Supply a persistent private EDU_DB file and dedicated authentication project settings. Use one instance per database. Do not deploy this as a replacement for the public Content Creator Lab. Back up the database including outstanding WAL changes before updates. Rehearse restore with synthetic assignments. An empty successful health probe only confirms that the listener started.

Optional run settings use server-controlled references. A classroom map is keyed by one-based lesson number. Each verified record binds org, tenant, run, registration, lesson and exact scheduled start in milliseconds. Include evidence and expires. The live field accepts an HTTPS Teams join link for the scheduled live session. Availability begins 15 minutes before the session. For a recording provide an access-controlled URL without a query string, release true, consent and captions references and an exact origin in EDU_RECORDINGORIGINS. The provider must enforce viewer permissions. No meeting is created or recorded by this service.

An examWindow with approved true, evidence, opens and closes gates new starts. Allow time for the entire attempt including accommodations. Observations are private to the assigned assessor, moderator and director. Director disposition is required before board closure. To require external review set requireEQA true. The server must have externalReview with verified true, org, tenant, run, registration, evidence, expires, status confirmed, an independent reviewer reference and the exact acknowledged decision revision. Renew evidence after changes. External review is never inferred from an internal mark.


## Private operations review

Run lovable-readiness.sql through the Lovable database query for Omniqora. It returns counts only. Check for exactly one enabled space per intended institution and a separate reviewer. A delivery grant is insufficient to prove connectivity, subject qualifications or permission to release. Missing spaces require verified tenant and product mappings. Do not copy bindings from another institution.

GET /runs/{id}/review-batch rebuilds a review-only list for the current director or finance officer across their assigned programmes. Refresh before acting. Each task ID fingerprints a snapshot and must never serve as a payment instruction or provider idempotency key. Resolve missing or duplicate contractual instalments at source. This service does not send mail, submit claims, move money or run payroll.

The assessment timeline is restricted to the assigned assessor, moderator and director. Tab visibility events are limited to 100 per sitting and do not establish misconduct. Practice revision after an error requires two successful recalls and keeps the original mark. This is formative practice and has no authority to award qualifications.
