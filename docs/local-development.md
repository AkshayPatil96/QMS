# Local development

## Start the workspace

1. Install the Node.js and pnpm versions pinned in `.nvmrc` and `package.json`. Start Docker Desktop or the Docker daemon with the Compose plugin.
2. Copy `.env.example` to `.env` in `qms-app`. Set `POSTGRES_PASSWORD`, `REDIS_PASSWORD` and `JWT_ACCESS_SECRET`. Put the matching passwords in `DATABASE_URL` and `REDIS_URL`, percent-encoding reserved URL characters.
3. From the repository root run the commands below. In Windows PowerShell, use `pnpm.cmd` if the execution policy blocks `pnpm.ps1`.

```sh
pnpm install --frozen-lockfile
pnpm infra:up
pnpm db:migrate
pnpm dev
```

The [web sign-in](http://localhost:3000/login) uses the API at `http://localhost:4000/api/v1`. The API exposes `/health/live`, `/health/ready` and, with Swagger enabled, `/docs` under that prefix. Use `pnpm infra:logs` for container logs and `pnpm infra:down` to stop the services and retain the Docker volumes.

## Environment files

| Location                | Configuration                                                                                                                                                                      |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `qms-app/.env`          | Docker Compose PostgreSQL and Redis credentials and ports, API database and Redis URLs, JWT and session settings, trusted browser origins, Swagger, bootstrap and demo seed inputs |
| `apps/web/.env.local`   | Optional Next.js override for `NEXT_PUBLIC_API_URL`. Use the complete API base URL including `/api/v1`.                                                                            |
| Shell or CI environment | Values for the same keys override the local config. Browser and integration tests require dedicated URLs and seed inputs.                                                          |

The API and Prisma load the root `.env`. The API validates required URLs, the signing secret and supported settings at startup. Generate the signing secret locally with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Use `API_PORT` for the API and set `PORT` in the shell if Next.js needs a different port. Keep `CORS_ORIGINS` in sync with the origins that make browser requests. Include `http://localhost:4000` alongside `http://localhost:3000` if you sign in through browser Swagger served at port 4000.

| Keys                                                                                 | Purpose                                          |
| ------------------------------------------------------------------------------------ | ------------------------------------------------ |
| `NODE_ENV`, `API_PORT`, `SWAGGER_ENABLED`                                            | API mode, port and Swagger visibility            |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`, `DATABASE_URL` | Local PostgreSQL service and Prisma connection   |
| `REDIS_PASSWORD`, `REDIS_PORT`, `REDIS_URL`                                          | Local Redis service and API connection           |
| `JWT_ACCESS_SECRET`, `JWT_ACCESS_TTL_SECONDS`, `REFRESH_SESSION_TTL_SECONDS`         | Access signing secret and session lifetimes      |
| `AUTH_COOKIE_SAME_SITE`, `AUTH_COOKIE_DOMAIN`, `CORS_ORIGINS`                        | Browser cookie and trusted-origin behavior       |
| `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`                                  | First administrator through the operator command |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_DEMO_PASSWORD`                      | Demo administrator and staff sign-in credentials |
| `NEXT_PUBLIC_API_URL`                                                                | Browser-visible API base URL                     |

## Choose a sign-in path

To start with an empty workspace, create the operator account with `pnpm auth:bootstrap-admin` and onboard the first organization from the platform workspace. Follow the [authentication guide](authentication-authorization.md).

For an existing migrated development or dedicated demo database, set `SEED_ADMIN_EMAIL` to a fictional `.test` address and choose passwords of 8–128 characters for `SEED_ADMIN_PASSWORD` and `SEED_DEMO_PASSWORD`. Run `pnpm db:seed` manually. The seed uses the existing active superadmin if present, preserves fixture credentials and settings on repeat runs, and is blocked in production mode.

| Demo sign-in                                   | Workspace                             |
| ---------------------------------------------- | ------------------------------------- |
| Your `SEED_ADMIN_EMAIL` or existing superadmin | Platform administration               |
| `clinic.owner@qms-demo.test`                   | City Care Clinic owner                |
| `salon.owner@qms-demo.test`                    | Studio Line Salon owner               |
| `reception@qms-demo.test`                      | Reception at both organizations       |
| `clinic.provider@qms-demo.test`                | Clinic provider and their assignments |
| `salon.provider@qms-demo.test`                 | Salon provider and their assignments  |

The demo staff use `SEED_DEMO_PASSWORD`. Use the original passwords if you have already seeded the database. See [testing](testing-strategy.md) for dedicated test setup.

## Try a walk-in queue

The demo seed creates one queue per sample organization for an offering with an assigned provider. Rerun `pnpm db:seed` after applying the queue migration to add these queues to an existing demo database. The seed preserves queue settings, credentials, sessions, and tokens across runs.

1. Sign in as the clinic or salon owner and open **Queue settings** to review the seeded queue. For a new queue, choose an active branch and an offered service. Assign at least one active provider to that offering before calling tokens.
2. Sign in as `reception@qms-demo.test`, choose the organization, and open **Live Queue**. Select the queue and choose **Open queue** to start a session for the branch’s local date.
3. Choose **Add walk-in** and generate a token. Use a fictional name and select **Check in now**, or check in later from the token drawer.
4. Choose **Call next**, **Start service**, and **Complete**. Confirm that another signed-in browser sees the updated queue, then close the session and check the activity in **Token history**.

Public booking, customer tracking, TV displays, and WhatsApp remain labelled previews. [Queue API](queue-api.md)
