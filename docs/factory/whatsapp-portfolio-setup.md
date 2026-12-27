# WhatsApp onboarding in Omniqora

Open **WhatsApp Connect → Business setup and checkout routes** as a workspace administrator. The dropdown lists products from the Connect event catalogue. The four scenarios are local examples for the selected event. They do not create a sender, grant access, verify a provider or submit a booking.

## Existing apps

Café 1 St Albans, MealDeck Luton and UniPathway use the WhatsApp Business app. Preserve each account. Never delete the app account or start ordinary fresh-number registration to clear an in-use error.

Check the [Meta requirements for business app users](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users/) before onboarding. Confirm an eligible Tech Provider or Solution Partner, a working signed webhook, Embedded Signup v4 with session logging, an up-to-date business app and authority to use the number. Keep each app owner available to confirm in the app. Request separate permission for history sharing. Test opt-out and duplicate handling with synthetic messages first. Retain the existing app if any requirement is missing.

## Routing decisions

| Brand | Sender and receiver checks | Private action |
| --- | --- | --- |
| MotoResQ | Compare the Meta account and Phone Number ID in WhatsApp Manager with the approved server mapping. Use the recovery service webhook once. Keep the WhatsApp sender separate from the Telecoms World freephone. Confirm the actual WhatsApp provider in the account. | Keep pins and vehicle details inside recovery intake. Verify coverage and the quote before sending the authenticated booking link. |
| Café 1 St Albans | Require one EPOS location mapping and a verified branch. | Keep court information and vouchers outside public WhatsApp. Verify menu, basket and kitchen acceptance in EPOS. |
| MealDeck Luton | Verify the Luton merchant grant, direct MealDeck callback, worker and expiring checkout. | Recheck hours, availability and payment at source. Forward status only. |
| UniPathway | Verify the admissions schema, centre membership, retention and the selected private receiver. | Keep documents and decisions in the admissions portal. |
| SkillFinch | Obtain institution-specific sender approval. | Keep applications, fees and evidence inside the signed-in learning platform. |
| MoneyBridge | Keep the sender and callback on hold. Only the exact `https://fastremit.co.uk` origin is approved for the credential-free cross-origin browser test. | Link-free support only. Start and complete transfers on the MoneyBridge website or app. Never accept identity documents, financial details or payment instructions in chat. |
| Kindelo UK | Authorise the organisation and recipient in the private portal. | Generic notices only. Exclude care records, children's details and safeguarding information. |
| Dulcis | Confirm the Merqano tenant, venue, owner and access to the actual project. | Staff review cake specifications, allergens, availability and the quote. Keep settlement with the merchant. |

For other products, use their declared event list and retain all receipt-only restrictions. Do not infer operational readiness from a catalogue entry. Review any change of domain against the SDK base URL, callback owner and allowed origins before switching DNS.

## Safe checks

Use Node 24 and run `node --import tsx --test verification/control-plane/whatsapp-portfolio.test.ts`. The five existing worker rehearsals are documented in [the worker guide](whatsapp-workers.md). The five test routes are separate from the catalogue examples. Keep actual credentials in the respective server secret stores. Never use a credential on a public rehearsal request.

For a direct receiver use the [setup guide](whatsapp-service-setup.md) and [service desk procedure](whatsapp-service-desk.md). Keep live worker switches, webhooks, AI, paid actions and dispatch off until the scoped owner has approved activation. Do not install database changes outside the tracked migration workflow.

## Review checks for PR #324

The setup catalogue has eight priority entries and five service workers. SkillFinch, Kindelo UK and Dulcis have local examples only. A saved channel, an identified virtual number or a successful rehearsal cannot activate a sender.

1. Run `bun run test:whatsapp-services` with dependencies installed. The portfolio, service and pilot tests use synthetic inputs. The pilot tests run migration 0035 in a disposable database and check prerequisite failures, repeat installation, row security and grants.
2. Follow the [pilot guide](whatsapp-pilot-bridge.md) for the optional five source checkouts and the [worker guide](whatsapp-workers.md) for the local broker tests. Use the test runner with the simulated journal transport. Leave hosted storage disabled.
3. In an isolated administrator session, check expected events, duplicates, opt-outs and wrong senders. Changing product resets the scenario. Check that MoneyBridge shows no callback candidate or clickable flow destination, and that the three existing apps retain the coexistence warning.
4. Before any hosted work, separately review the migration history, backup and restore evidence, tenant isolation, MFA and sender ownership. Keep private records and leave the storage switch unchanged. Do not combine the standalone SQL path with tracked migration 0035.

## MotoResQ telephone reception

The MotoResQ setup panel previews the 16 general answers for the UK service. This is reviewed product copy, never a place for case information. The answer pack is versioned in src/modules/connect/voice-answers.json. Review changed copy and update the pinned SHA-256 of its compact JSON in the paired MotoResQ knowledge loader and the two test fixtures together. Reload the voice process after approval.

The two Connect operations voice-answers-v1 and voice-review-v1 are disabled by default. After entitlement and owner verification use a separate expiring bearer binding in OMNIQORA_BRIDGES_JSON with only communication_event, recovery-uk and the existing MotoResQ tenant and external ID. Keep inbox consumption off. Use OQ_BRIDGE_MOTORESQ_VOICE for its dedicated secret, matched only to MOTORESQ_OQ_VOICE_TOKEN. The OQ_MOTORESQ_VOICE_ENABLED flag is independent from WhatsApp. Never enable these during rehearsal.

A staff marker records a review request in communication_events with no message or recipient. A receipt means recorded only. MotoResQ remains authoritative for claims, contact permissions and outcomes. No agent should initiate a callback from a marker.
