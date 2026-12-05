# Staff authentication and authorization

## Create the first superadmin

Start local PostgreSQL and Redis with `pnpm infra:up`, apply the migration with `pnpm db:migrate`, then run `pnpm auth:bootstrap-admin` from the repository root with `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` set in your shell. Use a unique password of 12–128 characters. For example, in PowerShell:

```powershell
$env:BOOTSTRAP_ADMIN_EMAIL = 'admin@example.test'
$password = Read-Host 'Superadmin password' -AsSecureString
$env:BOOTSTRAP_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $password).Password
try { pnpm auth:bootstrap-admin } finally { Remove-Item Env:BOOTSTRAP_ADMIN_PASSWORD }
```

The operator command uses the configured `DATABASE_URL`, hashes the password with Argon2id, and logs the bootstrap action in `AuditLog`. It refuses to promote or replace an existing account. Running it again for the same active superadmin leaves the original credentials intact. [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

## Staff API

| Route                          | Behavior                                                                                                    |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/auth/login`      | Accepts JSON `email` and `password`. On success, responds `204` and sets the session cookies.               |
| `POST /api/v1/auth/refresh`    | Accepts the refresh cookie and replaces it with a new one. Responds `204` and issues a fresh access cookie. |
| `POST /api/v1/auth/logout`     | Revokes the session identified by the access or refresh cookie, clears both cookies, and responds `204`.    |
| `GET /api/v1/auth/me`          | Returns the authenticated staff user's public profile and platform role.                                    |
| `GET /api/v1/auth/memberships` | Returns the user's active organization memberships and roles.                                               |

For a local API test, send `Origin: http://localhost:3000` on the three `POST` routes and keep the cookies returned by login. The origin must exactly match an entry in `CORS_ORIGINS`. The same check applies to other state-changing requests using session cookies. Browser clients send requests with credentials enabled and keep tokens in the HTTP-only cookies. [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)

Access JWTs default to 15 minutes. Refresh sessions default to 30 days from sign-in. Set `JWT_ACCESS_TTL_SECONDS` and `REFRESH_SESSION_TTL_SECONDS` to configure those lifetimes. Refresh rotates a random token in the existing session with an atomic database update. A token can succeed only once, so clients should serialize refresh requests. PostgreSQL stores only the refresh token hash. Protected requests check the session on each call, so logout and account deactivation take effect even when a JWT has time remaining.

Cookies are host-only by default. The access cookie uses `/`, and the refresh cookie uses `/api/v1/auth`. `AUTH_COOKIE_DOMAIN` allows an explicit shared cookie domain when the deployment needs one. `AUTH_COOKIE_SAME_SITE` defaults to `lax`. Production cookies always use `Secure`, as do cookies configured with `SameSite=None`.

Redis limits login to five attempts per normalized email and 60 per client IP per 15 minutes. Refresh and logout each allow 60 requests per IP per minute. The two authenticated read endpoints are limited per user. A request above its limit receives `429`. Auth endpoints return `503` if Redis cannot enforce the limit. When deploying behind a reverse proxy, configure the trusted proxy boundary before relying on forwarded client addresses.

## Permissions and ownership

Platform and organization permissions use separate matrices. `SUPER_ADMIN` grants the platform organization-management permission. It does not grant membership in any organization. Organization roles range from owner and admin to receptionist and service provider. Provider assignment reads still need an ownership check on the resource.

Use `@RequirePlatformPermission()` on platform administration routes and `@RequireOrganizationPermission()` on tenant routes. Membership access changes recheck the actor's current role and run in a transaction that locks the organization before counting active owners. Only owners can grant or modify admin or owner memberships. The transaction prevents demoting or deactivating the last active owner and records each successful access change. Future membership and account-deactivation entry points must preserve this invariant.

Section 10 adds tenant creation and onboarding. Staff can sign in through the API now. The web sign-in interface comes with the frontend phase.
