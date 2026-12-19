# Connect pilot acceptance

These are proposed mappings for isolated acceptance. No production route has been selected. Provision each source separately with an approved external workspace, tenant, scope, credential, expiry and explicit communication_event capability. For an alias set the connection metadata field connectProduct to the exact bridge key. A connection bound to an alias cannot also authorise the parent key. Use a separate tenant if the parent and pilot need different external workspaces.

| Pilot | Factory key | Bridge key | First receipt |
| --- | --- | --- | --- |
| MealDeck via Dishbee | dishbee | mealdeck | order.ready |
| UniPathway | unipathway | unipathways | trial.confirmed |
| EventPlanr | eventplanr | eventplanr | booking.requested |
| Kindelo | kindelo | kindelo | portal.notice_ready |
| MotoResQ | all-road-aid | motoresq | recovery.accepted |
| Haccora | haccora | haccora | compliance.alert |
| Formation Genie | formationgenie | formationgenie | filing.reminder |
| Lawquo | lawquo | lawquo | portal.notice_ready |

The MealDeck, Formation Genie and Lawquo pilot contracts accept opaque routing IDs, a unique request ID and an event label only. They refuse recipient details, message content, metadata fields and inbox consumption. No orders, filings, legal instructions or customer deliveries are authorised. Confirm the MealDeck hierarchy with its owner before configuring it. A standalone MealDeck deployment would need an independent assignment and explicit mapping change.

Run the manifest and hosted rehearsal checks before deployment. Confirm the 0008 empty-connection guard, then configure a disabled test bridge. With synthetic data and a separately authorised sandbox binding, check a queued receipt, repeat the same event ID and verify a single record. Confirm another tenant, external ID, alias, expired credential and suspended assignment are denied. Stop on mismatches. Disable the bridge and preserve receipts for investigation. A queued receipt does not establish delivery, consent, provider availability or successful source-side processing.
