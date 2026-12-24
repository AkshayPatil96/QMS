# Queue API

All routes below use `/api/v1/organizations/:organizationId`. Sign in with the existing staff session cookies and use the browser’s configured trusted origin for writes. Owners and admins can configure queues. They can also open, operate, and close sessions alongside receptionists. The API checks the current organization membership on every request. [API conventions](api-conventions.md)

## Queues and sessions

| Method and path                           | Request and result                                                                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `GET /queues`                             | List queues with optional `branchId`, `serviceId`, `status`, `sortBy`, `sortOrder`, `page`, and `limit`.                  |
| `POST /queues`                            | Create a queue with `branchId`, `serviceId`, `name`, and `tokenPrefix`. Optionally set `maxTokens` and `requiresCheckIn`. |
| `GET /queues/:queueId`                    | Get queue configuration.                                                                                                  |
| `PATCH /queues/:queueId`                  | Change `name`, `tokenPrefix`, `maxTokens`, `requiresCheckIn`, or `status`. Use `null` for unlimited capacity.             |
| `GET /queues/:queueId/sessions`           | List sessions with optional `serviceDate` (`YYYY-MM-DD`), `status`, `sortOrder`, `page`, and `limit`.                     |
| `POST /queues/:queueId/sessions`          | Open a session for today in the branch’s time zone. Send an empty request body.                                           |
| `GET /queue-sessions/:sessionId`          | Get the session, revision, eligible providers, per-status counts, and called or in-service tokens for this session.       |
| `POST /queue-sessions/:sessionId/actions` | Send `{ "action": "PAUSE" }`, `RESUME`, or `CLOSE`. Returns the updated session.                                          |

Queue creation requires an active branch-service offering. The token prefix uses one to eight uppercase letters or digits. Session opening copies the queue configuration and branch time zone. A later edit applies to future sessions. The service date stays fixed through midnight, and another session opened the same day receives the next ordinal.

The queue list includes the branch and service names, offering status, and any active session’s ID, status, and waiting count. The workspace uses these summaries to show live counts across queues.

Only one open or paused session can exist per queue. An attempt to open a second session, change a closed session, or close one with unresolved tokens returns `409`. Staff can resolve active sessions after the queue is deactivated.

### Plan checks

Creating a queue and opening a session need Tokens or Appointments in the organization's plan. Issuing a token needs Tokens. When the plan is paused or the feature is off, these return `409` and the scheduler opens no sessions. Everything else keeps working: calling, completing and closing a session that is already open, history, analytics, tracking pages and the TV display. A retry with the issuance key of a token given earlier still returns that token. [Subscriptions spec](superpowers/specs/2026-12-24-subscriptions-design.md)

## Walk-ins and token history

| Method and path                                           | Request and result                                                                                                                                                                    |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /queue-sessions/:sessionId/tokens`                   | List tokens with optional `status`, `providerId`, `sortOrder`, `page`, and `limit`. Filtering by `WAITING` defaults to queue order. Other lists default to newest token number first. |
| `POST /queue-sessions/:sessionId/tokens`                  | Issue a walk-in with `customerName` and optional `customerPhone`, `providerId`, and `checkIn`. Include a UUID in `Idempotency-Key`. Returns the token with `201`.                     |
| `POST /queue-sessions/:sessionId/call-next`               | Send `providerId` and the `revision` from the session snapshot. Returns `{ token, revision }`. `token` is `null` when no waiting token is eligible.                                   |
| `GET /queue-sessions/:sessionId/tokens/:tokenId`          | Get a token and its staff action history in revision order.                                                                                                                           |
| `POST /queue-sessions/:sessionId/tokens/:tokenId/actions` | Send an `action` and any associated fields. Returns the updated token.                                                                                                                |

Use the same issuance key and inputs when retrying a walk-in. The API returns the same token identity, including after the session closes. The same key with different inputs returns `409`. Cancelled and no-show tokens still count toward the session’s issuance limit. Phone numbers accept seven to fifteen digits with an optional leading `+`. Responses show only the last four digits of a provided phone number, and events omit customer contact data.

Call-next selects the oldest waiting token assigned to that provider or currently unassigned. In sessions that require check-in, it considers only checked-in tokens. A busy provider, stale revision, or paused or closed intake returns `409`. Refresh the session before trying to call again.

| Token action        | Transition or behavior                                                                                                                                                           |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CHECK_IN`          | Check in a waiting token once.                                                                                                                                                   |
| `ASSIGN`            | Set `providerId` on a waiting token to an eligible provider, or send `null` to clear it.                                                                                         |
| `RECALL`            | Record another call for a `CALLED` token.                                                                                                                                        |
| `START`, `COMPLETE` | Move `CALLED` to `IN_SERVICE`, then to `COMPLETED`.                                                                                                                              |
| `SKIP`, `REQUEUE`   | Move `CALLED` to `SKIPPED`, then return it to the end of the waiting list with its original number.                                                                              |
| `CANCEL`, `NO_SHOW` | Cancel a waiting, called, or skipped token, or mark a called or skipped token as a no-show. Send `reason` as `CUSTOMER_REQUEST`, `DUPLICATE`, `LEFT`, `NO_RESPONSE`, or `OTHER`. |

### Try the flow in Swagger

1. As an owner or admin, create a queue using the IDs of an active branch and one of its active offered services. Confirm the service has an active provider assignment.
2. Open a session and issue a token with `customerName` and `checkIn: true`. Generate an issuance key with `node -p "crypto.randomUUID()"`.
3. Read the session snapshot to obtain the provider ID and revision. Call next, then `START` and `COMPLETE` the returned token.
4. Read the token history and close the session once all tokens are resolved.
