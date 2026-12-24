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
