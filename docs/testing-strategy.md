# Testing strategy

## Workspace checks

Run these commands from `qms-app`. In Windows PowerShell, use `pnpm.cmd` when required by the local execution policy.

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

The unit tests cover authentication and tenant guards, HTTP and OpenAPI behavior, forbidden responses, and coordinated browser session refresh. The build also validates the Next.js routes and NestJS compilation.

## Database and API integration

Create a dedicated local PostgreSQL database named `qms_test` and give the tests a dedicated Redis instance or namespace. Point `DATABASE_URL` at `qms_test`, run `pnpm db:migrate`, then run `pnpm db:test` with `QMS_TEST_DATABASE_URL` and `QMS_TEST_REDIS_URL` set. Both integration suites validate local test addresses. Tests cover password verification, one-time credential setup, refresh rotation, session revocation, atomic onboarding, management APIs, role checks, last-owner protection and denied cross-tenant access and associations.

## Playwright smoke tests

1. Start PostgreSQL and Redis and create a dedicated database named `qms_e2e`. With the default Compose user, run `docker compose exec postgres createdb -U qms qms_e2e` once.
2. In the test shell set `QMS_E2E_DATABASE_URL` to the loopback `qms_e2e` URL and `QMS_E2E_REDIS_URL` to a disposable Redis instance or a separate namespace such as `/1`. Set `DATABASE_URL` to the same PostgreSQL test URL for the migration and seed commands.
3. Set `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` and `SEED_DEMO_PASSWORD` in the shell. Use the same values for seeding and the browser run.
4. Run the commands below. The Playwright config starts the API and Next.js on ports `4300` and `3300` and uses separate Next.js build output. Use `QMS_E2E_BROWSER_CHANNEL=chrome` to run with an existing local Chrome installation.

```sh
pnpm db:migrate
pnpm db:seed
pnpm exec turbo run build --filter=@qms/api
pnpm exec playwright install chromium
pnpm test:e2e
```

The tests verify platform sign-in, organization creation, owner setup and sign-in, branch and service creation, provider creation and assignment, platform access denial for the owner, and switching between the two seeded organizations. The browser runner rejects database URLs outside loopback or with any database name other than `qms_e2e`. It creates unique test organizations on repeated runs. Keep the database disposable.

GitHub Actions runs the workspace checks, integration suite, repeat seed and Playwright smoke tests with PostgreSQL and Redis service containers.
