# Private education operations

Run from services/content-creator-lab with Node 24 and the locked dependencies. Each institution retains its own roster, data volume, course decisions and brand. The report is read-only. Browser clients cannot authorise a release.

## Director review

Use a private directory and a restrictive umask. The output contains private programme titles. Never place this report or its source on a public website.

```sh
umask 077
node delivery/education-report.mjs --catalogue > private-catalogue.html
node delivery/preflight.mjs --portfolio < snapshots.json
node delivery/education-report.mjs < snapshots.json > private-review.html
```

The input is an array of authorised operator preflight snapshots, each carrying the existing fields for audit plus issued, expires and revoked. Use one per institution in each report. Use UTC ISO timestamps and an explicit boolean revoked. Missing inputs, duplicates, invalid scopes and expired or withdrawn snapshots are separated. The CLI exits 2 when checks remain and 1 on invalid top-level input. A report is a point-in-time view, never a grant. It is not a live revocation monitor. Re-run the single-institution checks on the exact registration and revision before a decision. No identity data goes into the generated HTML. Do not send raw snapshots to an AI service.

## Author and reviewer

Open Course materials, then Scheme of work and question bank. Adjust the proposed start week, term length and breaks. The JSON export includes every lesson even if the list is filtered. It omits marking keys and instructor notes and does not write scheduled dates. Check every repeated activity and review each flagged question. Local MCP plan_teaching uses bundled pilots and twelve-week terms. It has no access to the current editor draft. Optional device suggestions are drafts requiring review, including any translation. A downloaded plan is private.

## Timetable and delivery

Set verified room hours, capacities, tutor windows and seat counts using the existing EDU_PLANNING and run configuration. Tutors may move a future live or classroom session within verified availability. A move is one transaction and keeps the same tutor and delivery mode. Refresh the schedule before retrying a stale request. The service records move metadata and the reason in the decision log. A move does not change external provider bookings.

Configure EDU_LAB_ORIGINS as a JSON array of exact HTTPS origins for authenticated lab gateways. It defaults to an empty list. A gateway is responsible for authorising the current user, lab entitlement, duration and provider costs. The link itself must confer no access. Never store credentials or signed URLs. No AWS resources are provisioned.

For an existing verified classroom entry, use labs keyed by learner or tutor. Each binding requires org, tenant, run, registration, lesson, start in epoch milliseconds, room, user, role, verified and active set to true, an evidence reference, ISO expiry, origin and a workspace identifier. The path is /labs/ followed by the identifier. After rescheduling, issue fresh classroom and lab bindings with the matching room, start and moveRevision from the schedule. Superseded links are hidden. The gateway must also revoke old entitlements. A separate Teams or recording entry must meet its existing checks. Test withdrawal, expired evidence, a different registration and an unavailable approval source.

The pad is transient. Export drawing and typed notes separately before refreshing, navigating or submitting an action. No notebook contents are synchronised.

## Rollout and recovery

Keep the previous service and matching static assets available. Back up SQLite using its supported online backup process with writers paused and validate a restore in isolation. Roll out the service before clients. Keep previous case types and newer progression paths readable during recovery. Older code cannot interpret all current case kinds or reschedule metadata. Do not downgrade it onto a populated volume. Reconcile new decisions, schedules, work evidence and student history before switching. Keep account setup, physical hardware acceptance, external payments, employer contact and learner publication separate from technical checks.

## Prepare teaching copies

Run `node delivery/review-pack.mjs skillfinch private-review.zip` for one destination. Replace the institution identifier with `--portfolio` only for a portfolio operator who can review all ten. The command creates a new file and refuses to overwrite an existing one. Extract the archive and open Start.html locally. Keep downloads private.

The source is the bundled pilot library. The generator keeps the first occurrence of each repeated activity, then proposes a distinct task linked to the title and first mapped objective. It preserves the source record, question, assessment materials and other lesson fields. Review.json identifies every proposed lesson change. Only classroom projections are exported. No marking keys, instructor notes or provider credentials are included. Lesson text, translations, accessibility, exam coverage and rights require human review. Device narration requires a matching local voice. This command cannot write a course revision, mark evidence or release learning.


## TrainDirekt timetable review

Keep this feature off until the TrainDirekt database, gateway and service are deployed together in staging. Enable only on a verified TrainDirekt run using trainDirektReview set to true in EDU_RUNS. The service requires release checks, verified planning windows and a current tutor grant with MFA. The dedicated TD_PLAN_KEY is a server-only 32-byte random secret encoded as lowercase hexadecimal, shared with the corresponding TrainDirekt gateway only. Never include it in client assets or logs.

A tutor may accept a move or cancellation or decline a queued proposal. Each operation uses the original run revision and request ID. Identical retries can recover a lost acknowledgement. A cancelled lesson is still required and must be scheduled again. Reissue room, meeting and lab bindings after changes. External calendar and infrastructure changes are outside this transaction. Disable the run flag to suspend writes, retaining the ledger and WAL. Never revert a populated database to a service that ignores cancellation history.

Run node --test delivery/td-review.test.mjs on Node 24. For the cross-repository rehearsal, use the TrainDirekt round-trip test with TD_TEST_OPERATIONS set to this checkout's absolute delivery/operations.mjs path.

For TrainDirekt runs with review enabled, direct moveSession requests are disabled. Initial lessons and replacements still use the tutor session action with planning and release evidence. A cancelled class needs a future live or classroom replacement. The cancellation revision invalidates existing access even when the time and room are reused. UniPathway mapped weekly classes continue through their institutional RPC. SkillFinch cancellations and replacement identities stay on the SkillFinch workflow.

Run the local regression suite from services/content-creator-lab with Node 24 and dependencies installed.

```sh
node --test delivery/operations.test.mjs delivery/private.test.mjs delivery/timetable.test.mjs delivery/td-review.test.mjs
```

The paired TrainDirekt rehearsal now sends synthetic gateway requests through the actual private service with disposable release evidence. See docs/td-workspace.md in the companion review branch. Use isolated records only. No installation, worker start or release is part of this rehearsal.
