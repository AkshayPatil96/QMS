# Backend architecture

`apps/api` is a NestJS modular monolith. The API owns data access, while `apps/web` contains the Next.js shell. `packages/database` owns Prisma configuration and client generation. Shared API contracts, validation and tooling live in their respective `@qms/*` packages.

NestJS registers the auth, users, organizations, memberships, branches, services, providers and health modules. The health module exposes liveness and readiness. The other modules provide boundaries for the business logic described in later sections. PostgreSQL and Redis connect when first used and close with the API.

The global JWT guard requires a verified access-token cookie on protected routes. `@Public()` is reserved for explicitly public routes. For routes with `:organizationId` or `@RequireTenant()`, the tenant guard checks the account, organization, current membership, and required roles. It attaches the verified [tenant context](multi-tenancy.md) to the current request. Staff sign-in, JWT issuance, and organization management routes are covered by later sections.

All API errors use `statusCode`, `message`, and `requestId`. The API generates and returns `X-Request-ID` and includes it in JSON logs. Server errors return a generic message. Configure allowed credentialed browser origins through `CORS_ORIGINS`. Swagger is opt-in through `SWAGGER_ENABLED`.
