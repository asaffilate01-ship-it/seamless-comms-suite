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
