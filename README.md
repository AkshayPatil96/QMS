# QMS

QMS is a queue management system for service businesses. The foundation includes staff authentication, platform onboarding, and tenant management APIs with Next.js workspaces for platform and organization staff.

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

- Web sign-in at `http://localhost:3000/login`
- API liveness at `http://localhost:4000/api/v1/health/live`
- API readiness at `http://localhost:4000/api/v1/health/ready`
- Swagger at `http://localhost:4000/api/v1/docs` when `SWAGGER_ENABLED=true`

To create the first local superadmin and onboard a tenant through the API, follow the [staff authentication and onboarding guide](docs/authentication-authorization.md).

For endpoints that manage organizations, settings, branches, services, providers, and staff, see the [organization management API](docs/management-api.md).

The frontend uses `http://localhost:4000/api/v1` by default. If your API runs elsewhere, set `NEXT_PUBLIC_API_URL` to the API's full base URL including `/api/v1`, for example in `apps/web/.env.local`. Include the web origin in the API's `CORS_ORIGINS` and use the same hostname for both local apps.

After creating an organization in the platform dashboard, copy the owner setup link and share it privately with the owner. The owner picks a password and returns to sign-in. Organization staff can switch between workspaces from the sidebar. The Staff screen adds existing active QMS accounts by email.

Readiness probes PostgreSQL through Prisma and Redis through ioredis. `pnpm infra:logs` tails both services. `pnpm infra:down` stops them and preserves their volumes. Both infrastructure ports bind to localhost. Production infrastructure will be configured separately.

## Workspace commands

- `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm format:check` verify the workspace. The API tests use isolated configuration and do not need Docker.
- `pnpm format` formats tracked source and configuration. `pnpm db:generate` generates the Prisma client and also runs as a prerequisite of builds that need it.
- `pnpm db:migrate` applies checked-in migrations. `pnpm db:seed` invokes the seed entry point. Demo records are planned for section 16. `pnpm db:studio` opens Prisma Studio.
- `pnpm db:test` verifies database constraints, staff sessions, rate limits, and tenant authorization against disposable PostgreSQL and Redis instances. See the [database verification steps](docs/database-design.md#database-verification).

See [Backend architecture](docs/architecture.md) for module boundaries, [Database design](docs/database-design.md) for the schema, and [Multi-tenancy](docs/multi-tenancy.md) for how to scope tenant routes and queries.
