# QMS — Phase 1: Project Foundation

## 1. Role and objective

Act as a senior full-stack engineer and software architect.

Implement Phase 1 of a multi-tenant Queue Management System (QMS) SaaS platform.

The platform will initially target clinics but must be industry-independent so that it can support salons, diagnostic centres, automotive service centres, restaurants and other service-oriented businesses in the future.

The primary objective of Phase 1 is to establish a clean, secure, maintainable and extensible project foundation.

Do not implement the queue engine, WhatsApp integration, appointment scheduling, AI agents or subscription billing in this phase.

## 2. Technical stack

Use the following technologies:

### Monorepo
- Turborepo
- PNPM workspaces
- TypeScript
- ESLint
- Prettier

### Frontend
- Next.js with App Router
- React
- TypeScript
- Tailwind CSS v4
- Shadcn UI (Base UI components and patterns)
- TanStack Query
- React Hook Form
- Zod
- Lucide React

### Backend
- NestJS
- TypeScript
- REST API
- Prisma ORM
- PostgreSQL
- Redis
- ioredis
- JWT authentication
- Swagger/OpenAPI documentation

### Infrastructure
- Docker
- Docker Compose
- PostgreSQL and Redis running locally through Docker
- Environment variable validation
- GitHub Actions for basic CI

Use stable, mutually compatible package versions. Avoid deprecated libraries and experimental features unless explicitly approved.

## 3. Monorepo structure

Create the following project structure:

```text
qms/
├── apps/
│   ├── web/
│   │   ├── src/
│   │   │   ├── app/
│   │   │   ├── components/
│   │   │   ├── features/
│   │   │   ├── hooks/
│   │   │   ├── lib/
│   │   │   ├── providers/
│   │   │   └── types/
│   │   └── package.json
│   │
│   └── api/
│       ├── src/
│       │   ├── modules/
│       │   ├── common/
│       │   ├── config/
│       │   ├── infrastructure/
│       │   ├── app.module.ts
│       │   └── main.ts
│       └── package.json
│
├── packages/
│   ├── database/
│   │   ├── prisma/
│   │   └── src/
│   ├── types/
│   ├── validation/
│   ├── eslint-config/
│   └── typescript-config/
│
├── docs/
├── .github/
│   └── workflows/
├── docker-compose.yml
├── pnpm-workspace.yaml
├── agents.md
├── turbo.json
├── package.json
├── .gitignore
├── .prettierrc
├── .env.example
└── README.md
```

Use `@qms/*` as the internal workspace package namespace.

Use `workspace:*` for internal package dependencies.

Keep application-specific business logic inside its respective application. Only extract genuinely shared code into workspace packages.

Do not create unnecessary packages or empty abstractions.

## 4. Monorepo configuration

Configure Turborepo task orchestration for:

- dev
- build
- lint
- typecheck
- test
- format

Configure task dependencies, build outputs, caching and relevant environment variables correctly.

Development tasks must be persistent and must not be cached.

Provide root-level commands:

```bash
pnpm dev
pnpm build
pnpm lint
pnpm typecheck
pnpm test
pnpm format
pnpm format:check
pnpm infra:up
pnpm infra:down
pnpm infra:logs
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm db:studio
```

Pin the PNPM version using the root packageManager field.

Define a compatible Node.js LTS version and provide an `.nvmrc` file.

## 5. Infrastructure setup

Create a Docker Compose configuration for local development.

### PostgreSQL

- Persistent Docker volume.
- Configurable credentials through environment variables.
- Health check.
- Local development port binding.
- Restart policy.

### Redis

- Persistent Docker volume.
- AOF persistence enabled.
- `maxmemory-policy noeviction`.
- Configurable authentication.
- Health check.
- Local development port binding.
- Restart policy.

Bind infrastructure ports to localhost for local development. Do not publicly expose database or Redis ports.

The frontend and backend should run natively using PNPM during local development to support hot reloading.

Do not require application containers for local development.

Document that production infrastructure configuration will be handled separately.

## 6. Backend architecture

Create a NestJS modular monolith.

Implement the following modules:

```text
modules/
├── auth/
├── users/
├── organizations/
├── memberships/
├── branches/
├── services/
├── providers/
└── health/
```

