# UK prospect research

In /app/growth select Omniqora, save a brand and select a campaign in Campaigns. Open Prospects. Each brand represents a business in the current tenant. No cross-product permissions are implied. Select an audience, directory and town, save a draft, check the displayed campaign, industry and place, then approve research. The reviewer may also be the author. Approval grants no marketing or publishing permission. Pause stops new claims and discards in-flight results. Refresh for progress.

## Pilot scope

- Haccora can search the FSA by area for a broad hospitality list, or Companies House for a restaurant or takeaway code.
- MotoResQ can research vehicle repairs, transport support or road freight. Verify recovery services, mobile coverage and fleet size manually.
- EventPlanr can research hotels, caterers and photographers. Check venue availability separately.
- Other SaaS businesses can use a custom UK SIC code. One search covers one location and directory. FSA ignores SIC and cannot establish corporate status.

A company must be active, carry the requested SIC and be a limited company, PLC or LLP. That earns 70 points. A matching FSA business category earns 55. Exact town or postcode adds 20. These are heuristics, not purchase probabilities. A registered office may be different from a trading site. Shortlists stay inside each search. IDs deduplicate within a search only. Never assume a directory result permits contact.

## Staging checklist

1. Apply the migration to a disposable copy of the existing Growth schema first. Verify tenant memberships, role and product entitlements and test that removal blocks further processing. The worker checks current owner/admin membership and matching brand and campaign revisions. Pause searches before withdrawing product access or disconnecting a tenant. Review data retention, supplier terms and attribution before importing live records.
2. On the app server optionally set GROWTH_SITES_<SUFFIX> to comma-separated exact HTTPS origins without trailing slashes. SUFFIX is the tenant UUID in uppercase without hyphens. Only configure verified institution-owned public sites. Restrict egress to reviewed public hosts, reject private network destinations and do not allow redirects. The analyser reads up to 64 KiB of HTML title and description metadata. Without setup use manual selection.
3. Optionally set GROWTH_LOCAL_MODEL_<SUFFIX> to an installed local-only Ollama model on loopback with cloud features disabled. Only public page metadata is sent. Verify any suggested code. No model is required.
4. In an isolated server job with server-only secrets set SUPABASE_URL (hosted .supabase.co origin), SUPABASE_SERVICE_ROLE_KEY (legacy service JWT), GROWTH_TENANT_ID and optionally COMPANIES_HOUSE_KEY. Never bundle these into frontend code. Use a separate job per approved tenant. Run node services/growth/research.mjs once per minute via a scheduler after staging approval. A tick processes at most one page of 25. Each search waits 15 minutes between pages and ends after a short page or 10 pages. A failed request waits one hour. Claims expire in five minutes. Monitor scheduler failures separately. Disable the schedule to stop processing.
5. Verify both providers against approved test searches, check source links and pause/retry behaviour. Test full sign-in, entitlement revocation and reviewer isolation before rollout. No email, WhatsApp, CRM export, meeting, subscription or payment action is implemented here.

Run node --test verification/growth-research.test.mjs verification/growth-studio.runtime.test.mjs with Node 24 and repository dependencies. The new test uses PGlite with isolated prerequisite tables and mocked HTTP. Run the complete Growth regression suite and app build against the full checkout before merge.

References
- https://developer-specs.company-information.service.gov.uk/companies-house-public-data-api/reference/search/advanced-company-search
- https://api.ratings.food.gov.uk/Help/Index
- https://resources.companieshouse.gov.uk/sic/
- https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/
