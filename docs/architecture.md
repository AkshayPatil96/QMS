# Backend architecture

`apps/api` is a NestJS modular monolith that owns authorization and data access. `apps/web` contains the Next.js sign-in, platform and tenant workspaces. `packages/database` owns the Prisma configuration, client, migrations and demo seed. Shared API contracts, validation and tooling live in their respective `@qms/*` packages.

NestJS registers the auth, users, organizations, memberships, branches, services, providers, queues and health modules. Health exposes liveness and readiness. Organizations handles operator-led onboarding, and auth handles staff sessions and first-time owner credentials. Queues manages configuration, sessions, walk-ins and token transitions through PostgreSQL transactions. PostgreSQL and Redis connect when first used and close with the API. [Queue API](queue-api.md)

The global JWT guard verifies the access-token cookie and checks its active staff session in PostgreSQL. Browser mutations using authentication cookies require a trusted origin. For tenant routes, the authorization guard checks the organization, current membership, and role or permission, then attaches the verified tenant context to the request. The operator can bootstrap the first superadmin and sign in through the API. [Staff authentication](authentication-authorization.md) · [Multi-tenancy](multi-tenancy.md)

All API errors use `statusCode`, `message`, and `requestId`. The API generates and returns `X-Request-ID` and includes it in JSON logs. Server errors return a generic message. Configure allowed credentialed browser origins through `CORS_ORIGINS`. Swagger is opt-in through `SWAGGER_ENABLED`.

## Clinic websites

The web app also serves every clinic's website. `apps/web/src/proxy.ts` looks at the host a visitor opened. A clinic's address is served from `src/app/site` and cannot reach sign-in or the dashboard, which live in `src/app/(app)`. The app's own address cannot reach `/site`. Each side has its own root layout, so clinic sites load no dashboard styles, set no cookies and load nothing from other companies. The server asks the API for the site on each visit and keeps no copy. [Site API](public-queue-api.md#clinic-website)

The website editor previews a draft with the same components. It loads `/site-preview` in a frame and sends it the draft; the frame accepts messages only from the page that opened it, on the app's own address. [Management API](management-api.md#clinic-website)

## Architecture decisions

- A shared database and composite foreign keys enforce same-tenant relationships. The API scopes each tenant lookup and update to the organization from the verified request context.
- The browser uses HttpOnly cookies and a shared refresh request within each tab. Web Locks coordinate tabs where supported. A protected layout selects the workspace UI based on the signed-in user and active memberships. The API enforces every operation independently.
- Business settings supply customer, service and provider terminology. The clinic and dental clinic seeds share the same tables, permission model and routes.
- The seed adds fictional fixtures transactionally and uses stable fixture IDs. Repeat runs preserve data that has already been created, including existing credentials and settings.
