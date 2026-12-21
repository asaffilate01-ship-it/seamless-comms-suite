# Omniqora Screens commissioning

## Deployment boundary

Deploy the paired player and editor together with both tracked Screens migrations, in timestamp order. Do not expose the first migration by itself. The second migration restricts activation, registration and playback to provisioned organisations. Check backups, test in a disposable project and verify that anon and authenticated roles cannot execute either internal routine. Use a maintenance window or deploy both migrations before publishing. Keep the existing Dishbee menu player and collection queue operating independently.

1. Provision a short-lived pilot in oq_screen_plans through the platform's trusted administration process. Set the approved tenant, expiry, capacity and enabled flag. Never place a service key on a display. There is no seed or self-grant. Set up two separate tenant admin accounts for verification.
2. In Operations & Screens → Omniqora Screens, register a display and create a distinct audience for each location and visibility level. Everyone in that group receives the same public content. Open /screens-player on a dedicated browser or managed Android profile. Pair within ten minutes. A code reserves one seat until used or expired. Revocation frees the seat.
3. Draft a public notice and set local start and end times. The optional daily interval uses the editor's IANA time zone and cannot span midnight. Use two notices for overnight periods. Submit, then have another owner or administrator review the actual content and audience. Withdrawal is immediate at the server. Connected players normally poll every ten seconds. Cached normal messages can remain on disconnected devices for up to five minutes, bounded by the last received schedule and licence. This is unsuitable for emergency services, stock, customer identifiers or real-time prices.
4. Review the number of devices reporting a visible browser render. This is a device assertion. It cannot establish physical display health, human attention or sales. Check the actual screen, media, contrast and fonts at viewing distance. Disconnect the test device when finished. To disable distribution, switch off the plan, withdraw notices and revoke affected devices.
5. Rehearse network loss, licence expiry, cross-tenant denial, daylight saving time changes, approval separation and disconnection before a pilot. Use only approved physical screens. Keep teaching, KDS, order, dispatch and payment systems isolated.

## MealDeck Luton first pilot

Use the dedicated mealdeck-luton workspace and a single display in a Luton-only audience. Keep the kitchen and collection screens on their existing players. Use two separately authorised accounts to create and review a notice. Choose **Use live MealDeck Luton menu**. The reviewed template combines the exact headline and message with no priority or media. Changing these values returns to static text. An approval covers the changing public prices, so inspect the preview before approving.

The board reads the MealDeck public menu every 25 seconds while visible. It shows up to four fixed-price Load’d sides. It excludes promotions and configurable options. Disconnect the network and verify prices disappear. A feed older than one minute or a failed request also removes prices. Confirm a scan opens the MealDeck menus page with the luton_pilot campaign tag. This tag alone cannot prove an order or conversion. Withdraw the notice if the source changes location or includes other sites. Verify the withdrawal on the physical screen before ending the trial.

## Product connections

Connect suggestions read up to 200 recent incoming event labels through the current user's RLS scope. No recipient, contact information, order ID, free text or source payload is used. Product installations must already have an approved Connect binding and produce authorised events. There is no automatic backfill or publication. A suggestion becomes an operator draft only after selection. A withdrawn product assignment does not automatically withdraw operator text.

| Product | Supported example |
|---|---|
| MealDeck, Dishbee and Café 1 EPOS | order.ready |
| Dishbee+ | marketplace.order.ready |
| Dulcis | collection.ready |
| UniPathway | trial.reminder, class.rescheduled |
| SkillFinch | course.reminder |
| LessonAhead | lesson.reminder |
| Haccora | checklist.overdue |
| MotoResQ | driver.arrived |
| EventPlanr | booking.confirmed |
| Quantminster | academy.session_released |

Verify a synthetic source event under the authorised scope and inspect the suggestion list. Never redirect the product's WhatsApp or operational queues. Products without an approved Connect contract need a separate binding and adapter. The existing Product assignments tab sends references through platform events. A recorded reference does not prove acceptance by the product.

## Creative Studio

Use an entitled Voxentri workspace for briefs. Only reviewed public image and video assets in the screens channel qualify. The public storage path is screens-public/{tenant UUID}/{immutable file name} on the approved Supabase project. Use a simple file name with letters, digits, underscore or hyphen and a png, jpg, jpeg, webp, mp4 or webm extension. Provision storage separately with operator-controlled uploads. Never upload restricted content or overwrite a reviewed object. The player checks the approved asset and URI on each fetch and preserves text when media is unavailable. Browser AI suggestions require a supported local model. Confirm numbers and translations manually.

## Subscription reconciliation

The standalone Node worker in services/screens-billing uses the Stripe SDK. Use a separate sandbox database and restricted read-only Stripe key for commissioning. Supply SCREENS_MODE (sandbox or live), SCREENS_STRIPE_KEY, SCREENS_DB_URL and SCREENS_DB_KEY via server secret storage. The database URL is the project origin. Each administrator-maintained plan maps exactly one tenant to one existing subscription, customer, expected price, edition and seat limit. Each subscription must use a single flat-rate item of quantity one. Reseller references are administrative only. Reconciliation cannot sell a subscription or change prices.

Run npm install in that directory, then npm test and node sync.mjs. The default is a dry run. Only an authorised scheduler should use the --apply switch. Review the mapping first. Refresh every 15 minutes, alert on any failures and check run duration. Grants expire within an hour without renewal. Invalid mappings fail without extending existing access. An operator suspension of a paid plan also requires stopping reconciliation for that mapping. The platform controls capacity. Lowering it blocks further registrations but requires manual revocation of surplus devices. Franchise and white-label displays read the public brand name from tenant branding.

## Regression testing

Use Node 24 in a disposable checkout with @electric-sql/pglite 0.6.3 available. Run node verification/screens/contract.mjs at the repository root. This creates isolated test roles, tenants and records inside an ephemeral database. The full application build, security suite and Supabase migration replay run separately in GitHub Actions.
