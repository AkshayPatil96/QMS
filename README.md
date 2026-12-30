# QMS

QMS is a queue management system for clinics and other healthcare establishments. The Next.js workspaces support staff sign-in, organization onboarding, business configuration, and live queues for walk-ins and online bookings.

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

To explore a fictional clinic and dental clinic, set the seed credentials in `.env` or your shell and run `pnpm db:seed` after migrating. See the [environment variables and demo accounts](docs/local-development.md#choose-a-sign-in-path).

For endpoints that manage organizations, settings, branches, services, providers, and staff, see the [organization management API](docs/management-api.md).

To try queue configuration, walk-in issuance, call-next, and token history, follow the [local queue walkthrough](docs/local-development.md#try-a-walk-in-queue).

Configure `PUBLIC_TRACKING_KEYS` before enabling online booking. See the [online booking and display walkthrough](docs/local-development.md#try-online-booking-and-the-reception-display) and the [public queue API](docs/public-queue-api.md).

The frontend uses `http://localhost:4000/api/v1` by default. If your API runs elsewhere, set `NEXT_PUBLIC_API_URL` to the API's full base URL including `/api/v1`, for example in `apps/web/.env.local`. Include the web origin in the API's `CORS_ORIGINS` and use the same hostname for both local apps.

After creating an organization in the platform dashboard, copy the owner setup link and share it privately with the owner. The owner picks a password and returns to sign-in. For receptionists and other staff, open **Staff → Invite staff member**. [Staff invitation setup](docs/staff-invitations.md)

Readiness probes PostgreSQL through Prisma and Redis through ioredis. `pnpm infra:logs` tails both services. `pnpm infra:down` stops them and preserves their volumes. Both infrastructure ports bind to localhost. To put the product online, follow the [deployment guide](docs/deployment.md).

## WhatsApp

[WhatsApp messages](docs/whatsapp.md) explains the modes, the setup at Meta and the message statuses.

To send a real WhatsApp smoke-test message, set `WHATSAPP_PHONE_NUMBER_ID`,
`WHATSAPP_ACCESS_TOKEN`, and `WHATSAPP_TEST_RECIPIENT` in the staging API
environment and restart the API. Use Meta's test sender and the recipient verified
in Meta API Setup. Sign in as a platform superadmin and open **Notifications →
Send WhatsApp test**. Check the recipient's phone after Meta accepts the
`hello_world` message. Replace the dashboard token when it expires.

## Workspace commands

- `pnpm build`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm format:check` verify the workspace. The API tests use isolated configuration and do not need Docker.
- `pnpm format` formats tracked source and configuration. `pnpm db:generate` generates the Prisma client and also runs as a prerequisite of builds that need it.
- `pnpm db:migrate` applies checked-in migrations. `pnpm db:seed` creates demo fixtures. `pnpm db:studio` opens Prisma Studio.
- `pnpm db:test` verifies database constraints, staff sessions, rate limits, and tenant authorization against disposable PostgreSQL and Redis instances. See the [database verification steps](docs/database-design.md#database-verification).
- `pnpm test:e2e` runs browser smoke tests against a dedicated `qms_e2e` database. See the [test setup](docs/testing-strategy.md).

See the [project overview](docs/project-overview.md), [API reference](docs/api-conventions.md) and [Phase 1 implementation report](docs/implementation-status.md).
