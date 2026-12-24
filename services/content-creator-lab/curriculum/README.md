# Hybrid curriculum development

Work from services/content-creator-lab with Node 24 and the existing service dependencies.

- Run npm test, npm run test:storage, HYBRID_TEST=1 node education/cloud.test.mjs and CHROME_PATH=/path/to/chromium npm run test:browser.
- Run node curriculum/build.mjs private.sqlite to build a new staff-only local snapshot. Optional additional positional inputs are UTF-8 JSON arrays of references and sources. A reference has org, kind, path, key, title, area and duration strings. A source has name, area, url and action strings. Use vetted metadata only. Input text is never fetched or executed. Existing paths are rejected.
- Run node curriculum/export.mjs new-directory for separate practice and staff files. Restrict the directory to trusted staff. Never put the database, answer keys, instructor slides or course JSON on a public host. The unbound driving draft has no branded Office output.
- Run node curriculum/tools.mjs private.sqlite skillfinch for local MCP stdio discovery. Only a trusted operator may start this process. Fix the institution in the launch configuration. The process scopes reads to that institution and cannot publish, send data, read learner records or expose grading keys. A local file is not an identity provider. No network listener or remote MCP registration is included.
- schema.sql is a private snapshot definition, not a production migration. It is tested in SQLite and in an isolated PostgreSQL schema. Never apply it in an exposed schema. Signed-in editing continues to use the existing Compass and education service controls. The snapshot has no write-through connection to any LMS.
- Preserve the institution code as a routing control. Each new draft receives its own UUID on first cloud save. Multiple packs share a route without sharing revisions. LessonAhead remains offline until a dedicated authenticated receiver, product binding and grant are supplied.

## Edition workflow

1. Open an authorised pilot or staff draft. A teaching block can use one to 120 classes, equal frequency each teaching week, six slides per class and 6–240 minutes per class. Split an irregular programme into blocks. The full offline timetable stores day numbers including breaks.
2. Save the staff original. Export the outcome map. Change version, source, assessment descriptor or outcomes in a copy using only permitted summaries. Preserve each topic key through edits and reordering. A new key denotes a new topic. Do not import student files, publisher books or controlled exam items.
3. Compare the new JSON map, then start a separate draft. Changed and added classes require fresh content. Retained classes still require checking when source or assessment rules change. The source edition is never automatically withdrawn. Empty classes fail complete validation. Use on-device suggestions where supported, then check each result manually.
4. Check claims, provenance, permissions, objectives, scope, access needs and answer separation before independent review. The practice HTML embeds formative feedback by design. Never use it for secure tests. Local video playback requires an existing permitted recording. File responses must be downloaded before closing. No response goes to a gradebook.
5. Confirm the intended private LMS destination and receipt independently. Existing distribution sends learner projections only. No automatic course opening, real enrolment, certification, funding or assessment decision.

## Release work still required

Reconcile the complete live offer register with specifications by code, sitting, location and language. Verify licensing for each entity, cohort, territory, medium, adaptation, AI processing and recordings. Validate translations, accessible alternatives, instructor competence, practical environments and approved assessment arrangements. Add governed media storage, monitored source retrieval, official assessment workflows and tenant-specific review evidence before operational use. Test real identity and LMS sessions, desktop Office and classroom hardware. Do not treat a draft, a completed test or a catalogue reference as delivery approval.
