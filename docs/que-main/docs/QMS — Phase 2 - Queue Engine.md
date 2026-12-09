# QMS — Phase 2 - Queue Engine

## 1. Objective

Implement the Week 2 queue engine in `qms-app`. A receptionist should be able to open a queue, issue a walk-in token, call the next eligible customer, and record the outcome. Another authorized staff member should see the same queue after refreshing or signing in on a second device.

Build on Phase 1 organization onboarding, staff authentication, branch offerings, provider assignments, and organization terminology. The same workflow must work for a clinic and a salon. [Phase 1 foundation](<QMS — Phase 1 - Project Foundation.md>) · [Phase 1 implementation report](../qms-app/docs/implementation-status.md)

## 2. Staff workflow

1. An owner or admin creates a queue for an active branch-service offering and chooses its name, token prefix, and optional session capacity.
2. A receptionist signs in, selects the organization and queue, and opens a session for the branch’s current service date.
3. The receptionist adds a walk-in and receives a token number. The token appears in the waiting list and can be checked in during creation or afterward.
4. The receptionist chooses an eligible provider and selects **Call next**. Staff can recall the customer, start service, complete it, or record an exception.
5. The receptionist resolves remaining tokens and closes the session. Staff can look up completed sessions and token histories.

## 3. Technical stack and module boundaries

- Add a NestJS queue module under `apps/api/src/modules/queues`. Keep session rules, token transitions, and transaction boundaries in the API.
- Add the Prisma models and migration in `packages/database`. PostgreSQL owns queue state, token numbering, and event history.
- Put API request validation and response contracts in `@qms/validation` and `@qms/types` where they are shared with the web app. Keep database models internal to the API and database package.
- Reuse the protected organization workspace, cookie-authenticated API client, TanStack Query, and existing queue screens in `apps/web`. Use polling for staff updates in this phase.
- Use the current workspace dependencies, Docker Compose, and GitHub Actions workflow. [Repository architecture](../qms-app/docs/architecture.md)

## 4. Queue configuration and sessions

- Start with one queue per `BranchService`. Eligible providers come from active `ProviderAssignment` records for that offering. Several eligible providers can serve the same waiting list.
- Store the queue name, token prefix, optional maximum tokens per session, and whether check-in is required. Opening a session snapshots its prefix, capacity, check-in policy, and branch time zone so later edits apply to subsequent sessions.
- Open sessions manually. Derive `serviceDate` on the server from the branch’s IANA time zone and store it as a database date. Store event timestamps as `timestamptz`. A session that crosses midnight keeps the date on which it opened.
- Allow one `OPEN` or `PAUSED` session per queue. After it closes, staff can open another session on the same day with a new ordinal for morning and evening operations.
- Pausing blocks walk-in issuance and **Call next**. Staff can check in or resolve existing tokens and finish an already called visit. Closing requires every token in the session to have a terminal status. A closed session is read-only.
- Queue and offering eligibility govern opening sessions and admitting new tokens. If a provider or assignment becomes inactive, block new work for that provider. Staff can reassign waiting tokens and finish or resolve existing work. Allow an existing session to be resolved and closed after catalog deactivation.

## 5. Database model and constraints

