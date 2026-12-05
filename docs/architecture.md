# Backend architecture

`apps/api` is a NestJS modular monolith. The API owns data access, while `apps/web` contains the Next.js shell. `packages/database` owns Prisma configuration and client generation. Shared API contracts, validation and tooling live in their respective `@qms/*` packages.

NestJS registers the auth, users, organizations, memberships, branches, services, providers and health modules. Health exposes liveness and readiness. Organizations handles operator-led onboarding, and auth handles staff sessions and first-time owner credentials. PostgreSQL and Redis connect when first used and close with the API.

The global JWT guard verifies the access-token cookie and checks its active staff session in PostgreSQL. Browser mutations using authentication cookies require a trusted origin. For tenant routes, the authorization guard checks the organization, current membership, and role or permission, then attaches the verified tenant context to the request. The operator can bootstrap the first superadmin and sign in through the API. [Staff authentication](authentication-authorization.md) · [Multi-tenancy](multi-tenancy.md)

All API errors use `statusCode`, `message`, and `requestId`. The API generates and returns `X-Request-ID` and includes it in JSON logs. Server errors return a generic message. Configure allowed credentialed browser origins through `CORS_ORIGINS`. Swagger is opt-in through `SWAGGER_ENABLED`.
