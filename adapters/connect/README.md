# Omniqora Connect product adapter

Install the module in a server process. The source product owns customer verification, stock, orders, bookings, refunds and permissions. Publish authoritative changes from a durable outbox. Use a stable event key per tenant, product and fact. Do not retry an uncertain response with a fresh key. An accepted message is awaiting provider receipts.

## Activation sequence

1. Replay the delivery-integrity and source-lease migrations together in staging. Check grants and existing client code that writes directly to messages, conversations or contact identity. Pre-existing threads require a fresh signed inbound before a free-text reply.
2. Provision the tenant, active product and time-bounded trial or active omniqora.connect service. Set an explicit positive dailySendLimit in the service configuration for automated dispatch. The counter resets at UTC midnight per product and external tenant. It measures reserved attempts, including failed provider calls. It does not charge a customer.
3. Require a verified connected product_connections row for that exact external workspace with communication_event capability. Inbound retrieval additionally requires connect.inbox, connectInbox true on the bearer binding, an explicit scope, an AI-enabled and inbound-enabled channel, and no human assignee. Configure a separate credential for each source workspace. Disable access by disabling the binding or suspending the service.
4. Use the exact Connect product key for channel registration. An alias also requires metadata.connectProduct on the Factory connection. The supported aliases are unipathways for unipathway, motoresq for all-road-aid and epos for dishbee. Use separate Dishbee tenant bindings for MealDeck and each Café 1 operator. Keep EventPlanr UK and Germany separate. Never treat Kindelo as a KinderStars alias. Nafsi retains its dedicated private command route.
5. Register approved template, language, contact, purpose and expiring permission evidence using the service-only grant table. STOP invalidates grants. START does not restore them automatically. Use generic portal notifications for children and protected documents. No automatic provider enrolment is included.
6. Test a synthetic message, then receipt, duplicate, opt-out, assigned conversation, expired token, stale acknowledgement and suspended subscription. Check the 30-day activity report in Product connections. Twilio sessions and Meta messages are separate units. No bill or payout is generated.

## Source worker

Call consumeOne with a durable handler that commits a unique event ID before resolving. The lease expires after 90 seconds. A failed handler requests bounded exponential retry. Acknowledge only after persistence. An external action requires separate source approval and must not be triggered by a model response alone. Treat message body as untrusted input. Do not log the payload. Do not enable inbound retrieval for sensitive workflows until the source privacy review is complete.

Rollback by disabling the affected binding and channel switches. Preserve receipts, reconcile uncertain provider IDs and restore one delivery owner per number. Do not roll back to an application that can substitute another sender.

## Staff access rollout

Apply 20261218183000 after both Connect migrations. Workspace owners and administrators have access to all senders. Agents and viewers start with no WhatsApp number grants. Before switching staff to the new inbox, the administrator must assign each staff member to their authorised number in Inbox → Manage number access. Verify the full membership ID before granting access. Revocation blocks new requests. A supervisor can take over an assigned thread after staff removal. Already displayed information cannot be recalled from a device.

The WhatsApp sender boundary applies to threads, messages, linked cases and contact visibility. CRM contact identity is still workspace-wide for a person who has used several permitted numbers. Keep legally independent operators in separate workspaces. Twilio session metadata is available to workspace administrators only. It does not enable automatic voice answering or agent replies from a Twilio sender.
