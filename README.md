# QMS

QMS is a queue management system for service businesses. The project implements the backend foundation from sections 1–11 of the Phase 1 plan, including tenant authorization, staff authentication, platform onboarding, and tenant management APIs.

## Local development

Use Node.js 24 LTS (`.nvmrc`), pnpm 11.28.8 (`packageManager`), and Docker with the Compose plugin. Run the commands from `qms-app`.

1. Copy `.env.example` to `.env` (`Copy-Item .env.example .env` in PowerShell, or `cp .env.example .env` on macOS and Linux).
2. Set local PostgreSQL and Redis passwords, then update `DATABASE_URL` and `REDIS_URL` to match. Percent-encode password characters that have special meaning in URLs. Set `JWT_ACCESS_SECRET` to a random value of at least 32 characters. You can generate one with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`.
3. Install dependencies and run both apps.

   ```sh
   pnpm install --frozen-lockfile
   pnpm infra:up
   pnpm db:migrate
   pnpm dev
   ```

- Web shell at `http://localhost:3000`
- API liveness at `http://localhost:4000/api/v1/health/live`
- API readiness at `http://localhost:4000/api/v1/health/ready`
- Swagger at `http://localhost:4000/api/v1/docs` when `SWAGGER_ENABLED=true`

To create the first local superadmin and onboard a tenant through the API, follow the [staff authentication and onboarding guide](docs/authentication-authorization.md).

For endpoints that manage organizations, settings, branches, services, providers, and staff, see the [organization management API](docs/management-api.md).

Readiness probes PostgreSQL through Prisma and Redis through ioredis. `pnpm infra:logs` tails both services. `pnpm infra:down` stops them and preserves their volumes. Both infrastructure ports bind to localhost. Production infrastructure will be configured separately.

## Workspace commands

- `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm format:check` verify the workspace. The API tests use isolated configuration and do not need Docker.
- `pnpm format` formats tracked source and configuration. `pnpm db:generate` generates the Prisma client and also runs as a prerequisite of builds that need it.
- `pnpm db:migrate` applies checked-in migrations. `pnpm db:seed` invokes the seed entry point. Demo records are planned for section 16. `pnpm db:studio` opens Prisma Studio.
- `pnpm db:test` verifies database constraints, staff sessions, rate limits, and tenant authorization against disposable PostgreSQL and Redis instances. See the [database verification steps](docs/database-design.md#database-verification).

See [Backend architecture](docs/architecture.md) for module boundaries, [Database design](docs/database-design.md) for the schema, and [Multi-tenancy](docs/multi-tenancy.md) for how to scope tenant routes and queries.
