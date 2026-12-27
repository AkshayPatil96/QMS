# Database design

PostgreSQL stores QMS records in one schema. Prisma uses camelCase field names and maps them to snake_case tables and columns. Primary keys are database-generated UUIDs. Timestamps use PostgreSQL `timestamptz`, which stores time instants independently of the time zone used for display. Branch and organization time zones are stored separately.

| Models                                                         | Relationship                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `User`, `Organization`, `Membership`                           | A user can belong to several organizations, with one membership and organization role per organization. The platform role belongs to the user.                                                                                                                                                                                                                                                                                                                     |
| `Branch`, `Service`, `BranchService`                           | An organization owns its branches and service catalog. Each branch can offer a service once. Branch slugs are unique within the organization. A branch records its optional healthcare establishment type and registration details, since registration applies to each location. A branch service holds the published fee in paise. A branch also keeps the opening hours and maps link shown to patients.                                                         |
| `ServiceProvider`, `ProviderAssignment`, `ProviderBranchHours` | A provider belongs to an organization and can optionally link to a user with a membership there. An assignment requires an existing branch-service pair and a provider from the same organization. Providers hold their qualifications and council registration; an assignment can override the branch fee. `ProviderBranchHours` holds one row per provider and branch with the times shown to patients, and no row means not given. Queues keep their own hours. |
| `BusinessSettings`                                             | One settings record per organization holds the customer, provider, and service labels, default locale, and whether public pages show doctor photos (off by default).                                                                                                                                                                                                                                                                                               |
| `RefreshSession`                                               | A user can have multiple sessions. The unique token hash identifies a session. Expiry and revocation fields support rotation and logout.                                                                                                                                                                                                                                                                                                                           |
| `StaffCredentialSetup`                                         | A pending account can have one current setup code. The database keeps its unique hash and expiry, and the setup transaction consumes it.                                                                                                                                                                                                                                                                                                                           |
| `AuditLog`                                                     | Each event has a user actor. An optional organization distinguishes tenant events from platform events. Only allowlisted, non-sensitive metadata belongs in an audit record.                                                                                                                                                                                                                                                                                       |

Organizations, branches, services, providers and branch services keep Marathi and Hindi text in a nullable `translations` JSONB column shaped `{ "mr": { "name": "…" }, "hi": { … } }`. English stays in the regular columns. The shared schema in `@qms/validation` limits the languages and fields. Fee columns hold whole paise and the database rejects values outside 0 to 100,000,000.

## Subscriptions

`Subscription` holds one organization's prices, included branches, last paid day and grace period. `SubscriptionFeature` lists what it bought. `SubscriptionPayment` records payments, which are voided and never edited or deleted. A payment covers a period or, with both dates null, is a one-time payment. An organization without a subscription has the base product only.

No status is stored. The API works out whether a plan is active, in grace or paused from `activeUntil`, `graceDays` and `pausedAt` in the organization's time zone, so no job has to run and a changed date applies at once.

## Websites

`Website` holds one organization's free address, its draft and the version visitors see. Without a published version the site is offline. `WebsiteVersion` keeps every published version with its number and publisher, and rows are never changed or deleted. The published version is referenced through `(organization_id, id)`, so a site can only show its own versions.

`custom_site` names the design made for one clinic, in `apps/web/src/custom-sites`, and is null for a basic design. It is unique, so a design can't be given to a second clinic. Each version records the design it was published with. `WebsiteRequest` holds what a clinic wrote when it asked for a custom website, the agreed price and the operator's private note. A partial unique index allows one open request per organization, and closed requests are kept.

Drafts and versions are JSON documents checked by `siteContentSchema` in `@qms/validation`. They hold typed text, page order and photo ids. Doctors, fees, hours and contact details are read from their own tables and never copied in. Old versions must stay readable, so a new field in the schema has to be optional and a section type cannot be removed.

## Tenant constraints

Tenant-linked foreign keys include `organizationId` so PostgreSQL can reject cross-organization links even if a caller supplies a valid ID from another tenant. A provider assignment references the branch-service link itself, so a service must be offered at that branch before a provider can be assigned. Foreign-key checks enforce relationships. Application authorization must still verify active memberships, roles, and record status before reading or changing data.

Staff emails must be lowercased and whitespace-free before insertion, and the database rejects values that violate this rule. Sign-in requires an active account with a verified password hash. Pending owners start inactive and set a password when they claim their setup code. Service duration must be positive. The shared Prisma client omits password, session token, and setup code hashes from query results by default. Authentication code may explicitly select a hash for verification and must return only public fields.

## Queue records

`Queue` configures one branch-service offering. `QueueSession` snapshots its policy and stores the branch-local service date, daily ordinal, revision, and next token number. `Token` stores a walk-in’s assigned number and lifecycle state. `TokenEvent` records changes with their session revision and staff actor.

Composite foreign keys tie each token to its session’s offering, including when assigning a provider. Partial unique indexes allow only one open or paused session per queue and one called or in-service token per provider across the organization. A token number and issuance key are each unique within a session.

## Files

`media_assets` records each upload: kind, `PENDING` or `READY`, storage key, type, size, file name and uploader. `service_providers.photo_id` and `branches.registration_certificate_id` reference it through `(organization_id, id)`, so a record can only use its own organization's files. Asset rows are kept after use.

## Database verification

Run `pnpm db:migrate` to apply the migration to your local development database after starting Docker Compose. For automated checks, use a disposable local database named `qms_test` and a disposable local Redis instance. Set `DATABASE_URL` to the test database when applying migrations, then set `QMS_TEST_DATABASE_URL` and `QMS_TEST_REDIS_URL` when running `pnpm db:test`. Constraint tests roll back their fixtures, and HTTP tests clean up the PostgreSQL rows they create. Redis test counters expire. GitHub CI provides both services.

`pnpm db:seed` creates the fictional clinic, dental clinic and staff fixtures in a separate transaction. Stable IDs keep repeat runs from duplicating fixture records, and the seed preserves existing credentials and configuration. See [demo setup](local-development.md#choose-a-sign-in-path) for the inputs.

## Later models

`Customer` and `Appointment` will support customer details and scheduled reservations. `Notification` will track outbound messages. Each will be added with the feature that uses it.
