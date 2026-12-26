# Offline teaching library

From the content creator lab with Node 24 and installed dependencies, run these commands with a new directory outside source control. The browser test requires Playwright Firefox and WebKit.

    node delivery/standalone.mjs /tmp/private-editions
    node delivery/standalone-browser.mjs /tmp/private-editions

Download Start.html to a local browser for offline search, slides, quizzes and export. The complete portfolio ZIP is embedded. The separate ZIP can also be extracted in full for folder navigation and Office editing. Do not open the folder launcher inside an unextracted archive. Narration depends on local voices. Export temporary notes before closing the page.

Both files include all institutions and are for authorised portfolio reviewers only. Filters do not enforce access control. Never distribute these files to learners or upload them to a public path. The builder reads the bundled draft catalogue only. It requires no student records, credentials or external model. Review the proposed activities, translations, rights and assessment mapping before preparing a separate institutional release.

## Resume local draft checks

Run the operator command again after interruption. Use an institution-specific database in a private, writable local directory. Run the MCP process under a separate account with read access only.

    node delivery/review-jobs.mjs skillfinch /private/skillfinch/jobs.db
    EDU_REVIEW_JOBS=/private/skillfinch/jobs.db node delivery/education-mcp.mjs skillfinch

The review_progress tool returns counts, lesson minutes and pending, checked or failed states. It cannot enqueue jobs or accept an institution parameter. A checked result means the deterministic draft analysis ran. It does not establish teaching readiness. The worker records no learner details or generated text. It retries failed editions on subsequent runs up to three attempts total per input revision. Investigate persistent failures and retain the original journal for review. For a corrected analysis algorithm increment the review-v1 identifier in review-jobs.mjs. Changing bundled course data creates a fresh revision automatically. This local process uses no external model, notifications or hosted writes.
