# MealDeck Luton WhatsApp acceptance

MealDeck owns the customer conversation, basket, Stripe verification and kitchen release. Keep the existing WhatsApp Business app and history. Confirm coexistence for the merchant number in Meta before connecting. Never deregister it as a workaround.

## Private rehearsal

Run `node --test verification/whatsapp/mealdeck-authority.test.mjs` from Omniqora. With both repositories installed as siblings run `node --import tsx --input-type=module -e 'import {processSource} from "./workers/whatsapp-broker.mjs"; console.log(await processSource("..","mealdeck"))'`. Use MealDeck's updated worker. Verify review, explicit approval, one queued private checkout despite replay, simulated receipt and STOP. No live sender or provider is involved.

## Separate database review

The optional mealdeck-authority.sql proposal is outside the tracked migrations. Do not change or rerun the 0035 installer to apply it. After 0035, review against the installed predicate and use the managed migration process with a recovery point and transactional checks. The change applies only to an active, verified MealDeck binding under Dishbee with both communication_event and whatsapp.service and the boolean metadata field mealDeckWhatsAppReviewed set to true. It grants no capabilities by itself. Only the authorised operator should provision a dedicated Luton connection after confirming tenant, external workspace, single allowed location, WABA and sender. Never reuse a Café 1 binding. Revoke the review flag and pause the service to stop new journal events. Retain receipts and payment recovery.

## Hosted acceptance

Verify the independent MealDeck WhatsApp migration, worker and secret settings in MealDeck's docs/mealdeck-whatsapp-ordering.md. Use one inbound callback at https://mealdeck.co.uk/api/whatsapp/webhook. Keep the Omniqora source adapter test-only. A production consumer still needs trusted claims, scoped authority and a durable product basket, reservation and private queue. Do not add a second customer responder.

Before public launch, test with authorised handsets and test payment credentials. Confirm menu, kerbside vehicle details, duplicate webhook handling, expired link recovery, verified payment, one kitchen ticket and one receipt, arrival, staff takeover and STOP. Check the original app and chats remain available. Keep public ordering off pending acceptance.
