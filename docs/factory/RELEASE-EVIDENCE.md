# Omniqora exact-head release evidence — P0

Use a fine-grained read-only GitHub Actions token in GH_TOKEN (never paste it in tickets or code). Run:
    
    node scripts/factory-release-evidence.mjs asaffilate01-ship-it/seamless-comms-suite FULL_HEAD_SHA pull_request
    node scripts/factory-release-evidence.mjs asaffilate01-ship-it/seamless-comms-suite FULL_MAIN_SHA push

This is an additional release evidence check, not a replacement for GitHub checks or an auto-merge mechanism. It checks both required workflows on the exact commit and event, the latest attempt, and actual successful named build/security/binding steps. A pending, skipped, failed, ambiguous, inaccessible or incomplete response is not green. The command exits nonzero when evidence is missing. The report explicitly does not certify deployment. Recheck the head and merge state immediately before a release. A workflow rename requires a reviewed update to the contract.

P0–P10 release order remains: exact-head CI and PR reconciliation; hosted schema/RLS; signed-in UI QA; platform kernel and tenant/entitlement proof; AI and MCP worker and budget proof; communications provider proof; CRM and growth integration; hospitality pilots; education and enterprise pilots; PWA/native acceptance; external SDK and marketplace. Each requires its own evidence and authority. Never promote catalogued/source-only capability to live verified based on CI alone. Preserve source application ownership, no provider activation or bulk migration replay.
