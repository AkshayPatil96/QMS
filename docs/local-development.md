# Local development

## Start the workspace

1. Install the Node.js and pnpm versions pinned in `.nvmrc` and `package.json`. Start Docker Desktop or the Docker daemon with the Compose plugin.
2. Copy `.env.example` to `.env` in `qms-app`. Set `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `JWT_ACCESS_SECRET`, `STORAGE_ACCESS_KEY_ID` and `STORAGE_SECRET_ACCESS_KEY`. Put the matching passwords in `DATABASE_URL` and `REDIS_URL`, percent-encoding reserved URL characters.
3. From the repository root run the commands below. In Windows PowerShell, use `pnpm.cmd` if the execution policy blocks `pnpm.ps1`.

```sh
pnpm install --frozen-lockfile
pnpm infra:up
pnpm storage:setup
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

| Keys                                                                                 | Purpose                                                            |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| `NODE_ENV`, `API_PORT`, `SWAGGER_ENABLED`                                            | API mode, port and Swagger visibility                              |
| `CLIENT_IP_HEADER`                                                                   | Visitor address behind a host's proxy; empty locally               |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`, `DATABASE_URL` | Local PostgreSQL service and Prisma connection                     |
| `REDIS_PASSWORD`, `REDIS_PORT`, `REDIS_URL`                                          | Local Redis service and API connection                             |
| `JWT_ACCESS_SECRET`, `JWT_ACCESS_TTL_SECONDS`, `REFRESH_SESSION_TTL_SECONDS`         | Access signing secret and session lifetimes                        |
| `AUTH_COOKIE_SAME_SITE`, `AUTH_COOKIE_DOMAIN`, `CORS_ORIGINS`                        | Browser cookie and trusted-origin behavior                         |
| `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`                                  | First administrator through the operator command                   |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_DEMO_PASSWORD`                      | Demo administrator and staff sign-in credentials                   |
| `NEXT_PUBLIC_API_URL`                                                                | Browser-visible API base URL                                       |
| `NEXT_PUBLIC_SUPPORT_CONTACT`                                                        | Contact shown to clinics in payment messages                       |
| `SITES_DOMAIN`, `SITES_INDEXED`, `APP_WEB_URL`                                       | Clinic websites; see [the demo sites](#open-a-demo-clinic-website) |
| `VERCEL_TOKEN`, `VERCEL_PROJECT_ID`                                                  | Clinics' own domains; production only, leave empty locally         |
| `STORAGE_*`                                                                          | File uploads; see [File storage](file-storage.md)                  |

## Choose a sign-in path

To start with an empty workspace, create the operator account with `pnpm auth:bootstrap-admin` and onboard the first organization from the platform workspace. Follow the [authentication guide](authentication-authorization.md).

For an existing migrated development or dedicated demo database, set `SEED_ADMIN_EMAIL` to a fictional `.test` address and choose passwords of 8–128 characters for `SEED_ADMIN_PASSWORD` and `SEED_DEMO_PASSWORD`. Run `pnpm db:seed` manually. The seed uses the existing active superadmin if present, preserves fixture credentials and settings on repeat runs, and is blocked in production mode. Demo fees, doctor credentials, registration details and Marathi and Hindi names are only written when a record is first created, so recreate the database to get them in an older demo.

| Demo sign-in                                   | Workspace                             |
| ---------------------------------------------- | ------------------------------------- |
| Your `SEED_ADMIN_EMAIL` or existing superadmin | Platform administration               |
| `clinic.owner@qms-demo.test`                   | City Care Clinic owner                |
| `dental.owner@qms-demo.test`                   | Smile Care Dental Clinic owner        |
| `pearl.owner@qms-demo.test`                    | Pearl Dental Care owner               |
| `movewell.owner@qms-demo.test`                 | MoveWell owner                        |
| `reception@qms-demo.test`                      | Reception at both organizations       |
| `clinic.provider@qms-demo.test`                | Clinic provider and their assignments |
| `dental.provider@qms-demo.test`                | Dentist and their assignments         |
| `pearl.provider@qms-demo.test`                 | Pearl Dental Care dentist             |
| `movewell.provider@qms-demo.test`              | MoveWell physiotherapist              |

The demo staff use `SEED_DEMO_PASSWORD`. Use the original passwords if you have already seeded the database. See [testing](testing-strategy.md) for dedicated test setup.

## Try a walk-in queue

The demo seed creates one queue per sample organization for an offering with an assigned provider. Rerun `pnpm db:seed` after applying the queue migration to add these queues to an existing demo database. The seed preserves queue settings, credentials, sessions, and tokens across runs.

1. Sign in as the clinic or dental clinic owner and open **Queue settings** to review the seeded queue. For a new queue, choose an active branch and an offered service. Assign at least one active provider to that offering before calling tokens.
2. Sign in as `reception@qms-demo.test`, choose the organization, and open **Live Queue**. Select the queue and choose **Open queue** to start a session for the branch’s local date.
3. Choose **Add walk-in** and generate a token. Use a fictional name and select **Check in now**, or check in later from the token drawer.
4. Choose **Call next**, **Start service**, and **Complete**. Confirm that another signed-in browser sees the updated queue, then close the session and check the activity in **Token history**.

## Try online booking and the reception display

1. Run `pnpm db:migrate` and set `PUBLIC_TRACKING_KEYS='{"1":"your-generated-tracking-secret"}'` in `.env`, using a separate secret of at least 32 characters. Restart the API after changing `.env`.
2. As the owner, edit a queue in **Queue settings**, enable **Allow public booking**, and save. Choose **Booking link & QR** to open the public page or download a scannable PNG. A phone opening the QR needs a web origin and API address it can reach. Use a staging HTTPS URL or configure both local apps for your LAN before scanning from another device.
3. As a receptionist, open the queue session. Open the booking link in a separate browser window, join the queue, and choose **Track my token**. The same token appears as **Online booking** in Live Queue. Check in, call, start, and complete the token. The tracker refreshes automatically and allows cancellation while the token is waiting.
4. As the owner, open **Display Screens**, choose the queue, and create a private display link. Save and open it on the TV. When a session is open, it shows active calls and eligible waiting token labels. Replace or revoke the link to disconnect screens using the previous link.

The tracker and display fetch a fresh snapshot every five seconds while visible and refresh on reconnect. [Public queue API](public-queue-api.md)

## Open a demo clinic website

The demo seed publishes a website for every sample clinic. Browsers send every `*.localhost` address to your computer, so these work with `pnpm dev` and no other setup:

| Address                                                           | Clinic                   | Size           | Design       | Languages               |
| ----------------------------------------------------------------- | ------------------------ | -------------- | ------------ | ----------------------- |
| [city-care.localhost:3000](http://city-care.localhost:3000)       | City Care Clinic         | Full website   | Sunrise      | English, Marathi, Hindi |
| [smile-care.localhost:3000](http://smile-care.localhost:3000)     | Smile Care Dental Clinic | Home page      | Pulse        | English, Marathi        |
| [pearl-dental.localhost:3000](http://pearl-dental.localhost:3000) | Pearl Dental Care        | Custom website | Pearl Dental | English, Marathi, Hindi |
| [movewell.localhost:3000](http://movewell.localhost:3000)         | MoveWell                 | Custom website | MoveWell     | English, Marathi, Hindi |

Pearl Dental Care and MoveWell show clinics what a [custom website](management-api.md#custom-websites) can look like. Their pages say that they are not real clinics, and search engines are told to skip them.

Change a fee, a doctor or opening hours in the dashboard and reload the site to see it. "Join the queue" appears once a queue allows public booking. To change the text, photos or design, sign in as the clinic's owner, open **Website** and publish.

Start the web app without `--hostname 127.0.0.1`. With it, Next.js loses the clinic's address and every site returns 404.

| Key             | Set it on       | Local default                         | Production                                                                                                          |
| --------------- | --------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `SITES_DOMAIN`  | API and web app | `localhost`                           | The domain of the free addresses. Clinic sites are off while it is empty                                            |
| `SITES_INDEXED` | Web app         | Off, so search engines skip the sites | `true`, on production only                                                                                          |
| `APP_WEB_URL`   | API and web app | `http://localhost` on the same port   | The app's own address. Without it, clinic sites have no "Join the queue" button and clinics' own domains don't work |

Next.js does not read the root `.env`. Set the web app's values in `apps/web/.env.local` or in the shell.
