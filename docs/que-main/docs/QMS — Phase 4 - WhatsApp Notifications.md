# QMS — Phase 4 - WhatsApp Notifications

## 1. Objective

Send transactional WhatsApp notifications for opted-in customers using the WhatsApp Cloud API. Start with one connected pilot clinic. Customers can receive their booking confirmation, an approaching-turn alert, and their first call. The owner can configure these rules and see what happened to each message.

Start integration and template approval alongside development. Enable live delivery only after Phase 3 booking, check-in, tracking, and queue ordering work in staging and the approved templates have been verified with test recipients. Keep the booking, tracker, receptionist workspace, and TV display usable during a messaging outage. [Phase 3 plan](<QMS — Phase 3 - Customer Booking and Live Queue.md>)

## 2. End-to-end workflow

1. An operator connects an authorized WhatsApp sender to the pilot organization. The owner sees its connection status and approved templates in **Notifications**.
2. A customer opts in on the public booking form. For a walk-in, the receptionist records the customer's decision when issuing a token. The customer can join either way.
3. QMS records the committed action, evaluates the notification rule, and schedules eligible messages for delivery. The booking response returns immediately with the token and its normal tracking link.
4. QMS evaluates approaching-turn and call alerts as the queue changes. The worker rechecks eligibility before each send.
5. Meta sends delivery updates to QMS. The owner sees the latest status and any actionable failure in notification history. Customers can turn off WhatsApp messages from their private tracking page or by replying `STOP` to the sender.

## 3. Sender, templates, and environment setup

