# Private delivery service

Run one process and disk per institution and tenant. Keep the authoring lab and studio services unchanged. Use the repository directory services/content-creator-lab with Node 24, npm install --omit=dev and npm run start:delivery. Use /health for the process and roster database check. HTTP 200 does not establish external identity, approval or delivery readiness.

## Before deployment

1. Match EDU_ORG and EDU_TENANT to an approved destination. Supply SUPABASE_URL and the recipient project's sb_publishable_ key in SUPABASE_PUBLISHABLE_KEY or SUPABASE_ANON_KEY. A service key must never be substituted.
2. Supply EDU_RUNS as protected JSON keyed by run UUID. Each entry needs plan, market, registration UUID and a staff object with distinct UUIDs for author, reviewer, registrar, finance, tutor, learner, assessor, moderator, appealReviewer and director. Keep unverified people out. Supply the correct protected EDU_FA_FILE for an FA edition. Do not reset existing bindings to change a roster or course.
3. Mount a dedicated private volume at EDU_DATA_DIR. Set EDU_DB to an absolute direct child such as /var/data/desk.sqlite. Render startup requires the mount to exist. For a verified empty first installation only, set EDU_INITIALISE=true for the initial start. Remove it immediately and restart. A missing database must then stop startup. For recovery, restore an independently verified SQLite backup including committed WAL state before restarting.
4. Set EDU_PLANNING with approved windows and per-run seats per PLANNING.md. Synchronous sessions default to blocked on Render when windows are missing.
5. Configure the receiving academic-desk function with ACADEMIC_DESK_BINDINGS containing a single match for org, tenant and exact HTTPS origin. Each match must specify the dedicated HTTPS service origin and an ISO expires value. Never accept a browser-provided upstream. Require verified MFA, an active academic_delivery grant in app_metadata scoped to that org, tenant and role, plus the same assigned ID on the service roster.
6. Rehearse with synthetic users. Test revoked access, wrong tenant, reassigned registration, loss of volume, restart and replay. Before real delivery, verify the independent central review, version, course, event, receipt and local approval. Use the separate reconciliation guide. Do not enable any learner release based solely on a service health check.

If a service fails, take the gateway binding out of rotation, preserve the disk, check the configured volume and restore the last known working service build. Never initialise over a missing production database. No live service, account or role is created by these instructions.
