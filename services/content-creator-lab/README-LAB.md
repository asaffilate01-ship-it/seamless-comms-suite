# Omniqora Content Creator Lab

Omniqora owns this separately deployable education service. Omniqora authenticates staff with MFA. Course material is stored in the eight draft templates here and in local staff draft files until a verified Omniqora education workspace is assigned. No demo tenant, production memberships or LMS approvals are seeded.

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

## Hosted production path

The Omniqora Render service checks its service ID and uses the pinned Omniqora site as a proxy destination. The website handles /api/education/v1 with independent Omniqora authentication and a service-only database client. No Omniqora service key is needed in Render. Dedicated installations with explicit OQ_EDUCATION_SPACES retain the original pull gateway. Use the tracked Drizzle 0013 migration for production. The SQL files here are component fixtures for tests, not additional migrations.

The GET response reports aggregate active space lookups and successful, non-writing destination probes. The POST handler accepts staff requests only. Approving a revision queues its learner projection. On review and library refresh the server attempts the oldest outstanding delivery for that institution. A delivery requires a matching durable receipt. Failed requests remain pending until the next attempt. No timed job or learner publication runs. Reviewers need separate named grants and verified Omniqora administrator MFA. Disabling a delivery row stops sends. Revoke the receiver binding too before rotating its random credential. Never export or log raw tokens.

Run npm test, npm run test:storage and CHROME_PATH=/path/to/chromium npm run test:browser. Storage tests provision disposable local database roles and schemas. Never run fixtures against production.

### Hosted staff access

Publish the Omniqora education API first. The hosted lab checks its public identity settings on /health and refuses missing or invalid settings. Register at https://omniqora.itechlounge.co.uk/auth, verify the mailbox and complete TOTP. Registration grants no authority. Assign approved native user IDs to the appropriate institution in course_studio.members. Keep platform administration and independent review separate.

Optional SAML sign-in requires a configured Omniqora provider, an approved lab redirect URL and OQ_SSO_PROVIDER_ID. Leave it unset for email sign-in only. SSO still requires MFA and institution membership.
