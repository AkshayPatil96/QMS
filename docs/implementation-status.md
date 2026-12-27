# Phase 1 implementation report

## Delivered

| Area         | Implementation                                                                                                                                 |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace    | pnpm and Turborepo, shared TypeScript and lint configuration, Docker Compose, tested Next.js and NestJS startup                                |
| Persistence  | Prisma schema and migrations with tenant-scoped foreign keys, plus repeatable clinic and dental demo data                                      |
| Identity     | Operator bootstrap, staff sign-in, HttpOnly cookies, refresh rotation, session revocation, Redis rate limits and one-time owner password setup |
| Platform     | Organization creation, list, detail, profile edits and status changes                                                                          |
| Organization | Settings, branches, services, providers, branch offerings, assignments and staff membership management                                         |
| Web          | Route groups, protected layouts, organization picker, role-aware navigation, forms and live API data                                           |
| Verification | Unit tests, PostgreSQL and Redis integration tests, two Playwright smoke tests, and GitHub CI                                                  |

The [repository structure](monorepo-structure.md) shows the apps, shared packages and test harness. The [API reference](api-conventions.md) lists the implemented endpoints and the [local setup](local-development.md) explains the environment and demo accounts.

## Data model and decisions

`User`, `Organization` and `Membership` represent staff and organization access. `Branch` and `Service` belong to an organization. `BranchService` links a branch to an offered service. `ServiceProvider` can link to a staff membership, and `ProviderAssignment` attaches that provider to an existing branch-service pair. `BusinessSettings`, `RefreshSession`, `StaffCredentialSetup` and `AuditLog` hold terminology, session records, pending credentials and administrative events. See [database design](database-design.md) for the keys and relationships.

- Use one PostgreSQL schema with both request-level tenant checks and database constraints. A separate role matrix governs the platform and each organization.
- Keep the original account when attaching an existing owner or staff member. For a new owner, the superadmin shares a single-use link, the owner sets a password, and the browser returns to sign-in.
- Use industry-neutral resource names and apply each organization's labels in branch and catalog screens. Shared auth validation lengths and setup code format keep the API and web form aligned.
- Generate separate demo password hashes and preserve seed records and credentials across reruns. Startup and seed inputs come from the environment, and the seed checks production mode before connecting.

See [architecture](architecture.md), [multi-tenancy](multi-tenancy.md) and [authentication and permissions](authentication-authorization.md) for the security boundaries.

## Verification results

| Check                                | Result                                                                                                                                                                                                                                                |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docker Compose and root `pnpm dev`   | Verified that PostgreSQL and Redis became healthy and that the login page, API liveness, readiness and Swagger responded with HTTP 200.                                                                                                               |
| `pnpm db:migrate` and `pnpm db:seed` | Verified the migrations and seeded a disposable database twice. The original admin and staff credentials still worked after the rerun used different passwords. Verified that production mode refuses the seed.                                       |
| `pnpm db:test`                       | Passed the schema constraints suite and six API integration cases and subtests, including role, refresh, revocation, onboarding, and cross-tenant denials.                                                                                            |
| `pnpm test:e2e`                      | Passed both browser tests. The first creates an organization, sets up and signs in its owner, and assigns a provider to a service at a branch. The second switches between the clinic and dental clinic as seeded staff and checks their terminology. |

Workspace formatting, linting, type checking, unit tests and production builds passed. For the full command list and test database setup, see the [testing strategy](testing-strategy.md).

## Known limits and Phase 2

Owners receive a setup link shared by the superadmin. Tenant managers can invite staff by email. Production delivery uses Resend, and local development shows a copyable invitation link. The automated browser suite uses Chromium. [Staff invitations](staff-invitations.md)

Phase 2 connects the staff workspace to tenant-scoped queue configuration, daily sessions, walk-in issuance, call-next, token actions, and history. The clinic and dental clinic browser tests cover the receptionist workflow. Phase 3 adds customer booking, public token tracking, and real display updates. [Local queue walkthrough](local-development.md#try-a-walk-in-queue) · [Queue API](queue-api.md)

## Healthcare Phase 1

The dashboard records fees per branch service with optional provider fees, doctor qualifications and council registration, branch registration details, and Marathi and Hindi text for clinic, branch, service, provider and fee-note fields. Managers upload a clinic logo, doctor photos and private registration certificates to S3-compatible storage (Cloudflare R2 in production, RustFS locally). Patients see fees, doctors and branch registration in English, Marathi or Hindi on a printable public rate card at `/c/<slug>/rates`, linked from the booking page. [File storage](file-storage.md) [Spec](superpowers/specs/2026-12-23-clinic-profile-data-design.md) · [Management API](management-api.md#clinic-profile-and-translations) · [Rate card API](public-queue-api.md#rate-card)

## Hosting

The setup is ready but nothing is online yet. The repository holds the API container, the DigitalOcean app and the Vercel settings, and the [deployment guide](deployment.md) lists the steps. The container was tested against PostgreSQL over TLS and Valkey, not yet on the real hosts.

## Clinic websites

Part 1 of 4 is built: opening hours and a Google Maps link per branch, timings per doctor and branch, and a setting that shows doctor photos on public pages (off by default). All of it appears on the rate card.

Part 2 of 4 is built: clinic websites at `<address>.<SITES_DOMAIN>` with three designs, in English, Marathi and Hindi. A full website has Home, About, Doctors with a page for each doctor, Services and fees, Gallery, FAQ, Contact, Terms and Privacy. The smaller size has the home page, Terms and Privacy. A paused clinic's site shows only its name, address, phone and directions. Both demo clinics get a site from the seed.

Part 3 of 4 is built: the operator sells the website as a home page or a full website and can change its free address. Owners and administrators choose a design, edit pages and sections in three languages, add photos and see a live preview. A check points out words that advertising rules do not allow, missing registration numbers and missing translations. Every published version is kept and can be loaded back into the draft.

Part 4 of 4 is built: the operator connects a domain that the clinic owns, and both see which DNS records are missing. HTTPS comes from Vercel, and `www` and the free address lead to the domain. It was tested against a stand-in for Vercel's API; the first real domain is part of the [deployment check](deployment.md#7-check-before-inviting-a-clinic).

The operator can also sell a custom website, designed for one clinic and filled from the same dashboard. Pearl Dental Care and MoveWell are demos of one. Clinics open the demos in the dashboard and ask for a website of their own with links they like. The operator sees the request, records the agreed price and the one-time payments, and connects the finished design; the clinic then looks at it and publishes. [Spec](superpowers/specs/2026-12-26-basic-and-custom-websites-design.md)

Before clinics see the demos, the shoe photos with makers' logos have to be replaced and the two demo clinics created on the live system.

A lawyer still has to read the Terms and Privacy text, and a native reader the Marathi and Hindi wording, before the first clinic goes live.

[Try the demo sites](local-development.md#open-a-demo-clinic-website) · [Site API](public-queue-api.md#clinic-website) · [Spec](superpowers/specs/2026-12-24-clinic-websites-design.md) · [Management API](management-api.md#clinic-profile-and-translations)