Create common infrastructure for:

- Global exception handling.
- Request validation.
- Consistent error responses.
- Authentication guards.
- Authorization guards.
- Tenant context resolution.
- Custom decorators.
- Request correlation IDs.
- Structured logging.
- Configuration validation.
- Prisma database integration.
- Redis connection management.

Use dependency injection and follow NestJS conventions.

Avoid unnecessary generic repository classes, CQRS frameworks, microservices and complex domain-driven design abstractions.

Controllers should handle HTTP concerns. Services should handle business logic. Database operations should remain explicit and maintainable.

Configure:

- API prefix: `/api/v1`
- Swagger documentation.
- Environment-based CORS.
- Helmet security middleware.
- Cookie parsing.
- Graceful shutdown.
- Global validation.

Never expose stack traces, credentials or sensitive internal errors to clients in production.

## 7. Database foundation

Use PostgreSQL with Prisma.

Keep the Prisma schema, migrations, seed scripts and generated client configuration inside `packages/database`.

Use UUID primary keys, appropriate foreign keys, indexes, unique constraints and UTC timestamps.

Use camelCase in TypeScript and consistent database naming conventions.

Implement the following initial entities.

### User

Represents an authenticated staff member or platform administrator.

Suggested fields:

- id
- firstName
- lastName
- email
- phone (optional)
- passwordHash
- status
- platformRole
- createdAt
- updatedAt

Email must be normalized and globally unique.

Never expose password hashes in API responses.

### Organization

Represents a subscribing business or tenant.

Suggested fields:

- id
- name
- slug
- businessCategory
- email
- phone
- timezone
- status
- logoUrl (optional)
- createdAt
- updatedAt

Organization slugs must be globally unique.

Default timezone: `Asia/Kolkata`.

### Membership

Represents a user's membership within an organization.

Suggested fields:

- id
- userId
- organizationId
- role
- status
- createdAt
- updatedAt

Enforce a unique constraint on userId and organizationId.

A user may belong to multiple organizations.

### Branch

Represents a physical business location.

Suggested fields:

- id
- organizationId
- name
- slug
- addressLine1
- addressLine2 (optional)
- city
- state
- postalCode
- country
- phone (optional)
- timezone
- status
- createdAt
- updatedAt

Branch slugs must be unique within an organization.

Default country: India.

### Service

Represents a service offered by an organization.

Examples: general consultation, dental consultation, haircut, vehicle servicing.

Suggested fields:

- id
- organizationId
- name
- description (optional)
- defaultDurationMinutes
- status
- createdAt
- updatedAt

### BranchService

Represents the availability of a service at a specific branch.

Suggested fields:

- id
- organizationId
- branchId
- serviceId
- status
- createdAt
- updatedAt

Prevent duplicate branch-service associations.

### ServiceProvider

Represents a person who provides a service.

Examples: doctor, stylist, technician.

Suggested fields:

- id
- organizationId
- userId (optional)
- firstName
- lastName
- displayName
- specialization (optional)
- status
- createdAt
- updatedAt

A service provider does not necessarily require an authenticated user account.

### ProviderAssignment

Represents a service provider's assignment to a branch and service.

Suggested fields:

- id
- organizationId
- providerId
- branchId
- serviceId
- status
- createdAt
- updatedAt

Prevent duplicate provider-branch-service assignments.

Ensure that the referenced service is available at the specified branch.

### RefreshSession

Represents an authenticated user's refresh session.

Suggested fields:

- id
- userId
- tokenHash
- expiresAt
- revokedAt (optional)
- createdAt
- updatedAt

Never store raw refresh tokens.

Support session revocation and refresh-token rotation.

### BusinessSettings

Represents organization-level configuration.

Suggested fields:

- id
- organizationId
- customerLabel
- providerLabel
- serviceLabel
- defaultLocale
- createdAt
- updatedAt

Use this entity to support industry-specific terminology without changing the core database schema.

### AuditLog

Represents important administrative actions.

Suggested fields:

- id
- organizationId (optional for platform-level actions)
- actorUserId
- action
- entityType
- entityId
- metadata (optional JSON)
- createdAt

