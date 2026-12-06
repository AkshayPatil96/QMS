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

Only one open or paused session can exist per queue. An attempt to open a second session, change a closed session, or close one with unresolved tokens returns `409`. Staff can resolve active sessions after the queue is deactivated.
