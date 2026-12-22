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

Branch creation requires `name`, `slug`, `addressLine1`, `city`, `state`, and `postalCode`. The timezone defaults to the organization's timezone. Branch slugs are unique within their organization. Updates can set `status` to `INACTIVE` or `ACTIVE`, and `phone`, `addressLine2` or `establishmentType` to `null` to clear them. The optional `establishmentType` is one of `CLINIC`, `DENTAL_CLINIC`, `PHYSIOTHERAPY`, `AYUSH`, `DIAGNOSTIC_LAB`, `IMAGING_CENTRE`, `DAY_CARE`, `NURSING_HOME` or `HOSPITAL`.

Branch and platform organization lists accept `page`, `limit`, `status`, `sortBy` (`name` or `createdAt`), and `sortOrder` (`asc` or `desc`). They return `{ items, total, page, limit }`. The default is 20 items sorted by most recent creation.

The API returns `403` if the caller lacks permission for the requested organization and `404` if a resource ID is absent from that organization.

## Services and providers

| Method  | Path under `/organizations/:organizationId`               | Access                                                    |
| ------- | --------------------------------------------------------- | --------------------------------------------------------- |
| `GET`   | `/services` and `/services/:serviceId`                    | Active organization members                               |
| `POST`  | `/services`                                               | Owner or admin                                            |
| `PATCH` | `/services/:serviceId`                                    | Owner or admin                                            |
| `GET`   | `/branches/:branchId/services`                            | Active organization members                               |
| `PUT`   | `/branches/:branchId/services/:serviceId`                 | Owner or admin                                            |
| `GET`   | `/providers` and `/providers/:providerId`                 | Active organization members                               |
| `POST`  | `/providers`                                              | Owner or admin                                            |
| `PATCH` | `/providers/:providerId`                                  | Owner or admin                                            |
| `GET`   | `/providers/:providerId/assignments`                      | Owner, admin, receptionist, or the provider's linked user |
| `PUT`   | `/providers/:providerId/assignments/:branchId/:serviceId` | Owner or admin                                            |

Services require a `name` and positive `defaultDurationMinutes`. Providers require `firstName`, `lastName`, and `displayName`. A provider's optional `userId` must belong to a member of the same organization. Set `userId: null` to unlink the account.

Both assignment routes accept `{ "status": "ACTIVE" }` or `{ "status": "INACTIVE" }`. `PUT` sets the status of the same relationship on repeat calls. Assign the service to the branch before assigning a provider to that combination. Service and provider records also support status changes. Each record keeps its own status so links are preserved during deactivation and reactivation.

All lists use the same pagination response as branches. Service lists support `sortBy=name` or `sortBy=createdAt`. Provider lists support `sortBy=displayName` or `sortBy=createdAt`. Assignment lists support `status` and `sortOrder` by creation time.

## Staff memberships

| Method  | Path under `/organizations/:organizationId` | Access         |
| ------- | ------------------------------------------- | -------------- |
| `GET`   | `/memberships`                              | Owner or admin |
| `POST`  | `/memberships`                              | Owner or admin |
| `PATCH` | `/memberships/:membershipId`                | Owner or admin |

Add someone with an existing active QMS account by sending their `email` and organization `role`. Duplicate memberships return `409`. The staff member signs in with their existing credentials. New accounts require a separate credential setup flow.

Send `role`, `status`, or both to update a membership. Only an owner can grant or manage owner and admin roles. Demoting or deactivating the last active owner returns `409`. Deactivating a membership blocks access to that organization immediately, including for signed-in staff.

The staff list supports `role` and `status` filters, `sortBy=name` or `sortBy=createdAt`, and the same paging and sort direction as the other lists.