| Model          | Purpose and fields                                                                                                                                                                                                                  |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Queue`        | Organization and branch-service relationship, name, prefix, optional capacity, check-in policy, status, and timestamps.                                                                                                             |
| `QueueSession` | Organization, queue, local service date and daily ordinal, status, policy snapshot, open and close timestamps, next token number, and a revision for staff actions.                                                                 |
| `Token`        | Organization, session, sequential number and display label, source, customer name, optional contact phone, optional provider, status, check-in time, waiting order timestamp, lifecycle timestamps, and token issuance request key. |
| `TokenEvent`   | Organization, token, actor, action, prior and resulting status where applicable, optional structured reason, and timestamp. Record creation, check-in, assignments, and recalls as well as status changes.                          |

- Follow the existing UUID and tenant-scoped composite key conventions. Enforce that queues belong to their offering, sessions belong to their queue, and tokens and events belong to their respective parent in the same organization. Scope any token provider assignment to the same branch and service.
- Enforce one queue per offering, one session ordinal per queue and service date, and one token number per session. Use partial unique indexes for one active session per queue and one `CALLED` or `IN_SERVICE` token per provider across the organization. [PostgreSQL partial indexes](https://www.postgresql.org/docs/17/indexes-partial.html)
- Reset numbering to `1` for each session. Keep the number and display label stable through requeueing and configuration edits. Include the prefix and daily session ordinal in the display label so two sessions on the same date can use separate labels. Use the internal token ID for API lookups.
- Index tenant-scoped foreign keys and the actual read paths for the waiting list, token history, and event timeline. Preserve historical references when catalog records are archived.
- Use append-only token events for the operational timeline. Use the existing audit log for queue configuration and session actions where applicable.

## 6. Token lifecycle

| Action                 | Allowed change                                                                                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Issue walk-in          | Create a `WAITING` token in an open session. Record source `WALK_IN`.                                                                                         |
| Check in               | Record `checkedInAt` on a waiting token. A repeated check-in returns the existing timestamp.                                                                  |
| Assign or reassign     | Set or clear the provider on a waiting token. An assigned provider must be eligible for the offering.                                                         |
| Call next              | Move the oldest eligible `WAITING` token to `CALLED` and assign it to the selected provider.                                                                  |
| Recall                 | Keep the token `CALLED` and append a recall event.                                                                                                            |
| Start                  | Move `CALLED` to `IN_SERVICE`.                                                                                                                                |
| Complete               | Move `IN_SERVICE` to `COMPLETED`.                                                                                                                             |
| Skip                   | Move `CALLED` to `SKIPPED` and free the provider.                                                                                                             |
| Requeue                | Move `SKIPPED` to the end of the waiting list. Preserve the original token number.                                                                            |
| Cancel or mark no-show | Allow cancellation from `WAITING`, `CALLED`, or `SKIPPED`. Allow `NO_SHOW` from `CALLED` or `SKIPPED`. Record the reason and free the provider if applicable. |

`COMPLETED`, `CANCELLED`, and `NO_SHOW` are terminal. When check-in is required, **Call next** considers only checked-in tokens. Among tokens assigned to the selected provider or still unassigned, use first-in, first-out order by entry into the waiting list, with the token number as a tie-breaker. Requeueing updates the waiting timestamp.

## 7. Concurrency and retries

Open sessions under a queue-row lock so two requests cannot allocate the same daily ordinal. Serialize mutations within each active session with a short PostgreSQL transaction and a session-row lock. Where an operation locks several records, take queue, session, and token locks in that order. Commit the state change and its event together. Keep network calls outside the transaction. [PostgreSQL row locks and deadlocks](https://www.postgresql.org/docs/17/explicit-locking.html)

- **Issue a token.** Under the session lock, check for a prior issuance with the same request key in that session, then validate session state, eligibility, and capacity. Increment the counter and insert the token and creation event atomically. Request replays return the original token after rechecking caller access. Reusing a key with different inputs returns `409`. Capacity counts issued numbers, including tokens subsequently cancelled.
- **Call next.** Require the revision from the staff member’s current session view. Each committed session or token change increments this revision. Under the lock, reject stale revisions, check provider availability, and select the next eligible token on the server. If two sessions try to call a customer for the same provider, the active-token unique index gives one operation a conflict and rolls back its changes.
- **Resolve or close.** Check the current state under the same lock as issuance and call-next. Return a conflict when a competing change invalidates the requested action. The web app refreshes before letting staff retry a call with a new revision so an ambiguous response cannot silently call another customer.

## 8. Multi-tenancy and permissions

| Role                   | Phase 2 queue access                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------------------- |
| `OWNER`, `ADMIN`       | Configure queues, operate sessions and tokens, view history.                                    |
| `RECEPTIONIST`         | Operate sessions and tokens and view history in active organizations where they hold this role. |
| `SERVICE_PROVIDER`     | Existing assignment access. A provider-operated queue workspace is deferred.                    |
| Platform `SUPER_ADMIN` | Tenant queue access follows the role on an active organization membership.                      |

Reuse the organization permission guard and require the verified organization ID in every lookup, list, action, and mutation. Validate nested session, token, and provider IDs against their expected parent. Return `403` for missing access and `404` for a missing resource within an authorized scope.

Collect the minimum walk-in data needed at the desk. Make the phone number optional and mask it in normal list responses. Keep names and phone numbers out of event payloads and logs. [Existing authentication and role model](../qms-app/docs/authentication-authorization.md)

## 9. REST API and OpenAPI

Place the following routes under `/api/v1/organizations/:organizationId` and reuse the existing validation, pagination, and error envelope.

| Operation                                          | Proposed route                                                                                              |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| List or create queues                              | `GET /queues`, `POST /queues`                                                                               |
| Read or update configuration                       | `GET /queues/:queueId`, `PATCH /queues/:queueId`                                                            |
| List sessions or open a session                    | `GET /queues/:queueId/sessions`, `POST /queues/:queueId/sessions`                                           |
| Read session snapshot or change session status     | `GET /queue-sessions/:sessionId`, `POST /queue-sessions/:sessionId/actions`                                 |
| List tokens or issue a walk-in                     | `GET /queue-sessions/:sessionId/tokens`, `POST /queue-sessions/:sessionId/tokens`                           |
| Call next                                          | `POST /queue-sessions/:sessionId/call-next`                                                                 |
| Read a token and its timeline or perform an action | `GET /queue-sessions/:sessionId/tokens/:tokenId`, `POST /queue-sessions/:sessionId/tokens/:tokenId/actions` |

The session snapshot should include the current revision, eligible providers, server-derived counts, and the current token per provider. Token lists support status and provider filters, and session lists support service-date filtering. Use `400` for invalid inputs and `409` for stale revisions, impossible transitions, busy providers, or full or closed sessions. Treat an empty eligible waiting list as a successful call-next result with no token. Document these outcomes and the issuance request key in Swagger. [Existing API conventions](../qms-app/docs/api-conventions.md)

## 10. Frontend integration

- Reuse the design-aligned **Live Queue** and walk-in drawer, queue configuration, operational overview, and token history views. Query real branches, offerings, eligible providers, sessions, and tokens for the selected organization. Apply the existing organization terminology throughout.
- Replace the sample queue store as the data source for connected staff screens, including queue counts shown by the workspace shell. Give queues with no data a real empty state. Reserve labelled sample previews for features scheduled for later phases.
- Key TanStack Query data by organization and queue or session. Poll the active staff view, refresh after mutations and when returning to the tab, and keep the last known result visible during transient failures. Display when the view needs refreshing. Let the server choose and confirm the called token before updating the UI.
- Cover loading, empty, paused, closed, full, busy-provider, stale-state, and permission-denied states. Disable the action while a request is pending and reuse the walk-in request key for a retry. Preserve the form after a failed submission.
- Keep **Add walk-in**, **Call next**, **Start**, and **Complete** usable on a reception tablet. Keep preview estimates and notification indicators out of the live operational results until those values have real data sources. [Queue and walk-in design](design-requirements.md#10-live-queue-management--primary-operational-screen)

## 11. Seed data and local verification

Reuse the clinic and salon fixtures and their existing staff accounts. Make queue fixture creation repeatable and use only synthetic data. Open new sessions and issue tokens through the API during tests so transitions and numbering exercise production code. Preserve existing seeded credentials and operational data across reruns.

Verify the migration on both an empty database and one migrated through Phase 1. Confirm the current local PostgreSQL and Redis setup works with the new module and that Phase 1 onboarding still passes. [Local development guide](../qms-app/docs/local-development.md)

## 12. Testing and CI

| Check                       | Required coverage                                                                                                                                                                                                                                         |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain rules                | Allowed and rejected transitions, FIFO and checked-in eligibility, requeue order, capacity, and service dates at local midnight.                                                                                                                          |
| PostgreSQL integration      | Concurrent session opens, concurrent token issuance with unique sequences, same-key retries, conflicting call-next requests, one active token per provider across queues, and issue versus close. A rolled-back write leaves no event or consumed number. |
| Tenant and role integration | Cross-organization IDs, unrelated provider assignments, inactive offerings, denied configuration writes by receptionists, and access after membership removal.                                                                                            |
| Browser workflow            | As a receptionist, open a queue, add and check in a walk-in, call, start and complete service, and find the persisted event history after reload. Verify a second browser session sees the committed state.                                               |
| Regression and CI           | Keep Phase 1 smoke tests green. Run `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm db:test`, `pnpm build`, and `pnpm test:e2e`.                                                                                                   |

## 13. Implementation order

1. **Database and configuration.** Create the queue, session, token, and event migration. Add queue configuration, tenant permissions, and session open, pause, resume, and close endpoints. Verify tenant-scoped foreign keys and upgrade from Phase 1.
2. **Walk-in and calling.** Implement issuance, request replay, check-in, FIFO calling, and start and complete actions. Prove concurrent issuance and calling against PostgreSQL before connecting the UI.
3. **Reception workspace.** Connect the Live Queue and walk-in drawer to the API, replace sample data on operational surfaces, and verify the full walk-in flow in the browser.
4. **Exceptions and history.** Implement recall, skip, requeue, cancellation, no-show, waiting-provider reassignment, and token history. Cover conflicts and update the API and local demo documentation.

Start implementation on a feature branch from the latest `origin/staging`. Review and merge each completed change into `staging` through a PR after its checks pass. [Repository workflow](../qms-app/AGENTS.md)

## 14. Acceptance criteria

- An owner can configure a queue for an existing offering. A receptionist can run it without permission to change its configuration.
- Clinic and salon staff can issue, call, serve, and complete walk-ins using their organization’s terms. Token state and its event history persist across refreshes and staff sessions.
- A queue accepts multiple sessions on a service date, with one active session at a time. Staff can pause, resume, and close sessions without losing outstanding tokens.
- Concurrent actions preserve token numbering, waiting order, provider availability, and matching event history. A rejected or retried action does not create duplicate work.
- Tenant boundaries hold for queue access, session lookup, provider assignment, token actions, and history. Existing Phase 1 flows pass CI.

## 15. Later phases

- Phase 3 adds public booking, QR entry, opaque public tracking links, realtime updates, and the TV display. Those views will use the same session and token rules through customer-facing APIs.
- Phase 4 adds WhatsApp delivery, templates, notification rules, and workers using committed token events.
- Schedule recurring sessions, provider-operated queues, manual priority, cross-queue transfers, wait-time estimates, and advanced analytics as separate follow-up work. [Original milestone handoff](foundation-plan.md#handoff-to-later-weeks)
