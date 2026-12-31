# Omniqora Content Creator Lab

Omniqora owns this separately deployable education service. Omniqora authenticates staff with MFA. Course material is stored in the eight draft templates here and in local staff draft files until a verified Omniqora education workspace is assigned. No demo tenant, production memberships or LMS approvals are seeded.

## Local verification

From the repository root run `npm run test:education-ci` to test the [local education runner](../../tools/education-ci/README.md). It supports AAT R3, the original Microsoft editions 3 and 4, and the ten-platform portfolio using the private profile archive. Keep reports and course packages outside Git.

## File mode

Use Node 24, npm install, npm test, npm run test:storage, and npm run test:browser with CHROME_PATH pointing to Chromium. Production uses npm install --omit=dev, npm test and npm start. For a standalone installation only, provide OQ_AUTH_URL, OQ_AUTH_PUBLIC_KEY and OQ_STUDIO_GRANTS as an explicit JSON mapping of approved subject UUIDs to school keys. Never use a privileged Omniqora key. /health reports deployment mode. Only the public Omniqora settings are returned by /config.

The editor accepts 3–30 slides per class and up to 120 classes per file. Local file drafts can be incomplete. Final exports need all fields and outcomes. Save before switching institutions. Staff files and speaker notes are confidential. The eight introductions need academic, rights and translation checks before use. Food safety and aviation exercises require qualified review. No qualification approval, practical authorisation or financial trading is implied.

AI uses only the browser LanguageModel API. Unsupported devices or languages retain manual drafting and exact-answer practice. Model output is a suggestion. Tutors must check the output before using it. Names and learner records do not belong in practice responses. Never promise model availability or treat feedback as a formal result. The equipment record is local evidence of input events and manual observations, not native app certification.

## Cloud commissioning

The proposed migration education/001_course_studio.sql has no seats, tenant records or enabled bindings. Apply only to the intended Omniqora database through its tracked release process. Test rollback, restore and retention in staging first. Provision real institution-specific education spaces referencing active tenant products, named Omniqora authors and independent reviewers and distinct connector principals. Never map by fuzzy name. No role or membership is inferred from another product. Retain a distinct bound space even where a host offers Aviation alongside its own courses.

POST /api/education/v1 is disabled until separately provisioned. Use only an approved isolated Omniqora server with server-side SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for the RPC. Do not put that key into a frontend, client repository, or unrelated hosting account. Restrict ingress, rate limits and logs. OQ_EDUCATION_SPACES maps each school key to enabled, space (UUID), expires (ISO timestamp), staff (approved Omniqora UUIDs), receiver (UUID), and secretEnv (unique OQ_EDU_RECEIVER_… secret name). Keep the app grant and database membership consistent. A current Omniqora admin role, TOTP, AAL2 and explicit identity are checked for staff. Database permissions distinguish authors from reviewers. A successful review releases only a server-projected learner copy. Reviewers must also check for answer material written in visible fields.

Institution keys are unipathway, skillfinch, aldermere, traindirekt, quantminster, stemcoach, aviation and dispatchdeck. Some portfolio products have different keys, including unipathways. Confirm each tenant and product key against the actual education owner. Do not expand existing receipt-only gateways to carry lessons.

## LMS consumer

Each product backend calls synchronise from education/connector.mjs on its own schedule with the fixed service origin, institution, dedicated receiver token and an implementation of stage. The receiver must transactionally persist a local draft and a unique event receipt before acknowledging. Enforce monotonically increasing revisions per institution and external course ID, return the original receipt on retries, and reject conflicting revisions. The API never publishes a course, modifies enrolment or returns student grades. Server acknowledgement records delivery to a private inbox only. Disabling a binding stops future requests and does not recall existing exports.

The consumer, template projections and versioned gateway are tested with synthetic data. No production binding, schedule, database migration or two-way learner sync is implied by installing the service.

### Hosted staff access

Publish the Omniqora education API first. The hosted lab checks its public identity settings on /health and refuses missing or invalid settings. Register at https://omniqora.itechlounge.co.uk/auth, verify the mailbox and complete TOTP. Registration grants no authority. Assign approved native user IDs to the appropriate institution in course_studio.members. Keep platform administration and independent review separate.

Optional SAML sign-in requires a configured Omniqora provider, an approved lab redirect URL and OQ_SSO_PROVIDER_ID. Leave it unset for email sign-in only. SSO still requires MFA and institution membership.
