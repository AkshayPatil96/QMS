# QMS — Phase 3 - Customer Booking and Live Queue

## 1. Objective

Implement the Week 3 customer experience in `qms-app`. A patient can scan a clinic’s QR code, join its active queue from a phone, and follow their token through service. The receptionist handles that token in the existing Live Queue. A reception TV shows the same calls with a display-specific set of fields.

Start with one branch, one queue, and a complete booking-to-service test. Then verify the same workflow for a salon. Public booking reserves a place in the current session. The existing organization, branch, offering, provider assignment, and receptionist roles apply. [Phase 2 queue plan](<QMS — Phase 2 - Queue Engine.md>) · [Implementation status](../qms-app/docs/implementation-status.md)

## 2. End-to-end workflow

1. The owner enables online booking for an eligible queue and prints its booking QR code. They create a display link for the reception TV.
2. The receptionist opens the queue session. The patient visits the clinic’s public page by QR or direct link and selects a branch, service, and optionally a provider.
3. The patient submits their name and an optional contact number. QMS confirms their token and gives them a private tracking link.
4. At arrival, the receptionist opens the token and checks the patient in. The patient can see their current status and how many eligible tokens are ahead when that number is meaningful.
5. The receptionist calls the next eligible token, starts service, and completes it. The tracking page and reception TV update as the session changes.
6. The receptionist can find the booking, call, and outcome in token history. The patient can view the final status until their tracking link expires.

## 3. Technical approach

- Keep the queue engine in NestJS and PostgreSQL. Add a public queue API that reuses Phase 2 token issuance, state transitions, and transaction rules. Use the current Prisma database package and Redis infrastructure.
- Keep staff reads and writes behind the existing cookie and organization guards. Public requests use purpose-built DTOs that exclude internal staff and customer data.
- Use Next.js for the customer and TV pages. Keep the route shells server-rendered and use client components for the booking form, tracking link, and live subscriptions.
- Use REST snapshots as the source of truth for displayed state. Use Socket.IO to signal that a snapshot needs refreshing. Add named dependencies when implementing these features and pin them through the workspace lockfile. [Repository architecture](../qms-app/docs/architecture.md)

## 4. Publication and queue eligibility

- Add an owner/admin **Allow public booking** control per queue, defaulting off for existing and newly created queues. Only surface explicitly published offerings for active organizations, branches, services, and queues.
- Show operational availability for published queues. Intake requires an open session with capacity. Paused, full, or unopened queues show their current state and keep the **Join queue** action disabled.
- Support an unassigned token through **First available** and allow a specific provider only when their assignment and provider account record are active for the selected offering. Recheck eligibility when the patient submits.
- Make disabling public booking take effect for new requests. Already-issued tokens remain in the session and their tracking links keep their normal lifetime while the organization is active.
- Use the existing session capacity for both staff and online intake. Keep public bookings unchecked until a receptionist confirms arrival. The existing session check-in policy determines whether a waiting token is callable.

## 5. Persistence and migration

