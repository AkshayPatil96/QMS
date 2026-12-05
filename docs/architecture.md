# Backend architecture

`apps/api` is a NestJS modular monolith. The API owns data access, while `apps/web` contains the Next.js shell. `packages/database` owns Prisma configuration and client generation. Shared API contracts, validation and tooling live in their respective `@qms/*` packages.

NestJS registers the auth, users, organizations, memberships, branches, services, providers and health modules. The health module exposes liveness and readiness. The other modules provide boundaries for the business logic described in later sections. PostgreSQL and Redis connect when first used and close with the API.

The global JWT guard requires a verified access-token cookie on protected routes. `@Public()` is reserved for explicitly public routes. For a route with `:organizationId` or `@RequireTenant()`, the tenant guard checks membership for the authenticated user and the organization in the route, then applies any required roles. Tenant context is stored on the individual request. The membership resolver denies access until the database-backed implementation is added. No staff sign-in, JWT issuance endpoint, or organization management API is available at this stage.

All API errors use `statusCode`, `message`, and `requestId`. The API generates and returns `X-Request-ID` and includes it in JSON logs. Server errors return a generic message. Configure allowed credentialed browser origins through `CORS_ORIGINS`. Swagger is opt-in through `SWAGGER_ENABLED`.
