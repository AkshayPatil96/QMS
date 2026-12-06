# API conventions

All HTTP endpoints use the `/api/v1` prefix. Start the API with `SWAGGER_ENABLED=true` to open Swagger at `http://localhost:4000/api/v1/docs`.

## Endpoint reference

| Scope                       | Methods and routes                                                                                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Session                     | `POST /auth/login`, `/auth/owner-setup`, `/auth/refresh`, `/auth/logout` and `GET /auth/me`, `/auth/memberships`                                                    |
| Platform organizations      | `POST /admin/organizations`, `GET /admin/organizations` and `/admin/organizations/:id`, `PATCH /admin/organizations/:id` and `/admin/organizations/:id/status`      |
| Owner setup replacement     | `POST /admin/organizations/:id/owners/:membershipId/setup-token`                                                                                                    |
| Tenant profile and settings | `GET` and `PATCH /organizations/:organizationId` and `/organizations/:organizationId/settings`                                                                      |
| Branches                    | `GET` and `POST /organizations/:organizationId/branches`, `GET` and `PATCH /organizations/:organizationId/branches/:branchId`                                       |
| Services                    | `GET` and `POST /organizations/:organizationId/services`, `GET` and `PATCH /organizations/:organizationId/services/:serviceId`                                      |
| Branch offerings            | `GET /organizations/:organizationId/branches/:branchId/services`, `PUT /organizations/:organizationId/branches/:branchId/services/:serviceId`                       |
| Providers                   | `GET` and `POST /organizations/:organizationId/providers`, `GET` and `PATCH /organizations/:organizationId/providers/:providerId`                                   |
| Provider assignments        | `GET /organizations/:organizationId/providers/:providerId/assignments`, `PUT /organizations/:organizationId/providers/:providerId/assignments/:branchId/:serviceId` |
| Memberships                 | `GET` and `POST /organizations/:organizationId/memberships`, `PATCH /organizations/:organizationId/memberships/:membershipId`                                       |
| Health                      | `GET /health/live` and `/health/ready`                                                                                                                              |

## Requests and responses

- Send login and API requests with browser credentials included. Mutating browser requests must come from an origin in `CORS_ORIGINS`. Swagger sends that origin when used in a browser.
- Tenant requests use the `organizationId` in the path. The API verifies an active membership and its current permissions before resolving organization-scoped records.
- Management lists accept `page` and `limit` and return `{ items, total, page, limit }`. They support `status` and `sortOrder`, with additional filters and sort fields documented per resource.
- Use `PATCH` for a subset of editable fields and status changes. Assignment `PUT` routes set the status of a branch-service or provider assignment and can be repeated for the same IDs.
- Error responses contain `statusCode`, `message` and `requestId`. The `X-Request-ID` response header and server logs carry the same ID. Typical responses include `400` for invalid input, `401` for missing authentication, `403` for denied access, `404` for an absent record in the authorized scope, `409` for a conflict and `429` for an authentication rate limit.

See the [authentication guide](authentication-authorization.md), [management API](management-api.md), and [queue API](queue-api.md) for permission and field details.
