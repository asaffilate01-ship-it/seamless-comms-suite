# WhatsApp onboarding in Omniqora

Open **WhatsApp Connect → Business setup and checkout routes** as a workspace administrator. The dropdown lists products from the Connect event catalogue. The four scenarios are local examples for the selected event. They do not create a sender, grant access, verify a provider or submit a booking.

## Existing apps

Café 1 St Albans, MealDeck Luton and UniPathway use the WhatsApp Business app. Preserve each account. Never delete the app account or start ordinary fresh-number registration to clear an in-use error.

Check the [Meta requirements for business app users](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users/) before onboarding. Confirm an eligible Tech Provider or Solution Partner, a working signed webhook, Embedded Signup v4 with session logging, an up-to-date business app and authority to use the number. Keep each app owner available to confirm in the app. Request separate permission for history sharing. Test opt-out and duplicate handling with synthetic messages first. Retain the existing app if any requirement is missing.

## Routing decisions

| Brand | Sender and receiver checks | Private action |
| --- | --- | --- |
| MotoResQ | Compare the Meta account and Phone Number ID in WhatsApp Manager with the approved server mapping. Use the recovery service webhook once. Twilio supplies the number. | Keep pins and vehicle details inside recovery intake. Verify coverage and the quote before sending the authenticated booking link. |
| Café 1 St Albans | Require one EPOS location mapping and a verified branch. | Keep court information and vouchers outside public WhatsApp. Verify menu, basket and kitchen acceptance in EPOS. |
| MealDeck Luton | Verify the Luton merchant grant, direct MealDeck callback, worker and expiring checkout. | Recheck hours, availability and payment at source. Forward status only. |
| UniPathway | Verify the admissions schema, centre membership, retention and the selected private receiver. | Keep documents and decisions in the admissions portal. |
| SkillFinch | Obtain institution-specific sender approval. | Keep applications, fees and evidence inside the signed-in learning platform. |
| MoneyBridge | Hold the sender until eligibility and the official support origin are verified. | Support only. The official app or website owns all transfers. |
| Kindelo UK | Authorise the organisation and recipient in the private portal. | Generic notices only. Exclude care records, children's details and safeguarding information. |
| Dulcis | Confirm the Merqano tenant, venue, owner and access to the actual project. | Staff review cake specifications, allergens, availability and the quote. Keep settlement with the merchant. |

For other products, use their declared event list and retain all receipt-only restrictions. Do not infer operational readiness from a catalogue entry. Review any change of domain against the SDK base URL, callback owner and allowed origins before switching DNS.

## Safe checks

Use Node 24 and run `node --import tsx --test verification/control-plane/whatsapp-portfolio.test.ts`. The five existing worker rehearsals are documented in [the worker guide](whatsapp-workers.md). The five test routes are separate from the catalogue examples. Keep actual credentials in the respective server secret stores. Never use a credential on a public rehearsal request.

For a direct receiver use the [setup guide](whatsapp-service-setup.md) and [service desk procedure](whatsapp-service-desk.md). Keep live worker switches, webhooks, AI, paid actions and dispatch off until the scoped owner has approved activation. Do not install database changes outside the tracked migration workflow.