Do not include passwords, authentication tokens or unnecessary personal information in audit metadata.

### Database constraints

Enforce tenant ownership consistently.

Prevent associations between branches, services, providers and memberships belonging to different organizations.

Use composite foreign keys or other appropriate database constraints where practical, supported by explicit application-level validation.

Do not rely exclusively on frontend filtering or client-supplied organization IDs.

Do not implement Queue, QueueSession, Token, Customer, Appointment, Notification or Subscription models in Phase 1.

Document the intended future entities without implementing them.

## 8. Multi-tenancy architecture

Use a shared PostgreSQL database and shared schema with organization-level tenant isolation.

Every tenant-owned entity must have an organizationId.

Implement tenant-aware authorization.

Requirements:

- Resolve the authenticated user from the access token.
- Resolve the requested organization from an explicit organization identifier in the route.
- Validate the user's active membership in that organization.
- Resolve the user's effective organization role.
- Reject unauthorized cross-tenant access.
- Scope every tenant-owned database operation to the authorized organization.
- Validate organization status before allowing normal tenant operations.
- Prevent tenant context from leaking between requests.
- Never trust organizationId received in a request body.

Prefer explicit organization-scoped routes:

```text
/api/v1/organizations/:organizationId/branches
/api/v1/organizations/:organizationId/services
/api/v1/organizations/:organizationId/providers
/api/v1/organizations/:organizationId/members
```

Do not use a mutable global tenant context.

Do not implement database-per-tenant architecture.

Do not implement PostgreSQL row-level security in this phase unless explicitly approved. Document its potential future use as defense in depth.

## 9. Authentication and authorization

Implement staff authentication.

### Authentication features

- Login using email and password.
- Logout.
- Refresh access token.
- Retrieve authenticated user.
- Retrieve organization memberships.
- Refresh-token rotation.
- Session revocation.

Use Argon2id for password hashing.

Use short-lived JWT access tokens and long-lived refresh sessions.

Suggested defaults:

- Access token expiry: 15 minutes.
- Refresh session expiry: 30 days.

Make these values configurable.

Use HTTP-only cookies for authentication tokens.

Configure Secure, SameSite, cookie domain and cookie paths appropriately for the deployment environment.

Implement appropriate CSRF protection for cookie-authenticated state-changing requests.

Implement rate limiting for authentication endpoints using Redis.

Do not store authentication tokens in localStorage or sessionStorage.

Do not implement public staff registration, Google OAuth, phone OTP or customer authentication in this phase.

### Platform roles

- SUPER_ADMIN
- USER

### Organization roles

- OWNER
- ADMIN
- RECEPTIONIST
- SERVICE_PROVIDER

Keep platform roles separate from organization membership roles.

Implement a centralized permission matrix.

Suggested permissions:

- SUPER_ADMIN: Manage platform organizations and platform-level administration.
- OWNER: Full control over their organization.
- ADMIN: Manage organization operations, staff, branches, services and providers, subject to owner-only restrictions.
- RECEPTIONIST: Read relevant organization operational data. Queue management permissions will be added later.
- SERVICE_PROVIDER: Read their own assignments and relevant operational data.

Prevent unauthorized role escalation.

Prevent removal or deactivation of the last active organization owner.

A platform administrator must not implicitly bypass tenant authorization on ordinary tenant routes. Provide explicit platform administration routes and audit privileged actions.

## 10. Organization onboarding

Implement manual organization onboarding by the platform administrator.

The platform administrator should be able to:

- Create an organization.
- Create or associate an owner account.
- Create the initial branch.
- Initialize business settings.
- Activate or deactivate an organization.
- View registered organizations.

Organization onboarding must be transactional.

If any mandatory onboarding step fails, the entire operation must roll back.

Support an existing user becoming an owner of another organization without overwriting their password or existing memberships.

For new owner accounts, implement a secure initial credential setup mechanism. Do not expose permanent passwords in logs or API responses.

Do not implement public self-service onboarding or subscription payment requirements.

## 11. REST API requirements

Implement the following initial endpoints.

### Authentication