| Existing or new record | Phase 3 change                                                                                                                                                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Queue`                | Store the public booking setting and keep its branch-service relationship.                                                                                                                                              |
| `Token`                | Add a public booking source and optional tracking key hash and expiration. Preserve lookup, numbering, timestamps, and replay behavior for staff walk-ins.                                                              |
| `TokenEvent`           | Distinguish staff and customer actors. Keep the staff membership foreign key and require it for staff events. Allow a customer event without a staff ID, and update the history contract to represent both actor types. |
| `DisplayScreen`        | Store the tenant and queue, display name, single or multiple-provider layout, QR visibility, access key hash, and active state. Scope the queue foreign key to the organization.                                        |

- Use an additive migration. Backfill existing token events as staff events. Keep existing tokens, sessions, and queue configuration usable after upgrade.
- Use PostgreSQL to enforce tenant relationships, unique key hashes, and the existing session-number and issuance-key constraints. Index display and tracking lookups and preserve the waiting-list index used by Phase 2.
- Derive the tracking credential from the token ID with HMAC-SHA-256 and a versioned tracking secret separate from staff authentication. Store its hash and key version so an identical booking retry can reconstruct the same private link. Maintain the relevant key version until its links expire. Give booking tracking links an initial lifetime of 48 hours from issue.
- Use one public booking token source for intake. Record QR as an optional entry channel for staff history. A QR marker is attribution and grants the same access as the public booking page.

## 6. Issuance and retries

- Resolve the organization and queue from the published offering on the server. Bind the request to the session the form showed. When that session has been replaced or is unavailable, refresh availability and ask the customer to review it again.
- Reuse the queue and session locks from Phase 2. In one transaction, check booking eligibility and capacity, allocate the next number, write the token and event, and increment the session revision. Staff and public bookings may compete for the final slot, with one successful commit.
- Require an unpredictable `Idempotency-Key` for each booking intent. Scope replay to the same organization, session, and public issuance path. Check for a committed matching request before rejecting intake for a closed or replaced session. A retry with the same normalized payload returns the same token and tracking link while the link is valid. A changed payload with the same key returns a conflict. Include the issuance channel in the replay comparison so public requests cannot replay staff-issued tokens.
- Keep submission fields and the same request key in memory after a network failure. Encourage the customer to retry the original request before starting a new one. Use rate limits for repeated requests with different keys.

## 7. API and access

All endpoints use `/api/v1`. Document request, response, and error examples in OpenAPI.

| Operation                              | Proposed endpoint and access                                                                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read the clinic and bookable offerings | `GET /public/organizations/:slug/booking` with public fields and current availability.                                                                  |
| Join an open queue                     | `POST /public/organizations/:slug/bookings` with an `Idempotency-Key`, selected offering and session, and customer details.                             |
| Read a private token                   | `GET /public/tracking` with the token’s tracking credential in the authorization header.                                                                |
| Cancel a waiting token                 | `POST /public/tracking/cancel` with the same tracking credential and the existing cancellation transition.                                              |
| Configure reception displays           | Tenant-scoped display routes guarded by owner/admin permission. Staff in the organization can see display metadata according to their workspace access. |
| Read a display                         | `GET /public/displays/snapshot` with a display credential that resolves to exactly one display and its queue.                                           |

- Keep public requests independent of staff cookies. Use `404` for a missing public listing or invalid/revoked link. Show an expired-link state when a known tracking credential has passed its expiry. Use `409` for changed availability or a rejected transition and `429` for rate limits.
- Apply Redis rate limits to booking, link lookup, cancellation, and socket connections. Validate deployment proxy and origin settings before trusting caller IPs. Give public pages a clear recovery action when a request is limited.
- Build staff, tracking, and display projections separately. Keep customer contact details, staff-only notes, event actors, idempotency keys, and private tracking credentials out of display responses and socket frames. Keep credentials out of request URLs, application logs, and browser storage.

## 8. Live updates and recovery

- Authorize every Socket.IO subscription using the corresponding tracking or display credential. Resolve room membership on the server. Enforce the expected frontend origin on the handshake and apply credential, expiry, and revocation checks.
- Publish a queue-changed signal after a committed change. Cover token creation, check-in, assignment, call, recall, service, cancellation, and session open, pause, resume, and close. The signal carries no token details. Clients refetch their own authorized snapshot. Compare revisions within the same session and clear the previous session’s display state when a new session opens.
- Refetch on first subscription, reconnect, browser focus, and a modest fallback interval. Socket.IO delivery can miss a signal during disconnection, so snapshots recover the committed state. Show reconnecting or stale status during outages and clear live data when the credential becomes invalid. [Socket.IO delivery guarantees](https://socket.io/docs/v4/delivery-guarantees/)
- Start with one API instance in local development. If the staging deployment runs multiple API instances, configure and verify a supported adapter and transport routing before relying on cross-instance updates. Keep the REST fallback active in both configurations. [Socket.IO Redis adapter](https://socket.io/docs/v4/redis-adapter/)

## 9. Customer pages and QR code

- Connect the existing `/c/[slug]` and booking form to the published catalog. Use the organization’s terminology and branding, branch address, and current intake state. Skip redundant selectors when there is one choice.
- Use the supplied design’s form, confirmation card, status badges, and mobile layout. Ask for a customer name and an optional phone number. Keep form values available while the customer corrects validation or availability errors.
- Show the assigned token, branch, service, and next steps on confirmation. Offer **Track my token**, **Copy tracking link**, and directions when there is a branch address. Use a real QR-encoding library in the existing QR settings screen and support a print-friendly clinic or queue link.
- Point the printed QR at the public booking page. It can preselect a branch and service while the page still verifies availability. Test the actual printed or rendered code with a phone or QR decoder.
- Replace public sample routes with live behavior as each feature ships, and keep any retained mock preview visibly labelled. Use the existing QMS styles and components. [Customer and display design](design-requirements.md#part-d--customer-portal) · [QMS design system](<../design template/qms-design-system.html>)

## 10. Private tracking

- Use a shareable link such as `/t#token=<tracking-key>`. Read the credential from the fragment in the browser and send it only to the authorized tracking API and socket handshake. Reloading or reopening the original link should work until expiry.
- Show the patient’s token label, branch, service, session status, arrival status, and last successful update. Show an ahead count from the same ordered, eligible waiting set used by **Call next**. For appointment-free public bookings that still need check-in, prompt the patient to check in at reception before showing a callable position.
- Clearly distinguish waiting, called, in service, skipped, completed, cancelled, and no-show. Highlight the token and configured directions when called. For a paused session or a lost connection, show the last view with a clear status and a refresh action.
- Let the patient cancel their own waiting token after confirmation. Keep check-in, recall, reassignment, and the remaining lifecycle actions in the staff workspace.

