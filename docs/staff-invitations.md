# Staff invitations

In the organization workspace, open **Staff → Invite staff member**. Enter an email and choose a role. Owners can invite administrators, receptionists, and service providers. Administrators can invite receptionists and service providers.

## Local development

Apply the migration with `pnpm db:migrate` from `qms-app` and restart the API. On Windows, use `pnpm.cmd` if PowerShell blocks `pnpm.ps1`. The invitation dialog offers **Copy invitation link** when the API runs in development or test mode. Open that link in a private window to test a first-time account. The recipient enters their name and password, then signs in. An existing QMS user signs in on the invitation page and accepts with their current password.

The link expires after 24 hours. **Resend** produces a replacement link and expires the previous one. **Revoke** removes the invitation. Clinic access starts when the intended recipient accepts the invitation.

## Production email

Set the following variables on the API server. Use a Resend sending key and an address from a verified sending domain. Use the public HTTPS frontend origin as `APP_WEB_URL` and include that origin in `CORS_ORIGINS`. [Resend domain verification](https://resend.com/docs/dashboard/domains/introduction)

```dotenv
APP_WEB_URL=https://qms.example.com
RESEND_API_KEY=<server-side-resend-key>
STAFF_INVITE_FROM_EMAIL=staff@example.com
```

Production sends the invite through Resend and shows delivery status. If delivery cannot be confirmed, check the sender configuration and use **Resend** from Staff. The API keeps the invitation token in the URL fragment and stores only its hash. The invitation page clears the fragment after reading it. [Resend sending API](https://resend.com/docs/api-reference/emails/send-email)

## API routes

The tenant-scoped `GET` and `POST /api/v1/organizations/:organizationId/staff-invitations` routes list and issue invitations. Use `POST /:invitationId/resend` or `DELETE /:invitationId` under that path for pending invites. The recipient page uses `POST /api/v1/auth/staff-invitation/preview`, `/setup`, or `/accept`. Setup creates a new account, and accept requires the matching signed-in account. The existing memberships API still supports attaching an active account directly.