```text
POST /api/v1/auth/login
POST /api/v1/auth/logout
POST /api/v1/auth/refresh
GET  /api/v1/auth/me
GET  /api/v1/auth/memberships
```

### Platform administration

```text
POST  /api/v1/admin/organizations
GET   /api/v1/admin/organizations
GET   /api/v1/admin/organizations/:id
PATCH /api/v1/admin/organizations/:id
PATCH /api/v1/admin/organizations/:id/status
```

### Organization management

```text
GET   /api/v1/organizations/:organizationId
PATCH /api/v1/organizations/:organizationId
GET   /api/v1/organizations/:organizationId/settings
PATCH /api/v1/organizations/:organizationId/settings
```

### Branch management

```text
POST  /api/v1/organizations/:organizationId/branches
GET   /api/v1/organizations/:organizationId/branches
GET   /api/v1/organizations/:organizationId/branches/:branchId
PATCH /api/v1/organizations/:organizationId/branches/:branchId
```

### Service management

```text
POST  /api/v1/organizations/:organizationId/services
GET   /api/v1/organizations/:organizationId/services
GET   /api/v1/organizations/:organizationId/services/:serviceId
PATCH /api/v1/organizations/:organizationId/services/:serviceId
```

Implement endpoints for assigning services to branches.

### Provider management

```text
POST  /api/v1/organizations/:organizationId/providers
GET   /api/v1/organizations/:organizationId/providers
GET   /api/v1/organizations/:organizationId/providers/:providerId
PATCH /api/v1/organizations/:organizationId/providers/:providerId
```

Implement endpoints for assigning providers to branch-service combinations.

### Membership management

Implement endpoints for:

- Listing organization members.
- Adding or associating a staff member.
- Updating membership roles.
- Activating or deactivating memberships.

### Health checks

```text
GET /api/v1/health/live
GET /api/v1/health/ready
```

Readiness checks must validate PostgreSQL and Redis connectivity.

All list endpoints should support appropriate pagination, filtering and sorting.

Use status-based deactivation rather than destructive deletion for core business entities.

Document request and response schemas using Swagger.

## 12. Frontend foundation

Create a single Next.js application containing the platform administration and business dashboard interfaces.

Use route groups and layouts appropriately.

Suggested structure:

```text
src/app/
├── (public)/
│   └── page.tsx
├── (auth)/
│   └── login/
├── (platform)/
│   └── admin/
│       ├── dashboard/
│       └── organizations/
├── (business)/
│   └── dashboard/
│       └── [organizationId]/
│           ├── page.tsx
│           ├── branches/
│           ├── services/
│           ├── providers/
│           ├── staff/
│           └── settings/
├── layout.tsx
├── loading.tsx
├── error.tsx
└── not-found.tsx
```

### Frontend infrastructure

Configure:

- Tailwind CSS v4.
- Shadcn UI.
- TanStack Query provider.
- Centralized API client.
- Authentication handling.
- Credentialed API requests.
- Coordinated refresh-token handling to prevent concurrent refresh races.
- Organization selection.
- Protected layouts.
- Role-aware navigation.
- Loading states.
- Error states.
- Empty states.
- Toast notifications.
- Responsive dashboard layout.
- Accessible form components.

Use React Hook Form and Zod for forms.

Use TanStack Query for server state.

Do not introduce Redux or another global state management library unless a demonstrated requirement exists.

Frontend authorization is for user experience only. The backend must enforce all security permissions.

## 13. Frontend pages

Implement functional, minimal interfaces for:

### Authentication

- Login page.
- Organization selection when the user belongs to multiple organizations.
- Logout.

### Platform dashboard

- Organization count.
- Active and inactive organizations.
- Organization listing.
- Create organization form.
- Organization details.
- Activate/deactivate organization.

### Business dashboard

- Organization overview.
- Branch count.
- Service count.
- Provider count.
- Staff count.
- Branch management.
- Service management.
- Provider management.
- Provider assignments.
- Staff management.
- Organization settings.

Use a clean, professional SaaS dashboard design.

Do not spend excessive time on animations, marketing pages or visual customization.

Do not create fake queue statistics or imply that the queue engine is already implemented.

## 14. Industry-independent design

Do not use healthcare-specific terminology in backend entity names, database tables or core API contracts.

