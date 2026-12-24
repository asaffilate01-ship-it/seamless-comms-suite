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
