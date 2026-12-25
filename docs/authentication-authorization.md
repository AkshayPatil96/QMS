# Staff authentication and authorization

## Create the first superadmin

Start local PostgreSQL and Redis with `pnpm infra:up` and apply the migrations with `pnpm db:migrate`. Run `pnpm auth:bootstrap-admin` from the repository root with `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` set in your shell. Use a unique password of 8–128 characters. This PowerShell example assumes you are in `qms-app`.

```powershell
$env:BOOTSTRAP_ADMIN_EMAIL = 'admin@example.test'
$password = Read-Host 'Superadmin password (8–128 characters)' -AsSecureString
$env:BOOTSTRAP_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $password).Password

try {
    pnpm.cmd auth:bootstrap-admin
} finally {
    Remove-Item Env:BOOTSTRAP_ADMIN_PASSWORD
}
```

The operator command uses the configured `DATABASE_URL`, hashes the password with Argon2id, and logs the bootstrap action in `AuditLog`. It refuses to promote or replace an existing account. Running it again for the same active superadmin leaves the original credentials intact. [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

## Staff API

| Route                           | Behavior                                                                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/auth/login`       | Accepts JSON `email` and `password`. On success, responds `204` and sets the session cookies.                                   |
| `POST /api/v1/auth/owner-setup` | Accepts the one-time setup `code` and chosen `password`. Responds `204` when the account is ready for sign-in.                  |
| `POST /api/v1/auth/refresh`     | Accepts the refresh cookie and replaces it with a new one. Responds `204` and issues a fresh access cookie.                     |
| `POST /api/v1/auth/logout`      | Revokes the session identified by the access or refresh cookie, clears both cookies, and responds `204`.                        |
| `GET /api/v1/auth/me`           | Returns the authenticated staff user's public profile and platform role.                                                        |
| `GET /api/v1/auth/memberships`  | Returns the user's active organization memberships and roles, with each organization's `plan` (state, features and pause date). |

For a local API test, send `Origin: http://localhost:3000` on the auth `POST` routes and keep the cookies returned by login. The origin must exactly match an entry in `CORS_ORIGINS`. The same check applies to other state-changing requests using session cookies. Browser clients send requests with credentials enabled and keep session tokens in HttpOnly cookies. [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)

Access JWTs default to 15 minutes. Refresh sessions default to 30 days from sign-in. Set `JWT_ACCESS_TTL_SECONDS` and `REFRESH_SESSION_TTL_SECONDS` to configure those lifetimes. Refresh rotates a random token in the existing session with an atomic database update. A token can succeed only once, so clients should serialize refresh requests. PostgreSQL stores only the refresh token hash. Protected requests check the session on each call, so logout and account deactivation take effect even when a JWT has time remaining.

Cookies are host-only by default. The access cookie uses `/`, and the refresh cookie uses `/api/v1/auth`. `AUTH_COOKIE_DOMAIN` allows an explicit shared cookie domain when the deployment needs one. `AUTH_COOKIE_SAME_SITE` defaults to `lax`. Production cookies always use `Secure`, as do cookies configured with `SameSite=None`.

Redis limits login to five attempts per normalized email and 60 per client IP per 15 minutes. Refresh and logout each allow 60 requests per IP per minute. The two authenticated read endpoints are limited per user. A request above its limit receives `429`. Auth endpoints return `503` if Redis cannot enforce the limit. Behind a host's proxy, set `CLIENT_IP_HEADER` to the header in which that proxy puts the visitor's address, or every visitor shares one limit. Set it only when the proxy always overwrites the header. See [Deployment](deployment.md).

## Permissions and ownership

Platform and organization permissions use separate matrices. Active organization membership is required for tenant routes, including for platform operators.

| Role                | Access                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| Platform superadmin | Create and manage organizations and replace pending owner setup codes through explicit platform routes.       |
| Owner               | Read and manage organization settings and operations, assign organization roles and change membership status. |
| Administrator       | Read and manage organization settings and operations. Manage receptionist and service provider memberships.   |
| Receptionist        | Read relevant organization, location, service and provider data.                                              |
| Service provider    | Read relevant operational data and assignments for their linked provider record.                              |

Use `@RequirePlatformPermission()` on platform administration routes and `@RequireOrganizationPermission()` on tenant routes. Membership access changes recheck the actor's current role and run in a transaction that locks the organization before counting active owners. Only owners can grant or modify admin or owner memberships. The transaction prevents demoting or deactivating the last active owner and records each successful access change. Future membership and account-deactivation entry points must preserve this invariant.

## Onboard an organization

Sign in as a superadmin and keep its cookies in a separate client session. Send `POST /api/v1/admin/organizations` with the organization, owner, and initial branch. Use the same trusted `Origin` header required by login for all mutations.

```json
{
  "name": "Demo Clinic",
  "slug": "demo-clinic",
  "businessCategory": "HEALTHCARE",
  "email": "clinic@example.test",
  "phone": "+91 00000 00000",
  "owner": {
    "email": "owner@example.test",
    "firstName": "Demo",
    "lastName": "Owner"
  },
  "branch": {
    "name": "Main",
    "slug": "main",
    "addressLine1": "Example Street",
    "city": "Pune",
    "state": "Maharashtra",
    "postalCode": "000000"
  }
}
```

The response contains `organization`, `branch`, `settings`, `owner`, and `ownerSetup`. Creation commits with the first owner membership, branch, default settings, and an audit record. The branch inherits the organization's timezone unless one is supplied. For an existing active owner, provide their email. Their account, password, and other memberships are preserved, and `ownerSetup` is `null`.

Add an optional `subscription` to choose what the organization can use. Without it, the organization gets the base product only and cannot create queues. The platform workspace sets it in the Plan step, with Tokens on by default.

```json
{
  "subscription": {
    "features": [{ "feature": "TOKENS", "pricePaise": 99900 }],
    "basePricePaise": 0,
    "includedBranches": 1,
    "extraBranchPricePaise": 0,
    "activeUntil": "2027-01-31",
    "graceDays": 7
  }
}
```

Only `features` is required. Prices are paise per month. A feature can have an `endsOn` date for a trial. `activeUntil` is the last paid day, and leaving it out means no end date. `TOKENS` and `WEBSITE` can be turned on so far; `WEBSITE` also needs `websiteTier`, `HOME` or `FULL`. To change the plan later, see [subscriptions and payments](management-api.md#subscriptions-and-payments).

In the platform workspace, copy the single-use owner setup link and send it privately to the verified recipient. The link keeps its token in a URL fragment that the setup page clears from the address bar after reading it. The owner chooses a password and returns to sign-in. Automatic email delivery is deferred.

For an API-only test, submit `code` and a chosen `password` of 8–128 characters to `POST /api/v1/auth/owner-setup`. The code expires after 24 hours. A `204` means the owner can sign in. Verify access with `GET /api/v1/auth/memberships` in the owner's client session. PostgreSQL stores the code hash. [OWASP one-time credential setup guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)

| Superadmin route                                                        | Behavior                                                                                                                                      |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/admin/organizations`                                       | Lists organizations. Supports `page`, `limit`, and optional `status` filtering.                                                               |
| `GET /api/v1/admin/organizations/:id`                                   | Returns the organization, first branch, settings, and active owner memberships.                                                               |
| `PATCH /api/v1/admin/organizations/:id/status`                          | Accepts `{"status":"ACTIVE"}` or `{"status":"INACTIVE"}`. Deactivation blocks access to that tenant and preserves memberships.                |
| `POST /api/v1/admin/organizations/:id/owners/:membershipId/setup-token` | Issues a replacement code for a pending owner and invalidates any previous code. Also use it if an existing pending owner needs a fresh code. |

See [local development](local-development.md) for the web sign-in URL and seeded accounts.