Use:

- Organization instead of Clinic.
- Customer instead of Patient.
- ServiceProvider instead of Doctor.
- Service instead of Consultation.
- Branch instead of ClinicLocation.

Support configurable business categories, initially:

- HEALTHCARE
- BEAUTY_AND_WELLNESS
- DIAGNOSTICS
- AUTOMOTIVE
- RESTAURANT
- RETAIL
- OTHER

Use BusinessSettings to customize frontend terminology.

Example:

| Category | Customer label | Provider label |
|---|---|---|
| Healthcare | Patient | Doctor |
| Salon | Client | Stylist |
| Automotive | Customer | Technician |

The underlying architecture must remain consistent across categories.

## 15. Shared workspace packages

### @qms/database

- Prisma schema.
- Prisma client configuration.
- Migrations.
- Seed scripts.
- Database-related types where appropriate.

### @qms/types

- Shared API contracts.
- Public DTO types.
- Shared domain enums.
- Pagination types.
- Authentication response types.

Do not expose database models containing sensitive fields directly to the frontend.

### @qms/validation

- Shared Zod schemas.
- Common validation rules.
- Form and request validation schemas where appropriate.

Avoid maintaining conflicting validation rules across frontend and backend.

### @qms/eslint-config

Shared ESLint configurations.

### @qms/typescript-config

Shared TypeScript configurations with strict mode enabled.

Ensure shared packages can be consumed by both Next.js and NestJS without incompatible module resolution or runtime imports.

## 16. Seed data

Create an idempotent database seed script.

Seed:

- One platform super administrator.
- One healthcare organization.
- One salon organization.
- Organization owners.
- Sample staff members.
- Sample branches.
- Sample services.
- Sample service providers.
- Provider assignments.
- Business settings.

Use fictional data only.

Obtain seed account passwords from environment variables.

Do not hardcode real credentials or automatically seed demo accounts in production.

The two organizations must demonstrate tenant isolation and industry-independent architecture.

## 17. Testing requirements

Implement meaningful tests rather than superficial coverage.

### Backend unit and integration tests

Cover:

- Authentication.
- Password verification.
- Refresh-token rotation.
- Session revocation.
- Organization onboarding transactions.
- Tenant membership validation.
- Role-based authorization.
- Cross-tenant access prevention.
- Cross-tenant entity association prevention.
- Duplicate membership prevention.
- Last-owner protection.
- Organization deactivation.
- Branch, service and provider management.

Include negative authorization tests using two independent organizations.

### Frontend tests

Cover critical authentication and organization management workflows where practical.

Add at least one Playwright end-to-end smoke test covering:

1. Platform administrator login.
2. Organization creation.
3. Organization owner login.
4. Branch and service creation.
5. Provider creation and assignment.

Use a dedicated test database. Never run destructive tests against a development or production database.

## 18. Environment configuration

Provide documented environment variables, including:

```env
NODE_ENV=development

API_PORT=4000
WEB_PORT=3000

DATABASE_URL=
DIRECT_DATABASE_URL=

POSTGRES_DB=qms
POSTGRES_USER=qms
POSTGRES_PASSWORD=

REDIS_URL=
REDIS_PASSWORD=

JWT_ACCESS_SECRET=
JWT_ACCESS_EXPIRES_IN=15m
REFRESH_SESSION_EXPIRES_IN=30d

CORS_ORIGINS=http://localhost:3000

NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1

SEED_ADMIN_EMAIL=
SEED_ADMIN_PASSWORD=
SEED_DEMO_PASSWORD=
```

Adjust the final variable names according to the actual implementation.

Only include `DIRECT_DATABASE_URL` if required by the selected Prisma configuration.

Validate required environment variables at application startup.

Do not commit actual secrets.

Document environment file locations and how each application loads its configuration.

## 19. CI pipeline

Create a basic GitHub Actions workflow for pull requests and pushes.

Include:

- Node.js setup.
- PNPM setup.
- Dependency installation using frozen lockfile.
- Prisma client generation.
- Formatting checks.
- Linting.
- Type checking.
- Automated tests.
- Application builds.

Use PostgreSQL and Redis service containers where integration tests require them.

