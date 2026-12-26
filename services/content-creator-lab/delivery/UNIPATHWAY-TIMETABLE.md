# UniPathway weekly timetable exchange

The private academic service handles timetable reads and decisions on the existing authenticated run route. UniPathway PostgreSQL is the sole booking authority. This integration needs the corresponding UniPathway gateway and optional uni_timetable_exchange RPC. It does not depend on delivery of Factory notifications.

## Commission a test centre

1. Verify that the institution is unipathway, the market is PK, the Auth origin is the same UniPathway project as the gateway, and each actor is in the assigned roster with MFA and a current grant. Verify the release evidence for the exact registration and course revision. Use a dedicated private Node 24 database with WAL and a tested backup.
2. On a planned or studying EDU_RUNS entry, set scheduleLecture to the UUID of one authorised weekly lecture or reserved private class draft. Set seats to the verified headcount. Supply EDU_PLANNING with the instructor windows and room IDs, supported modes and capacities for the full term. Virtual uses live mode. The planner checks every occurrence in Asia/Karachi. Use separate resources for any outside calendars that have no authoritative collision check.
3. The private service requires EDU_UNIPATHWAY_TIMETABLE_KEY as a centre-specific random 32-byte secret encoded in lowercase hex. Provision only its SHA-256 digest of the encoded string in the matching private database binding. Keep headers out of logs. Never place this key in a client bundle, URL, local storage or academic-desk configuration.
4. Verify the approved per-run choices in UniPathway. Test a withdrawn reviewer, full room, lost response, stale timetable, exact replay and disabled binding before enabling any live run. A managed lecture replaces the ordinary session writer for that run. Keep the persisted lecture identity stable across restarts.

## Commands and recovery

The authenticated tutor or director reads GET /runs/{run}/timetable. A POST to the same route accepts a tutor proposal with action propose, id (new UUID), version (unchanged returned timestamp), choice (returned UUID) and expected (the complete option as read, including operation, effective date and evidence). A tutor may withdraw. Only the assigned director can approve or decline. Those three decisions require the proposal id and a reason of 5–300 characters. Client-supplied rooms, actor IDs and approval flags cannot replace the database selection.

The service rechecks the actor, course evidence and room plan, then invokes the tenant-bound RPC using the current user's bearer token. After a mutation it requires a matching receipt and reads the saved timetable again. On an interrupted response, refresh the current state and recent decisions before retrying the identical request. Local edits supersede pending requests. Never infer a saved change from a network timeout or queue acknowledgement.

To stop the exchange, disable the database binding, close the gateway binding and stop the private worker before changing configuration. Preserve the decision tables, schedule audit, WAL and run identity. Reconcile older deployments before enabling writes. No Teams invitations or provider bookings are generated here.

Run npm test from services/content-creator-lab. For the combined rehearsal run node scripts/test-omniqora-timetable.mjs /absolute/path/to/services/content-creator-lab from the UniPathway checkout. It uses synthetic identities, a temporary local SQLite database and PGlite.

UniPathway controls create, move and cancel choices. A new class requires a private draft and an unused reserved lecture identity. For mid-term moves the planner checks all remaining dates from the approved cutover. A cancellation must match the active class and releases capacity without requiring a free room. No provider bookings change. Deploy the matching UI and database contract together. The optional owner reconciliation schedule is documented in UniPathway docs/omniqora-timetable.md.

## Local booking protection

Use a new run with no local bookings for a managed lecture. A run with stored session rows cannot be converted. A bound run cannot be detached or rebound by editing its configuration. Missing timetable credentials leave both local creation and rescheduling disabled. Keep any existing records intact and reconcile them with an authorised operator before commissioning. No local attendance or learner progress is inferred from the weekly schedule.
