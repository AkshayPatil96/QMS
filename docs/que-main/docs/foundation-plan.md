# QMS Week 1 Foundation Plan

By the end of Week 1, a platform admin can onboard a clinic, a clinic admin can configure its first branch and add staff, and a receptionist can sign in and see that clinic’s setup. Two seeded clinics make tenant isolation visible in the demo and verifiable in tests. Week 2 can then build queues and tokens against real branch, service, and provider records. [Shared MVP and architecture discussion](https://chatgpt.com/share/6b13cfda-b5dc-83ee-a7ef-5481be400290)

## Repository and runtime

Use one TypeScript monorepo with pnpm and Turborepo. Build and deploy Next.js and NestJS independently. NestJS owns authentication, authorization, and all database access. Route browser requests under `/api` to NestJS through the web origin in development and deployment so the browser uses one origin for staff sessions. [Turborepo repository structure](https://turborepo.dev/docs/crafting-your-repository/structuring-a-repository)

| Path | Week 1 responsibility |
| --- | --- |
| `apps/web` | Next.js App Router with Tailwind and shadcn UI. Add `/sign-in`, `/admin/organizations`, and `/staff/[orgSlug]` with a basic clinic setup screen. |
| `apps/api` | NestJS modules for auth, organizations, staff, branches, and service configuration. Add `GET /api/health` and validate request payloads at the API boundary. |
| `packages/database` | Prisma schema, generated client, checked-in migrations, and development seed. Only the API and database tooling import this package. |
| `packages/types`, `packages/validation`, `packages/config` | Add shared API contracts, Zod schemas, or TypeScript configuration as soon as they have consumers. |
| Repository root | Pin Node and pnpm. Add the lockfile, Turbo tasks, Docker Compose for PostgreSQL, an environment variable template, and a Windows-friendly setup guide. |

## Initial data model

Use `Organization` for the tenant and keep the domain names generic so a clinic and a salon can use the same model. The first clinic gets one default `Branch` during onboarding. The schema supports multiple branches per organization, with branch management UI deferred past the demo MVP. Staff memberships are organization-wide for the first demo.

| Model | Purpose and constraints |
| --- | --- |
| `Organization` | Business name, unique URL slug, category, and active status. Use a stable internal ID for all ownership checks. |
| `Branch` | Organization ID, name, slug unique within the organization, and IANA time zone. Use the branch’s local date for future queue sessions. |
| `User` and `Membership` | A user has one normalized, unique email and can belong to multiple organizations. Each membership is unique by `(organizationId, userId)` and stores the clinic role. Platform access is a separate user-level permission. |
| `Service`, `ServiceProvider`, and `ProviderService` | Services and providers belong to a branch. An assignment links a provider to a service within that branch, so the booking flow can list eligible doctors for a service. A provider can exist without a staff login. |
| `RefreshSession` | User ID, hashed refresh token, expiry, and revocation state. Keep raw refresh tokens out of the database and logs. |

Store timestamps as `timestamptz`. Put `organizationId` on clinic-owned records and use composite foreign keys on branch and provider-service links so PostgreSQL rejects associations across organizations or branches. Index membership lookups and foreign keys where existing keys do not already cover them. Apply checked-in Prisma migrations to a fresh PostgreSQL database in CI and seed only synthetic data in development and demo environments. [PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html) · [Prisma Migrate workflows](https://www.prisma.io/docs/orm/prisma-migrate/workflows/development-and-production)

## Staff access and clinic onboarding

| Role | Week 1 access |
| --- | --- |
| Platform admin | List and provision organizations, assign the first clinic admin, and activate or deactivate an organization. Clinic operations require a clinic membership. |
| Clinic admin | View and update their clinic setup, configure services and providers, and add or remove receptionists in their clinic. |
| Receptionist | View their clinic setup. Queue controls arrive in Week 2. |

- Bootstrap the first platform admin through an operator-only command. Provision the organization, default branch, and first admin membership in one transaction. When the admin email belongs to an existing user, attach the membership without replacing their credentials. For new staff, the provisioning admin shares a temporary credential privately and the staff member must change it before accessing staff screens. The demo seed supplies ready-to-use synthetic accounts.
- Implement sign-in, refresh, sign-out, and `GET /api/me` in NestJS. Use a short-lived JWT access token and rotate refresh tokens atomically in PostgreSQL. Set `HttpOnly` and `SameSite` on both cookies and `Secure` under HTTPS. Hash passwords with Argon2id, rate-limit sign-in and refresh, and validate the request origin on browser writes. Check that the JWT’s session is still active on protected requests, then revoke the session and clear cookies on sign-out. [NestJS authentication guide](https://docs.nestjs.com/security/authentication)
- Resolve the organization from the route and verify its active status, the authenticated user’s current membership, and permission for the requested action before accessing clinic data. Scope every clinic read and write to that verified organization, even when a record ID is supplied. Recheck the database on each clinic request so removing staff access or deactivating a clinic takes effect with an existing session.

## Build order

1. **Scaffold the workspace.** Start Next.js, NestJS, and local PostgreSQL. Verify the web app can reach the API health endpoint through `/api` and both apps build independently.
2. **Create the initial migration and demo seed.** Seed two clinics with distinct services and providers, one platform admin, and admin and receptionist accounts for each clinic. Give one test account memberships in both clinics to verify clinic selection.
3. **Implement staff sessions and authorization.** Add cookie-based auth, role checks, organization-scoped queries, and password-change handling. Exercise them through the API before wiring up the web screens.
4. **Connect the onboarding flow.** Build the platform admin form to provision and activate clinics, then add the staff setup screen for clinic admins and the receptionist’s read-only view. Users with multiple memberships can choose from their authorized clinics.
5. **Verify a clean checkout.** Document install, environment setup, database start, migrate, seed, dev, and check commands. Run lint, type checks, both builds, and the NestJS integration suite against PostgreSQL in GitHub Actions.

## Week 1 acceptance checks

- A clean checkout can boot both apps and migrate and seed an empty PostgreSQL database using the README.
- A platform admin can provision a clinic and its default branch. The clinic admin can sign in, configure a service and doctor, and add a receptionist who sees that setup. Failed provisioning leaves no partial clinic behind.
- An unauthenticated API request is rejected. A receptionist cannot change settings. A user from Clinic A cannot read or update Clinic B’s records, even with a valid Clinic B slug or record ID. PostgreSQL rejects cross-clinic or cross-branch provider-service assignments.
- An expired access token can be refreshed with a valid refresh token. A rotated or revoked refresh token fails, sign-out ends the session, and a signed-in staff member loses clinic access after membership removal or clinic deactivation.

## Handoff to later weeks

- **Week 2, queue engine.** Build `Queue`, `QueueSession`, `Token`, and `TokenEvent` on the existing organization, branch, service, and provider IDs. Use the branch time zone for service dates. Allocate token numbers in PostgreSQL transactions with uniqueness per queue session, and test simultaneous token issuance and call-next operations.
- **Week 3, customer experience.** Add public booking, QR codes, live tracking with Socket.IO, and the TV display. Use a separate opaque tracking identifier for public token lookup and keep customer names and phone numbers out of the display payload.
- **Week 4, WhatsApp.** Add Redis, BullMQ, and the WhatsApp Cloud API for consent-based confirmations and approaching-turn alerts. During Week 1, identify the Meta account and test sender you’ll use, and check the template approval steps. [WhatsApp Cloud API documentation](https://developers.facebook.com/docs/whatsapp/cloud-api/)
- **Weeks 5 and 6, demo readiness and validation.** Add deployment checks, basic analytics, and UI polish before demonstrating the full booking-to-notification flow to clinics. Billing and the AI booking agent follow pilot validation.