Do not configure automatic production deployment yet.

## 20. Documentation

Create the following documentation files:

```text
docs/
├── project-overview.md
├── tech-stack.md
├── architecture.md
├── monorepo-structure.md
├── database-design.md
├── multi-tenancy.md
├── authentication-authorization.md
├── api-conventions.md
├── local-development.md
├── testing-strategy.md
├── phase-1-scope.md
└── implementation-status.md
```

Documentation must describe the actual implemented architecture, not hypothetical features presented as completed.

Include:

- Architecture decisions and trade-offs.
- Database entity relationships.
- Tenant isolation strategy.
- Authentication flow.
- Role and permission matrix.
- Local setup instructions.
- Known limitations.
- Deferred features.
- Instructions for running tests.

Create a root README with complete setup instructions.

Create a concise root `AGENTS.md` containing project-specific development conventions, architecture boundaries, security requirements and verification commands for future Codex sessions.

## 21. Explicitly out of scope

Do not implement:

- Queue engine.
- Token generation.
- Customer registration.
- Public token booking.
- Appointment scheduling.
- Socket.IO integration.
- BullMQ workers.
- WhatsApp Cloud API.
- SMS notifications.
- Waiting-time estimation.
- QR token booking.
- Reception TV display.
- Subscription billing.
- Razorpay.
- AI agents.
- Native mobile applications.
- Advanced analytics.
- Microservices.
- Kubernetes.
- Production deployment infrastructure.

Redis should be configured and available for authentication rate limiting and future queue-related infrastructure.

Do not install future-phase dependencies without a current requirement.

## 22. Implementation approach

Before making changes:

1. Inspect the existing repository and identify existing files, dependencies and conventions.
2. Do not overwrite existing user changes.
3. Verify package compatibility.
4. Prepare a concise implementation plan.
5. Identify security-sensitive architectural decisions.
6. Identify blockers and assumptions.

Then implement the foundation incrementally in this order:

1. Monorepo configuration.
2. Shared configuration packages.
3. Docker infrastructure.
4. Database schema and migrations.
5. Backend infrastructure.
6. Authentication and authorization.
7. Multi-tenancy.
8. Organization onboarding.
9. Branch, service, provider and membership management.
10. Frontend foundation.
11. Functional dashboards.
12. Seed data.
13. Tests.
14. CI.
15. Documentation.

Run relevant verification commands after each major milestone.

Do not suppress TypeScript errors, disable security checks, use unsafe casts unnecessarily or skip failing tests to make the implementation appear complete.

Do not perform destructive database operations or overwrite unrelated files.

Make reasonable implementation decisions independently when they do not materially affect security, architecture or product scope. Document those decisions.

If a material architectural conflict or blocker exists, explain it rather than silently introducing a workaround.

## 23. Acceptance criteria

Phase 1 is complete when:

- The PNPM Turborepo monorepo is functional.
- PostgreSQL and Redis start successfully through Docker Compose.
- Database migrations and seed scripts execute successfully.
- Next.js and NestJS start using the root development command.
- Platform administrators can authenticate.
- Platform administrators can onboard organizations.
- Organization owners can authenticate and access their organization.
- Organizations can manage branches, services, providers and staff.
- A provider can be assigned to a service at a branch.
- Tenant isolation is enforced and tested.
- Unauthorized cross-tenant requests are rejected.
- Role-based permissions are enforced.
- Authentication sessions can be refreshed and revoked.
- Swagger documentation is available.
- Frontend pages use actual backend APIs.
- Linting, type checking, tests and builds pass.
- Setup and architecture documentation are complete.

## 24. Final implementation report

After completing the implementation, provide:

1. Summary of implemented features.
2. Final repository structure.
3. Database models and relationships.
4. API endpoints implemented.
5. Setup and execution commands.
6. Test results.
7. Architecture decisions made independently.
8. Security considerations.
9. Known limitations and blockers.
10. Recommended next steps for Phase 2.

Clearly distinguish completed, partially completed, unverified and deferred work.

Do not claim successful execution of commands or tests unless they were actually executed.

Begin by inspecting the repository, preparing the implementation plan and then implementing Phase 1.