# Private course intake

The institution archive and private SQLite files contain assessment keys and teaching notes. Keep them outside Git, web roots, student accounts and shared devices. Run only on a trusted staff workstation with a restricted directory, encrypted storage and an authorised operator. Never run embedded course files on the server. Archive pins are edition checks, not academic decisions.

## Intake

The central builder in Omniqora services/content-creator-lab/intake uses Python 3.11+ and the private source editions listed in sources.json. Run python3 build.py SOURCE_DIRECTORY OUTPUT_DIRECTORY on a clean directory. Only UniPathway receives Pakistan and IELTS. UK and ACCA are held for SkillFinch and UniPathway. The English TrainDirekt content requires language and programme review. The UK and Pakistan references are packages and units, not full qualification claims. Older AWS player editions are excluded. Keep alternative players together, then select one at release. A practice file may contain accessible solutions.

On the destination worker, set EDU_ORG to the fixed institution slug and EDU_TENANT to its verified centre UUID. The source archive is institution-scoped. Use a separate protected directory per centre. Confirm the destination against the live institution registry before import. Run

    python3 test_intake.py /private/SchoolName.zip
    python3 receive.py /private/SchoolName.zip /private/new-store "$EDU_TENANT"

Repeat imports verify the existing bytes. Existing conflicting or damaged content is refused. Stop and investigate mismatches. Before a new version, snapshot the entire closed private store and keep the previous edition with its mapping receipts. For a rehearsal use disposable storage. Do not reuse the simulation database for a real centre.

## Dashboard

Open the exported index.json in Course distribution on the relevant staff dashboard. This reads local metadata only. No automatic storage, network request or content playback occurs. Use internal identifiers and export complete proposals before closing. Shared items stay unassigned. Review each proposal against a separate trusted roster export. The roster must be prepared by the centre from current module, course, cohort, lecturer eligibility and draft mappings. Its JSON has institution, centre and eligible fields. Each eligible entry must include id (draft UUID), course, module, teacher and cohort. Never derive an eligibility roster from proposals.

    python3 allocate.py /private/new-store /private/proposal.json /private/trusted-roster.json

This stores planning receipts only. It grants no access. Recheck eligibility, rights, independent moderation, edition, learner projection, assessment isolation and release dates in the native LMS before any release. A new cohort must not change existing attempts.

## Central authoring

Only the Omniqora repository has the central stage and rehearsal scripts. From its intake directory, with Node 24 and the adjacent education and web modules installed, run

    node rehearse.mjs /private/new-store "$EDU_ORG" "$EDU_TENANT"
    node stage.mjs /private/new-store

For a live first save, verify current binding, source edition, destination and account membership. Use a short-lived native Omniqora author session with verified authenticator MFA via OMNIQORA_STAFF_JWT in a trusted environment. Run stage.mjs with the same path and --save-private. Run only one writer per store. The command requests revision zero for structured drafts only. It does not send the private assessment bank, upload binary objects to hosted storage or submit approvals. A failed attempt leaves a pending line. Reconcile the exact ID and revision with the authenticated service before retrying. Preserve the ledger and never remove a conflict to force an overwrite.

The existing education delivery mechanism is separate. Do not write directly to oq_inbox or course_studio, fabricate a reviewer, or use a learner session to deliver content. Hosted storage, rights review, identity, allocation and delivery require separate verification.
