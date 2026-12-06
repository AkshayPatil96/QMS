# Organization management API

All paths below use `/api/v1`. Sign in first. Browser requests that modify records must include the authentication cookie and use a trusted origin.

## Organization and settings

| Method  | Path                                      | Access                      |
| ------- | ----------------------------------------- | --------------------------- |
| `PATCH` | `/admin/organizations/:id`                | Superadmin                  |
| `GET`   | `/organizations/:organizationId`          | Active organization members |
| `PATCH` | `/organizations/:organizationId`          | Owner or admin              |
| `GET`   | `/organizations/:organizationId/settings` | Active organization members |
| `PATCH` | `/organizations/:organizationId/settings` | Owner or admin              |

Profile updates can change `name`, `slug`, `businessCategory`, `email`, `phone`, `timezone`, and `logoUrl`. Send `logoUrl: null` to clear the logo. Platform administrators change organization status through the existing `/admin/organizations/:id/status` route.

Settings updates can change `customerLabel`, `providerLabel`, `serviceLabel`, and `defaultLocale`.

## Branches

| Method  | Path under `/organizations/:organizationId` | Access                      |
| ------- | ------------------------------------------- | --------------------------- |
| `GET`   | `/branches` and `/branches/:branchId`       | Active organization members |
| `POST`  | `/branches`                                 | Owner or admin              |
| `PATCH` | `/branches/:branchId`                       | Owner or admin              |

Branch creation requires `name`, `slug`, `addressLine1`, `city`, `state`, and `postalCode`. The timezone defaults to the organization's timezone. Branch slugs are unique within their organization. Updates can set `status` to `INACTIVE` or `ACTIVE`, and `phone` or `addressLine2` to `null` to clear them.

Branch and platform organization lists accept `page`, `limit`, `status`, `sortBy` (`name` or `createdAt`), and `sortOrder` (`asc` or `desc`). They return `{ items, total, page, limit }`. The default is 20 items sorted by most recent creation.

The API returns `403` if the caller lacks permission for the requested organization and `404` if a resource ID is absent from that organization.