- Run the integration in `disabled`, `mock`, or `cloud` mode. Use mock delivery for local testing and CI. Use a Meta test sender and designated recipients for initial end-to-end tests, then verify the pilot sender before turning on live delivery.
- Configure the Cloud API version, sender registration, access token, webhook verification token, and app secret through the environment or secret store. Pin a supported Graph API version when implementing. Restrict sender registration to operators and map each provider phone number ID to one QMS organization. Keep credentials out of the tenant UI.
- Submit an approved-language template for each enabled rule. Track its Meta name, language, and approval state. Keep a rule disabled until its template is ready. Limit message content to token labels, public clinic names, and next steps the customer needs.
- Include a tracking button only for tokens with a private link and after verifying that the approved template and mobile clients preserve the Phase 3 URL fragment. Use an approved confirmation without a button for walk-ins without a private link. The booking confirmation screen continues to provide the private tracking link. [WhatsApp Business Messaging Policy](https://business.whatsapp.com/policy) · [Meta message templates](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-hsm/)

## 4. Consent and opt-out

- Use an unchecked opt-in control with the sender name and the types of messages the customer can expect. Require a valid country-aware phone number if the customer opts in. Normalize it to E.164 before matching or sending.
- Record consent time, collection source, version of the wording, and how it relates to the organization and token. For walk-ins, retain the recording staff member. Treat existing tokens and phone numbers as having no consent for this feature.
- Scope opt-out to the sending organization and recipient. Accept it on the private tracker and from a signed `STOP` webhook. Save it durably, suppress pending sends, and honor it on future bookings until a fresh affirmative opt-in is recorded. Check the current decision immediately before a provider call.
- Keep message parameters, raw webhook payloads, phone numbers, credentials, and tracking links out of application logs. Mask recipient numbers in staff-facing history. [WhatsApp Business Messaging Policy](https://business.whatsapp.com/policy)

## 5. Initial notification rules

| Rule               | Trigger and delivery condition                                                                                                                                                                                          |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Token confirmation | Issue a token with consent and a valid destination. Send once while the token is still waiting.                                                                                                                         |
| Turn approaching   | A waiting token has no more than the configured number of eligible tokens ahead. Start at five. Use the same ordering as Live Queue and apply the session's check-in policy. Send once while the token still qualifies. |
| Token called       | Commit the first call for the token. Send while the token is still in the called state. A recall does not send another alert.                                                                                           |

- Evaluate the approaching rule when committed queue changes can affect eligibility or position, including check-in, reassignment, cancellation, and another token leaving the waiting list. Evaluate it again when a paused queue resumes and suppress approaching alerts during the pause.
- If a customer is called before an approaching alert is sent, skip the approaching alert. Skip obsolete alerts for cancelled, skipped, completed, or no-show tokens. Respect organization and rule toggles at send time.
- Defer estimated-time alerts, pause and delay broadcasts, and inbound booking. Phase 4 only handles incoming messages needed for opt-out.

## 6. Persistence and reliable delivery

- Extend the existing Prisma package with tenant-scoped sender and rule settings, consent and suppression, delivery records, and a durable outbox. Use an additive migration with delivery disabled for existing organizations. Enforce same-organization relationships for queue and token references.
- Write the notification trigger to the outbox in the same PostgreSQL transaction as its queue change. Publish outbox entries to BullMQ after commit. Use the database to recover undispatched entries after a restart and rebuild pending work if Redis loses a job. Keep the queue transaction independent of Redis jobs and external provider requests.
- Run the notification worker separately from the NestJS HTTP process using the existing workspace and Redis. Reuse the authoritative queue rules and persist the send outcome. Use a database uniqueness constraint on organization, token, and rule, plus a stable BullMQ job ID so retries share a single logical delivery. Atomically claim the delivery in PostgreSQL before contacting the provider so only one worker can send it.
- Limit delivery per sender. Retry definitive transient errors with bounded backoff and surface permanent configuration or template failures. If a worker stops during a send or the provider result is ambiguous, mark the delivery unconfirmed pending reconciliation. Automatic retries cover cases where the provider is known to have rejected the request. [BullMQ idempotent jobs](https://docs.bullmq.io/patterns/idempotent-jobs)

## 7. Webhooks, API, and tenant access

- Add a public HTTPS Meta callback under the existing API. Use the verification token for the GET subscription challenge. For POST requests, verify `X-Hub-Signature-256` against the raw body with the app secret before processing. Resolve tenant scope from the configured sender ID.
- Persist a minimal status receipt before acknowledging it. Deduplicate repeated callbacks, correlate them to a provider message ID, and handle late or out-of-order updates without regressing confirmed delivery. Keep unmatched receipts available for reconciliation with a bounded retention period.
- Expose owner/admin routes for connection status, configured rules, templates, and paginated history. Allow a safe test-send action for operator-approved recipients. Add a token-scoped action for customer opt-out. Document permissions and response shapes in OpenAPI. [Meta webhook verification](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/)

## 8. Frontend and notification history

- Replace the sample **Notifications** screen with connection state, masked sender details, approved templates and previews, rule toggles, and the configurable approaching threshold. Indicate when messaging is disabled, needs configuration, or uses mock delivery.
- Show token label, rule, masked recipient, trigger time, and current outcome. Distinguish queued, provider accepted, sent, delivered, read, failed, skipped, and unconfirmed. Show sanitized failure details that help an owner or operator correct the problem.
- Show reception staff a token-level status if their role permits it. Keep tenant-wide messaging history and configuration in the owner/admin workspace. Follow the existing desktop and mobile QMS patterns. [Notifications design requirements](design-requirements.md#27-whatsapp-integration-settings) · [QMS design system](<../design template/qms-design-system.html>)

## 9. Verification

| Area                  | Required coverage                                                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Consent and access    | Omitted consent, invalid phone, revoked consent, signed `STOP`, re-opt-in, staff permissions, and cross-tenant isolation.                                           |
| Queue rules           | Online and staff-issued tokens, configured threshold, check-in policy, paused and resumed queues, calls, recalls, cancellations, and stale jobs.                    |
| Delivery              | Commit and rollback, worker restarts, duplicate or concurrent jobs, transient and permanent failures, unknown outcomes, and provider downtime.                      |
| Webhooks              | Challenge, rejected signatures, wrong sender, duplicate or out-of-order status, and a receipt arriving before the send response is recorded.                        |
| Browser and Cloud API | Complete booking through service in mock mode. With designated recipients, verify approved messages, the private link if included, a delivery callback, and `STOP`. |

## 10. Implementation order

1. Add sender and template settings, consent, suppression, and the outbox. Start Meta sender setup and template approval while mock development proceeds.
2. Implement the BullMQ dispatcher and worker, rule evaluation, provider adapter, and webhook reconciliation. Verify recovery and duplication scenarios before merging this checkpoint into `staging`.
3. Connect the customer, reception, and admin screens. Verify the full mock workflow and then the live staging sender. Record setup, troubleshooting, and disable steps in the operator runbook.

Start each checkpoint on a feature branch from the current `staging`. Verify it before merging through `staging`. [Repository workflow](../qms-app/AGENTS.md)

## 11. Acceptance criteria

- Demo Clinic can opt in an online booking and a walk-in customer. Each eligible booking receives the correct notifications, and the owner can trace their outcomes in history.
- Retried queue changes, duplicate jobs, and repeated webhooks preserve one logical notification per token and rule. Opt-out and stale queue states prevent further sends.
- Messaging can be disabled for the pilot sender without interrupting booking, staff queue operations, tracking, or reception displays.
- Staging verification records the template and sender status, the designated recipient test results, and how to pause or recover delivery.
