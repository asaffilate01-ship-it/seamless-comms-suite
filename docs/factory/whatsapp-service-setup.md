# Service replies and direct callbacks

In /app/whatsapp open Business setup and checkout routes. This is a catalogue and sender count, never proof of production delivery. In /app/inbox a writable conversation can offer reply drafts. Choosing a shortcut fills the composer only. Existing assignment, permission, consent, reservation and reply-window checks apply at send time. Do not paste customer-specific payment URLs into reusable drafts.

## Before attaching a number

Record the owning portfolio, app, WABA, sender ID and business phone. Keep provider credentials in the service's private configuration. Check the existing app subscription and other numbers in the WABA before any routing change. Confirm one inbound owner per number. Test the signed callback, replay handling, opt-out and delivery with an authorised recipient. Pause outgoing messages on discrepancies.

- Café 1 uses Omniqora product epos, location scope. For the St Albans menu shortcut only, set server variable CAFE1_ST_ALBANS_WHATSAPP_BINDING to a JSON array of three exact strings in order, workspace UUID, external EPOS tenant ID and branch ID. Missing or incorrect values suppress the shortcut. Confirm the public menu, opening rules, basket, collection and online payment path. Do not include court data.
- MotoResQ uses its dedicated direct integration. Only if a corresponding Omniqora channel is authorised for the dedicated workspace can the team insert the generic booking link. Never operate both callbacks for the same sender. Recheck coverage, quotes, settlement and actual dispatch inside MotoResQ.
- MealDeck Luton uses the direct ordering worker and a private expiring checkout. Verify the phone, WABA, worker scheduling, handoff secret, order approval and kitchen availability. Check duplicate attempts, paid status and kerbside handover. The central connector remains receipt-only.
- MoneyBridge uses its own /api/provider-callback/whatsapp handler and verified links. Confirm the actual production domain. Keep the FastRemit central key receipt-only. Require Meta eligibility and compliance review before any real use. Do not initiate transfers, collect payment instructions or share identity evidence through this inbox.
- Dishbee and school enquiry drafts do not reserve stock, seats or rooms. Confirm availability and identity at the appropriate venue or institution. Property messaging remains held pending a scoped permission model.

Run node --test verification/control-plane/service-replies.test.mjs under Node 24. Rollback by removing the optional branch binding and reverting the code. Do not erase prior delivery records.
