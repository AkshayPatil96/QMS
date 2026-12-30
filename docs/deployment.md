# Deployment

How to put the product online for the first time, and how to run it after that. Follow the steps in order; later steps need values from earlier ones.

| Part                       | Host                                                  | Location  | Cost per month                 |
| -------------------------- | ----------------------------------------------------- | --------- | ------------------------------ |
| Web app and clinic sites   | Vercel Pro                                            | Mumbai    | $20                            |
| API and its queue schedule | DigitalOcean App Platform, 512 MB container           | Bangalore | $5                             |
| Rate-limit counters        | Valkey (works like Redis), 512 MB container           | Bangalore | $5                             |
| Database                   | Supabase Free, PostgreSQL 17                          | Mumbai    | $0                             |
| Photos and certificates    | Cloudflare R2, see [File storage](file-storage.md)    |           | $0 while within its free limit |
| Email invitations          | Resend, see [Staff invitations](staff-invitations.md) |           | $0 while within its free limit |

About $30 a month plus tax and domains, at the prices of December 2026. Vercel's free plan is [only for personal or non-commercial use](https://vercel.com/legal/terms), so a product we sell needs Pro.

## The free database has limits

[Supabase Free](https://supabase.com/pricing) suits a demo and one pilot clinic. **Move to Supabase Pro ($25 a month) before the first paying clinic.** It is an upgrade of the same project, so no data moves and no setting changes.

| Limit on the free plan      | What it means for us                                                                                                                                                                                                                                                                                     |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No automatic backups        | If data is lost, it is gone. Until the upgrade, [make backups by hand](#back-up-the-free-database)                                                                                                                                                                                                       |
| 5 GB of data out each month | Live screens refresh every 5 seconds. One waiting-room screen uses about 0.6 GB a month, a reception desk that is open all day about 2.5 GB, and each hour of one patient's tracking page about 3 MB. Together that is roughly one busy clinic. Supabase then restricts the project until the next month |
| 500 MB of data              | Enough for a pilot. Watch it on the Supabase usage page                                                                                                                                                                                                                                                  |
| Paused after a quiet week   | Does not affect us while the API runs, because it checks the queue schedules every minute                                                                                                                                                                                                                |

The traffic figures come from measuring our own pages with 25 patients waiting, for a clinic open 10 hours a day, 26 days a month. The same test put the database 25 ms away, about the distance from Bangalore to Mumbai: a live page answered in about half a second, which allows roughly 100 live screens at once.

Two other free databases were ruled out for the same reason, that our API is never idle. Neon Free includes [100 compute hours a month](https://neon.com/faqs/free-plan-limits-and-quotas) and staying on uses about 180. Prisma Postgres Free includes [200,000 queries a month](https://www.prisma.io/postgres/free-postgresql-hosting), and a single waiting-room screen passes that.

## Before you start

- Accounts on Vercel (Pro), DigitalOcean, Supabase, Cloudflare and Resend. Turn on two-step sign-in on each: any one of them can expose or stop the product.
- A main domain. The app and the API must share it, as `app.<domain>` and `api.<domain>`, or sign-in cookies will not work.
- A domain for the free clinic addresses, preferably a separate one. `city-care.<sites domain>` is a clinic's site.
- Docker Desktop, and this repository on your computer.
- A release. Hosting deploys the `main` branch, so merge `staging` into `main` first.

Keep every password and key in a password manager. Never put one in a chat, an email or this repository.

## 1. Database on Supabase

1. Create a project in **South Asia (Mumbai)**. Let Supabase generate the password; one with only letters and digits avoids trouble in step 4.
2. Turn the Data API off: open **Integrations → Data API** and switch off **Enable Data API**.

   > **Do not skip this.** The Data API can publish our tables, including patients' names and phone numbers, to anyone who has the project's public key. We do not use it.

3. Under **Database → Settings → SSL Configuration**, turn on **Enforce SSL on incoming connections**.
4. In the same settings, under **Connection pooling**, raise **Pool Size** from 15 to 30. During a release the old and the new API run side by side with up to 10 connections each.
5. Choose **Connect → Session pooler** and copy the address. The other two will not do: the direct connection needs IPv6, which DigitalOcean does not have, and migrations need session mode. Put in the password and add this to the end:

   ```text
   ?sslmode=verify-full&sslrootcert=/app/packages/database/supabase-ca.crt
   ```

   The result is the value of `DATABASE_URL`. The addition makes the API and the migrations refuse any server that cannot prove it is Supabase.

## 2. File storage

Follow [Set up Cloudflare R2](file-storage.md#set-up-cloudflare-r2). List `https://app.<domain>` as the web origin.

## 3. Email

Verify the sending domain in Resend and create an API key that can only send. See [Staff invitations](staff-invitations.md).

## 4. API on DigitalOcean

1. Allow DigitalOcean to read the repository on [its GitHub page](https://cloud.digitalocean.com/apps/github/install).
2. Copy `.do/app.yaml` to `.do/app.private.yaml`. Git ignores the copy.
3. In the copy, replace every `CHANGE-ME`:

   | Setting                       | Value                                                                                                    |
   | ----------------------------- | -------------------------------------------------------------------------------------------------------- |
   | `DATABASE_URL`                | From step 1                                                                                              |
   | `APP_WEB_URL`, `CORS_ORIGINS` | `https://app.<domain>`                                                                                   |
   | `SITES_DOMAIN`                | The domain of the clinic addresses, without `https://`                                                   |
   | `JWT_ACCESS_SECRET`           | A new secret, see below                                                                                  |
   | `PUBLIC_TRACKING_KEYS`        | `'{"1":"another new secret"}'` with these quotes. Keep this one: changing it breaks existing token links |
   | `STAFF_INVITE_FROM_EMAIL`     | The sender address from step 3                                                                           |
   | `RESEND_API_KEY`              | From step 3                                                                                              |
   | `STORAGE_*`                   | From step 2                                                                                              |

   Run this once for each secret:

   ```sh
   node -p "require('node:crypto').randomBytes(32).toString('hex')"
   ```

4. Create a DigitalOcean API token with write access. Then, in PowerShell in the repository folder:

   ```powershell
   $env:DIGITALOCEAN_ACCESS_TOKEN = [System.Net.NetworkCredential]::new('', (Read-Host 'Token' -AsSecureString)).Password
   docker run --rm -e DIGITALOCEAN_ACCESS_TOKEN -v "${PWD}/.do:/spec:ro" digitalocean/doctl apps create --spec /spec/app.private.yaml
   Remove-Item Env:DIGITALOCEAN_ACCESS_TOKEN
   ```

5. Delete `.do/app.private.yaml` and the token. From now on, change settings in the app's dashboard. `DATABASE_URL` is there twice, on `api` and on `migrate`; always change both.
6. Watch the first deployment under **Activity**. It builds the container, updates the database, then starts the API. If a setting is missing or wrong, the runtime log names it.
7. Under **Networking**, add the domain `api.<domain>`, choose **You manage your domain**, and create the CNAME it shows in Cloudflare. Set the record to **DNS only** (grey cloud). Through Cloudflare's proxy the API could mistake Cloudflare for the visitor, and all visitors would share one sign-in limit. DigitalOcean does not support domains with DNSSEC, so it must be off.

`https://api.<domain>/api/v1/health/ready` should now show `{"status":"ok"}`.

## 5. Web app on Vercel

1. Import the repository and set **Root Directory** to `apps/web`. Vercel finds the build command itself.
2. Add these environment variables for **Production**:

   | Variable                       | Value                                                                |
   | ------------------------------ | -------------------------------------------------------------------- |
   | `NEXT_PUBLIC_API_URL`          | `https://api.<domain>/api/v1`                                        |
   | `NEXT_PUBLIC_SUPPORT_CONTACT`  | Phone, WhatsApp number or email that clinics see in payment messages |
   | `APP_WEB_URL`                  | `https://app.<domain>`                                               |
   | `SITES_DOMAIN`                 | The same value as on the API                                         |
   | `SITES_INDEXED`                | Leave out for now. `true` lets search engines list the clinic sites  |
   | `ENABLE_EXPERIMENTAL_COREPACK` | `1`, so Vercel uses the pnpm version this repository names           |

3. Deploy, then add `app.<domain>` under **Domains** and create the CNAME it shows, as **DNS only**.
4. Add `*.<sites domain>` under **Domains**. To get certificates for every clinic address, Vercel needs one of these:
   - the domain uses Vercel's nameservers, which is simplest if it serves nothing else, or
   - it stays on Cloudflare with a CNAME for `*` and [two NS records for `_acme-challenge`](https://vercel.com/docs/domains/working-with-domains/add-a-domain). Vercel shows the values.

A change to a variable takes effect after the next deployment. Only `main` is deployed: other branches have no API to talk to.

### Let the API connect clinics' own domains

The operator adds a clinic's domain in our app, and the API passes it to Vercel. Until this is set up, everything else works and connecting a domain says that it is not set up yet.

1. In Vercel, open your [account tokens](https://vercel.com/account/tokens) and create one with the team of this project as its **Scope** and **All Projects** selected.

   > This token can change everything in that team, so keep nothing else in the team. [A token for one project](https://vercel.com/docs/accounts/access-tokens) would be safer, but by Vercel's rules it may not read whether a domain's DNS is right. We could not try that yet. If it turns out to work in step 7, use it instead.

2. Choose when it expires and put a reminder in your calendar. After that day, no domain can be added, checked or removed until there is a new token. Sites keep working at both addresses, but one day later the free addresses stop leading to the domains.
3. In DigitalOcean, add two environment variables to `api`: `VERCEL_TOKEN` with **Encrypt** switched on, and `VERCEL_PROJECT_ID` from the project's **Settings → General** in Vercel. The API restarts by itself.

`APP_WEB_URL` must be right on Vercel for this: the web app treats every other domain that leads to it as a clinic's website.

WhatsApp messages are off until you [set up Meta](whatsapp.md#set-up-meta). Add its settings to `api` in the same way, with **Encrypt** switched on for the token and both secrets.

## 6. First administrator

In DigitalOcean open the app's **Console** tab and choose `api`. Type this with your own email, and a unique password of 8–128 characters:

```sh
read -r BOOTSTRAP_ADMIN_EMAIL
read -rs BOOTSTRAP_ADMIN_PASSWORD
export BOOTSTRAP_ADMIN_EMAIL BOOTSTRAP_ADMIN_PASSWORD
node apps/api/dist/modules/auth/bootstrap-admin.js
exit
```

The first two lines each wait for you to type a value and press Enter; the password stays hidden. Never run the demo seed here. It refuses to run in production.

## 7. Check before inviting a clinic

- [ ] Sign in at `https://app.<domain>`, create a test clinic, open its owner link and sign in as the owner.
- [ ] Upload a logo, and open a certificate you uploaded.
- [ ] Invite a staff member and receive the email.
- [ ] Open a queue, book from a phone on mobile data, and follow the token.
- [ ] Publish the test clinic's website and open it at its free address.
- [ ] Connect a real domain to the test clinic: **Connect domain** on its organization page, add the records it shows where the domain was bought, then **Check now**. Open the domain, its `www` address and the free address on a phone; all three must end at `https://<domain>`. Then remove it and open the free address again.
- [ ] Check that visitors do not share one limit. Sign in on a phone using mobile data. Then run this on the computer; the last answers must be `429` (too many requests):

  ```powershell
  1..64 | ForEach-Object { curl.exe -s -o NUL -w "%{http_code} " -X POST -H "Origin: https://app.<domain>" https://api.<domain>/api/v1/auth/logout }
  ```

  Within the same minute, sign out on the phone. It must work. Then run the command once more with `-H "do-connecting-ip: 198.51.100.9"` added: it must still answer `429`, which shows that nobody can pretend to be another visitor.

- [ ] Open `https://<project>.supabase.co/rest/v1/users`. It must show an error, not data.
- [ ] Make a backup, and restore it once into a spare database.
- [ ] Point an uptime monitor at `https://api.<domain>/api/v1/health/ready` and `https://app.<domain>/login`. DigitalOcean already emails about failed releases, high memory and restarts.

## Releasing a new version

Merging `staging` into `main` releases both parts. DigitalOcean applies new database migrations first. If one fails, the release stops and the old version keeps running.

For up to a few minutes the old API runs on the new database, and the web app may be newer or older than the API. So a release should only add to the database; remove a column in a later release, once nothing uses it.

To go back:

- **API**: **Activity → Rollback** next to an earlier deployment.
- **Web app**: **Deployments**, then **Instant Rollback** on an earlier one.

Neither changes the database back. That is another reason to only add to it.

## Back up the free database

Do this daily while a pilot clinic uses the product, and before each release. In PowerShell in the repository folder, with Docker Desktop running:

```powershell
$env:DATABASE_URL = [System.Net.NetworkCredential]::new('', (Read-Host 'Database address' -AsSecureString)).Password
docker run --rm -e DATABASE_URL -v "${PWD}/packages/database:/app/packages/database:ro" -v "${HOME}/qms-backups:/backup" postgres:17-alpine sh -c 'pg_dump $DATABASE_URL --schema=public --format=custom --file=/backup/qms-$(date +%F).dump'
Remove-Item Env:DATABASE_URL
```

The file appears in `qms-backups` in your user folder. It holds patients' names and phone numbers, so keep it on an encrypted disk and delete old copies.

To restore, set `DATABASE_URL` to a **new, empty** database in the same way and run this with the name of the file:

```powershell
docker run --rm -e DATABASE_URL -v "${PWD}/packages/database:/app/packages/database:ro" -v "${HOME}/qms-backups:/backup" postgres:17-alpine sh -c 'pg_restore --no-owner --no-privileges --schema=public --dbname=$DATABASE_URL /backup/qms-2026-12-25.dump'
```

## Connecting a clinic's own domain

The clinic buys the domain in its own name and renews it. We never need its password.

1. Open the clinic under **Organizations** and choose **Connect domain**.
2. The clinic's owner finds the records under **Website → Address** and adds them where the domain was bought. If records with the same name and another value are there, they have to go. If the domain's DNS is at Cloudflare, they must be **DNS only**.
3. We check every hour, or press **Check now**. It can take from a few minutes to two days until the domain works.

Nameservers and email records stay as they are. When the clinic does not renew a domain or moves it away, the free address works again within about an hour. Then use **Remove domain**.

## Growing

| When                                  | Change                                                                                                                                           |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Before the first paying clinic        | Supabase Pro: daily backups kept for 7 days, 250 GB of traffic, never paused                                                                     |
| Live pages feel slow, or many clinics | Move the database next to the API with DigitalOcean Managed PostgreSQL in Bangalore. Back up, restore, change `DATABASE_URL` and its certificate |
| Memory alerts                         | A 1 GB container for the API                                                                                                                     |
| One API container is not enough       | Raise the instance count. The queue schedule is safe to run in several at once. Check the database's connection limit first: up to 10 for each   |

## What is in the repository

| File                                | Purpose                                                                          |
| ----------------------------------- | -------------------------------------------------------------------------------- |
| `Dockerfile`, `.dockerignore`       | The container for the API and the migrations. CI builds it on every pull request |
| `.do/app.yaml`                      | The DigitalOcean app: API, Valkey, migration job and alerts                      |
| `apps/web/vercel.json`              | Vercel location (Mumbai) and which branch it deploys                             |
| `packages/database/supabase-ca.crt` | Supabase's public certificate, valid until April 2031. It is not a secret        |