## 11. Reception TV display

- Let owners and admins create a named display for a queue. Issue a separate revocable display link such as `/display#key=<display-key>` and let managers rotate it when needed. Keep the link independent of the currently open session so the TV can follow the queue across shifts.
- Reuse the reference’s high-contrast 16:9 design and prominent token numbers. Support a single serving card and a grid for several providers on one queue. Show public provider or counter labels and a short list of eligible upcoming token numbers. Show a shared waiting list once when several providers can take the same token.
- Show branch-local time and session state, including paused and closed views. Allow a booking QR code on the TV when the queue is published. Keep configuration and session controls in the signed-in staff workspace.
- Display only token labels and public location or service details. Handle invalid or revoked screen links and connection outages with readable states that a receptionist can act on.

## 12. Receptionist integration

- Show **Online booking** and QR entry in the existing token table and history. Keep public and staff-issued numbers in one waiting list. Make unchecked online arrivals easy to find in **Live Queue**.
- Reuse the existing **Check in**, **Call next**, **Start service**, and **Complete** actions. Keep receptionist settings restrictions and the existing staff invitation flow.
- Show customer cancellation in token history and remove the token from the waiting list on refresh. Preserve current behavior for clinic and salon walk-ins.

## 13. Verification and CI

| Check                  | Required coverage                                                                                                                                                                                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Migration and database | Upgrade verified Phase 2 data. Race public and staff issuance for one remaining slot. Verify unique numbering, same-key retries, actor constraints, and rollback without a partial token or event.                                                                              |
| Public API and privacy | Reject inactive or unpublished offerings, spoofed providers, stale sessions, duplicate keys with different inputs, and invalid or expired credentials. Verify every display projection excludes personal details.                                                               |
| Tracking and realtime  | Check waiting position, cancellation, and lifecycle changes. Drop the connection, make changes as staff, and verify reconnect or fallback recovers the latest committed state. Check display replacement and revocation.                                                        |
| Browser and QR         | Use three contexts for customer, receptionist, and TV. Scan or decode a real QR, complete a booking, check in, call and complete service. Verify the customer’s status and TV token label update. Run on mobile and desktop, and keep existing Phase 1 and Phase 2 flows green. |
| Workspace CI           | Run formatting, lint, type checks, unit tests, PostgreSQL and Redis integration tests, builds, and Playwright against disposable services.                                                                                                                                      |

## 14. Staging checkpoints

1. **Public issuance and tracking API.** Add the migration, publication control, shared issuance, replay handling, tracking credentials, and integration tests.
2. **Customer booking and QR.** Connect the customer pages, add URL and QR sharing, connect staff booking labels, and verify booking-to-completion with REST snapshots.
3. **Live tracking and TV.** Add authorized subscriptions, snapshot recovery, display management, and the customer–receptionist–TV browser test.

Start each checkpoint on a new feature branch from the current `origin/staging` after the previous PR merges. Merge after its checks pass. Keep the README and local demo instructions current with the shipped routes. [Repository workflow](../qms-app/AGENTS.md)

## 15. Acceptance and later phases

- A clinic owner can publish a queue and use a working QR code. A patient can book without a QMS account. The receptionist can check in, call, and complete that real booking alongside walk-ins.
- The patient can safely retry a booking, open their own private link after reload, cancel their waiting token, and recover live state after a disconnect. The reception TV follows session changes and never shows names or phone numbers.
- Unpublished queues, other tenants, and revoked or expired credentials are rejected by the API. Phase 1 onboarding and Phase 2 walk-in scenarios still pass CI.
- Phase 4 adds consent-based WhatsApp delivery and uses committed token events for notifications. Scheduled appointments, wait-time estimates, customer self-check-in, and advanced analytics are follow-up work. [Milestone handoff](foundation-plan.md#handoff-to-later-weeks)
