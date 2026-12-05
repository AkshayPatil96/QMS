# Database design

PostgreSQL stores Phase 1 records in one schema. Prisma uses camelCase field names and maps them to snake_case tables and columns. Primary keys are database-generated UUIDs. Timestamps use PostgreSQL `timestamptz`, which stores time instants independently of the time zone used for display. Branch and organization time zones are stored separately.

| Models                                  | Relationship                                                                                                                                                                                       |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `User`, `Organization`, `Membership`    | A user can belong to several organizations, with one membership and organization role per organization. The platform role belongs to the user.                                                     |
| `Branch`, `Service`, `BranchService`    | An organization owns its branches and service catalog. Each branch can offer a service once. Branch slugs are unique within the organization.                                                      |
| `ServiceProvider`, `ProviderAssignment` | A provider belongs to an organization and can optionally link to a user with a membership there. An assignment requires an existing branch-service pair and a provider from the same organization. |
| `BusinessSettings`                      | One settings record per organization holds the customer, provider, and service labels and default locale.                                                                                          |
| `RefreshSession`                        | A user can have multiple sessions. The unique token hash identifies a session. Expiry and revocation fields support the later session lifecycle.                                                   |
| `AuditLog`                              | Each event has a user actor. An optional organization distinguishes tenant events from platform events. Only allowlisted, non-sensitive metadata belongs in an audit record.                       |

## Tenant constraints

Tenant-linked foreign keys include `organizationId` so PostgreSQL can reject cross-organization links even if a caller supplies a valid ID from another tenant. A provider assignment references the branch-service link itself, so a service must be offered at that branch before a provider can be assigned. Foreign-key checks enforce relationships. Application authorization must still verify active memberships, roles, and record status before reading or changing data.

Staff emails must be lowercased and whitespace-free before insertion, and the database rejects values that violate this rule. Service duration must be positive. The shared Prisma client omits password and session token hashes from query results by default. Authentication code may explicitly select a hash for verification and must return only public fields.

## Database verification

Run `pnpm db:migrate` to apply the migration to your local development database after starting Docker Compose. For automated checks, use a disposable local database named `qms_test`. Set `DATABASE_URL` to that database when applying migrations, and set `QMS_TEST_DATABASE_URL` to the same URL when running `pnpm db:test`. The suites verify the loopback host and database name. Constraint tests roll back their fixtures, and HTTP tests clean up the specific rows they create. GitHub CI runs both commands against a dedicated PostgreSQL service.

## Later models

`Queue` will configure a queue and `QueueSession` will represent a running instance. `Token` will represent a position in a session. `Customer` and `Appointment` will support customer details and scheduled reservations. `Notification` will track outbound messages, and `Subscription` will track billing. Each will be added with the feature that uses it.
