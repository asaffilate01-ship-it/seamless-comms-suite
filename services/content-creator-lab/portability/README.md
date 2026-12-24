# Portable learning and private assessment rehearsal

This change builds on the hybrid curriculum library in PR #282. Run npm test and CHROME_PATH=/path/to/chromium npm run test:browser from the lab on Node 24. Use synthetic accounts and content with cleared rights. The browser suite supplies a test identity and LMS adapter.

## Authoring

Use the numbered slide buttons to drag slides or use Move earlier and Move later. Select a slide interaction. In a decision or glossary put one label and explanation on each line separated by a vertical bar. For recall put the answer in support. This is public formative feedback. Never put secure answers in learner fields. Save the editable staff JSON. Native transfer of interactive slides stays blocked until receivers preserve these fields. Existing native delivery and approval controls are unchanged.

## Delivery boundary

Export a private SCORM 1.2 or 2004 4th edition draft. Each ZIP has one SCO with a self-contained handout. Confirm review on the last slide of each session to report completion. No pass, grade or qualification is awarded. Notes stay local. The browser adapter is a test double. No arbitrary supplier code runs in Studio. The local ZIP check reads only directory metadata and a bounded manifest and recognises a subset of standard UTF-8 ZIPs. It cannot certify a package or clear a package for execution. A separate isolated LMS runtime, supplier launch tests, multi-SCO sequencing and external conformance tests are outstanding.

## Assessment

Open practice to rehearse a timed selection across up to ten distinct outcomes from the institution’s built-in teaching cases. Extra time applies to the next attempt. Each choice is saved server-side. Resume after a connection failure. The server closes expired attempts on the next request. Item analysis uses this editor’s completed rehearsals, with corrected correlations suppressed below ten observations or for zero variance. These small samples are for testing. A separate QTI 3 draft contains the full scoped practice bank with answer keys. Validate against a target importer before use.

All rehearsals are temporary and scoped to a verified administrator and institution. Each session has a synthetic learner, up to 30 attempts and one hour of access in one process. In-memory data is removed on a later request or process exit. No production learner enrolment or academic state is touched. Download synthetic xAPI 1.0.3 initialisation and completion records from a finished attempt. An injectable outbox transport uses stable statement IDs. No remote LRS is configured. Production requires durable tenant storage, authorised per-institution LRS configuration, retention controls and independent interoperability tests.

Choose a pack to narrow the rehearsal or rotate through institutional outcomes. The scenario accompanies each question. After submission, review the explanations or practise only missed outcomes. A saved local change cannot approve an older selected cloud draft. Resize classes together from 3 to 30 slides in file mode. Shortening a layout requests confirmation and removes trailing slides from the local copy.
