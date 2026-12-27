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

Create a dedicated local PostgreSQL database named `qms_test` and give the tests a dedicated Redis instance or namespace. Point `DATABASE_URL` at `qms_test`, run `pnpm db:migrate`, then run `pnpm db:test` with `QMS_TEST_DATABASE_URL`, `QMS_TEST_REDIS_URL` and `QMS_TEST_STORAGE_URL` set. The storage URL points at the local storage container with its keys, such as `http://<access key>:<secret>@127.0.0.1:9000`, after `pnpm storage:setup`; the media suite uploads, checks and deletes its own files. Both integration suites validate local test addresses. Tests cover password verification, one-time credential setup, refresh rotation, session revocation, atomic onboarding, management APIs, role checks, last-owner protection and denied cross-tenant access and associations.

## Playwright smoke tests

1. Start PostgreSQL and Redis and create a dedicated database named `qms_e2e`. With the default Compose user, run `docker compose exec postgres createdb -U qms qms_e2e` once.
2. In the test shell set `QMS_E2E_DATABASE_URL` to the loopback `qms_e2e` URL and `QMS_E2E_REDIS_URL` to a disposable Redis instance or a separate namespace such as `/1`. Set `QMS_E2E_STORAGE_URL` the same way as `QMS_TEST_STORAGE_URL`. Set `DATABASE_URL` to the same PostgreSQL test URL for the migration and seed commands.
3. Set `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` and `SEED_DEMO_PASSWORD` in the shell. Use the same values for seeding and the browser run.
4. Run the commands below. The Playwright config starts the API and Next.js on ports `4300` and `3300` and uses separate Next.js build output. Use `QMS_E2E_BROWSER_CHANNEL=chrome` to run with an existing local Chrome installation.

```sh
pnpm db:migrate
pnpm db:seed
pnpm exec turbo run build --filter=@qms/api
pnpm exec playwright install chromium
pnpm test:e2e
```

The foundation tests cover platform onboarding, owner setup, branch and provider configuration, role enforcement, and organization switching. The clinic plan test follows one clinic from base only to Tokens, payment due, paused, paid and Tokens turned off during a session. The queue tests create unique offerings, configure queues as owners, and run the walk-in workflow as receptionists in the clinic and dental clinic. They verify cross-browser polling, check-in, call-next, completion, persisted history, and recovery when a committed issuance response is lost. The clinic website tests open the demo sites on their own addresses and check the pages, languages, fees, the Home page size, a paused plan and that the dashboard stays out of reach. The website editor test sells a clinic the full website, builds it in two languages with a photo and an added page, publishes it past a word warning, restores the first version and checks at each step what visitors get. The custom website tests open the Pearl Dental and MoveWell demos without scripts, check that nobody else's visitors get their styles, and follow a custom website from the clinic asking for it, through the agreed price and a one-time payment, to the clinic publishing it. The runner requires a disposable local database named `qms_e2e`.

GitHub Actions runs the workspace checks, integration suite, repeat seed and Playwright smoke tests with PostgreSQL and Redis service containers.
