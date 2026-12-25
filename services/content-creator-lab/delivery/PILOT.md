# Five private programmes

Use SkillFinch and UniPathway separately. The private service binds each registration to its original course and staff. Keep existing bindings and allocate a fresh synthetic registration for a changed course. Never reset the binding table to accept a mismatch. Run one service and protected database per institution.

| Run plan | Sessions | Required checks |
| --- | ---: | --- |
| accounts | 4 | Opening bookkeeping practice only. Review journals and period-end evidence. |
| fa2627 | 32 | Set EDU_FA_FILE to the matching protected staff JSON outside the web root. The original 2026–27 outcome sequence and eight slides are required. |
| aat2 | 12 | Compare four topic areas with each current unit and assessment requirement. |
| care16 | 16 | UK-context scenarios. Local review and observed workplace competence remain separate. |
| year | 48 | Test the worked files, accessibility, tutor feedback and revision tasks. |

The studio can load the private FA file through its staff import. Never put that file in source control. An authorised teacher should compare edition, slides, notes, rights and question mapping before any review. Changed FA outcomes require a new bank mapping. Questions are for practice. They do not constitute unseen or validated examination papers.

Run npm test and npm run test:storage from this lab with Node 24. For the additional isolated FA rehearsal, set EDU_TEST_FA_DIR to a protected directory containing SkillFinch.json and UniPathway.json and run node education/cloud.test.mjs. No production credentials are needed.

The office keeps role-limited evidence references and reasons. Keep identifying or sensitive case details outside these fields. Checks here do not book sessions, send messages, make payments, validate claims, publish material or award credentials. Slide review applies to an assigned private registration and is separate from central publication approval. An unresolved thread blocks that registration's review. Verify institution, revision, independent reviewer and matching receipt in the central service separately. Follow the reconciliation guide in education before any replay.

## Role dashboards and classes

The ten roles use the existing MFA and roster gates. The student timeline lists authorised events on the selected registration only. Overdue registers are prompts to check evidence. Unconfirmed attendance is not an absence decision. The tutor can open an evidence task once for each register reference. On care16 the internal completion action requires a separately verified observation for every module. This is an internal training record only.

A poll defaults to one registration. Assign the same pollGroup string in the private service run configurations only for an explicitly authorised cohort sharing tenant, institution, tutor, plan and exact edition. Keep group identifiers unique and do not recycle them. Nonmembers have a separate channel. Use the poll refresh button to fetch a current tally. The teacher sees counts, and the learner sees their own response. The poll is ungraded. Do not collect personal details or use polls for sensitive questions. Back up the private SQLite file with its transaction state before deploying. The service adds four SQLite tables on start. Do not drop them during rollback. The separate optional Lovable receiver change is described in education/reconciliation.md.

## Authoring workflow

Select the receiving institution, open its staff draft, then choose two permitted master versions. The three-way preview compares lessons by unique focus. Course language, outcome order and slide identities must match. Resolve conflicts manually. A proposed update keeps local labs, reading and support, downloads a backup and starts a separate local draft. The comparison file contains private content. Do not send it to students. Recheck quiz and answer alignment, rights and syllabus coverage before the existing independent review.

The H5P input accepts a restricted text-only single-answer MultiChoice subset. Media, scoring rules and scripts are never loaded. Recording cues are local staff previews with a separate edition-bound JSON file. A saved offline study sheet is a personal copy that cannot be revoked by server sign-out. No offline grade changes, third-party model requests, live LTI platform registration or real communications are enabled.

An optional supportRule on the server-side run requires enabled, days (1–365), evidence and optionally pauseUntil (an ISO date). It checks elapsed time since the later of the first scheduled class, initial scheduling, last slide save or practice start/submission. It prompts an assigned human on opening the record. It never labels someone at risk or sends a message. Role and cohort changes require separate registration review.

On browsers with an available local LanguageModel the student may ask it to select an excerpt. Only the current student-visible lesson is supplied. Arbitrary model text is discarded. Passage search also works without a model. The director's LTI panel is a synthetic Assignment and Grade Services score preview after closure and internal completion. No external subject mapping, platform launch, token exchange or score posting is enabled.
