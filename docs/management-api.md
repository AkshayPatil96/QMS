# Organization management API

All paths below use `/api/v1`. Sign in first. Browser requests that modify records must include the authentication cookie and use a trusted origin.

## Organization and settings

| Method  | Path                                      | Access                      |
| ------- | ----------------------------------------- | --------------------------- |
| `PATCH` | `/admin/organizations/:id`                | Superadmin                  |
| `GET`   | `/organizations/:organizationId`          | Active organization members |
| `PATCH` | `/organizations/:organizationId`          | Owner or admin              |
| `GET`   | `/organizations/:organizationId/settings` | Active organization members |
| `PATCH` | `/organizations/:organizationId/settings` | Owner or admin              |

Profile updates can change `name`, `slug`, `businessCategory`, `email`, `phone`, `timezone`, and `logoUrl`. Send `logoUrl: null` to clear the logo. The tenant route also accepts `translations` (see below). Platform administrators change organization status through the existing `/admin/organizations/:id/status` route.

Settings updates can change `customerLabel`, `providerLabel`, `serviceLabel`, `defaultLocale`, and `showDoctorPhotos`. Doctor photos are left out of public pages, including the rate card, until `showDoctorPhotos` is `true`.

## Subscriptions and payments

Superadmin only. Dates are calendar days (`YYYY-MM-DD`) and prices are whole paise per month.

| Method | Path under `/admin`                           | Purpose                                                      |
| ------ | --------------------------------------------- | ------------------------------------------------------------ |
| `GET`  | `/subscriptions`                              | Every organization's plan, earliest paid-until date first    |
| `GET`  | `/organizations/:id/subscription`             | One plan with its state, monthly total and next period       |
| `PUT`  | `/organizations/:id/subscription`             | Replace the features and change prices, dates, grace or note |
| `POST` | `/organizations/:id/subscription/pause`       | Pause by hand until resumed                                  |
| `POST` | `/organizations/:id/subscription/resume`      | Resume a plan paused by hand                                 |
| `GET`  | `/organizations/:id/payments`                 | Payments, latest first, including voided ones                |
| `POST` | `/organizations/:id/payments`                 | Record money already received                                |
| `POST` | `/organizations/:id/payments/:paymentId/void` | Void a wrong entry                                           |

Both lists accept `page` and `limit`. `GET /subscriptions?due=true` keeps active organizations whose paid-until date is within 7 days or already past.

`PUT` takes the same fields as `subscription` when [onboarding an organization](authentication-authorization.md), plus `updatedAt` from the plan being edited (`null` if it has none). It returns `409` if the plan changed since then. `features` replaces the whole list, so leaving out a feature turns it off; other fields left out keep their value. A `WEBSITE` feature needs `websiteTier`: `HOME` (home page, Terms and Privacy), `FULL`, or `CUSTOM` (a full website with [a design of its own](#custom-websites)). Other features never have one.

The monthly total is the base price, the price of each feature that is on, and the extra branch price for every active branch above the included ones.

Recording a payment needs `amountPaise`, `paidOn`, `method` (`UPI`, `BANK`, `CASH` or `OTHER`), `coversFrom` and `coversUntil`; `reference` is optional. It moves the paid-until date to `coversUntil`, never backwards, and gives a plan without an end date its first one. It does not resume a plan paused by hand. Payments are never edited or deleted. Voiding one needs `activeUntil`, the paid-until date that applies without it (`null` for no end date).

A payment without both dates is a one-time payment, such as the design fee of a custom website. It leaves the paid-until date alone and also works for an organization without a plan. With only one of the dates the API returns `400`. Voiding a one-time payment takes an empty body, `{}`.

Every change is audited with the old and new terms. The operator note is left out of the log.

Owners and admins read their own plan with `GET /organizations/:organizationId/subscription`. It returns the same fields without the operator note. Other roles get `403`; they learn only the state and features, from `GET /auth/memberships`.

The dashboard uses the plan as follows:

- Queue pages and the Booking and QR code settings need Tokens or Appointments, Notifications needs WhatsApp, and Website needs the website. A hidden page opened by its address says the feature is not in the plan.
- When Tokens is turned off during a session, reception, owners and admins keep the queue pages until that session is closed.
- Owners and admins see a reminder from 7 days before the paid-until date or the end of a trial, and a warning during grace. All staff see when the plan is paused.
- Open screens pick up a changed plan within 5 minutes.

Set `NEXT_PUBLIC_SUPPORT_CONTACT` for the web app to the phone number, WhatsApp number or email these messages should show. It is read when the web app is built. Without it they say "Contact us".

## Branches

| Method  | Path under `/organizations/:organizationId` | Access                      |
| ------- | ------------------------------------------- | --------------------------- |
| `GET`   | `/branches` and `/branches/:branchId`       | Active organization members |
| `POST`  | `/branches`                                 | Owner or admin              |
| `PATCH` | `/branches/:branchId`                       | Owner or admin              |

Branch creation requires `name`, `slug`, `addressLine1`, `city`, `state`, and `postalCode`. The timezone defaults to the organization's timezone. Branch slugs are unique within their organization. Updates can set `status` to `INACTIVE` or `ACTIVE`, and `phone`, `addressLine2` or `establishmentType` to `null` to clear them. The optional `establishmentType` is one of `CLINIC`, `DENTAL_CLINIC`, `PHYSIOTHERAPY`, `AYUSH`, `DIAGNOSTIC_LAB`, `IMAGING_CENTRE`, `DAY_CARE`, `NURSING_HOME` or `HOSPITAL`. Branches also accept `registrationNumber`, `registrationAuthority` and `registrationValidUntil` (a `YYYY-MM-DD` date), each clearable with `null`.

Branch and platform organization lists accept `page`, `limit`, `status`, `sortBy` (`name` or `createdAt`), and `sortOrder` (`asc` or `desc`). They return `{ items, total, page, limit }`. The default is 20 items sorted by most recent creation.

The API returns `403` if the caller lacks permission for the requested organization and `404` if a resource ID is absent from that organization.

## Services and providers

| Method  | Path under `/organizations/:organizationId`               | Access                                                    |
| ------- | --------------------------------------------------------- | --------------------------------------------------------- |
| `GET`   | `/services` and `/services/:serviceId`                    | Active organization members                               |
| `POST`  | `/services`                                               | Owner or admin                                            |
| `PATCH` | `/services/:serviceId`                                    | Owner or admin                                            |
| `GET`   | `/branches/:branchId/services`                            | Active organization members                               |
| `PUT`   | `/branches/:branchId/services/:serviceId`                 | Owner or admin                                            |
| `GET`   | `/providers` and `/providers/:providerId`                 | Active organization members                               |
| `POST`  | `/providers`                                              | Owner or admin                                            |
| `PATCH` | `/providers/:providerId`                                  | Owner or admin                                            |
| `GET`   | `/providers/:providerId/assignments`                      | Owner, admin, receptionist, or the provider's linked user |
| `PUT`   | `/providers/:providerId/assignments/:branchId/:serviceId` | Owner or admin                                            |
| `PUT`   | `/providers/:providerId/branches/:branchId/hours`         | Owner or admin                                            |

Services require a `name` and positive `defaultDurationMinutes`. Providers require `firstName`, `lastName`, and `displayName`. A provider's optional `userId` must belong to a member of the same organization. Set `userId: null` to unlink the account.

Both assignment routes require `status` (`ACTIVE` or `INACTIVE`). The branch service route also accepts `feePaise`, `feeNote` and `translations`; the provider route accepts `feePaise`, which overrides the branch fee for that provider. Fees are whole paise from `0` (free) to `100000000`; `null` means not published. Omitted fields keep their value. Fee changes are audited with the old and new amounts. `PUT` sets the status of the same relationship on repeat calls. Assign the service to the branch before assigning a provider to that combination. Service and provider records also support status changes. Each record keeps its own status so links are preserved during deactivation and reactivation.

All lists use the same pagination response as branches. Service lists support `sortBy=name` or `sortBy=createdAt`, and `feeMissing=true` keeps services offered at an active branch without a fee. Provider lists support `sortBy=displayName` or `sortBy=createdAt`. Assignment lists support `status` and `sortOrder` by creation time.

## Clinic profile and translations

Providers accept `qualifications`, `registrationCouncil` and `registrationNumber`, each clearable with `null`.

Branches accept `mapsUrl` (an `https` Google Maps link) and `weeklyHours`. The hours route for a provider requires `weeklyHours`, the times they see patients at that branch. Both are shown to patients and never open or close a queue. The value has seven days, Sunday first, with up to four slots each, in the branch time zone:

```json
{
  "weeklyHours": [
    [],
    [{ "open": "09:00", "close": "13:00" }],
    [],
    [],
    [],
    [],
    []
  ]
}
```

`null`, or a week without any slot, means the hours are not given. `GET /providers/:providerId` also returns `branchHours`, a list of `{ branchId, weeklyHours }` for the branches the caller can access.

Organizations, branches, services, providers and branch services accept `translations` with Marathi (`mr`) and Hindi (`hi`) values. English stays in the record's own fields, and a missing translation falls back to English. Blank values are dropped and `null` clears every translation. Other languages or fields return `400`.

| Record         | Translatable fields                               |
| -------------- | ------------------------------------------------- |
| Organization   | `name`                                            |
| Branch         | `name`, `addressLine1`, `addressLine2`, `city`    |
| Service        | `name`, `description`                             |
| Provider       | `displayName`, `qualifications`, `specialization` |
| Branch service | `feeNote`                                         |

```json
{
  "translations": { "mr": { "name": "दंत तपासणी" }, "hi": { "name": "दंत जांच" } }
}
```

## Files

Managers upload logos, doctor photos, website photos and registration certificates in three steps; see [File storage](file-storage.md).

| Request                            | Result                                                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `POST .../media/uploads`           | Body `{ kind, contentType, byteSize, fileName }`. Returns `{ assetId, uploadUrl, headers, expiresAt }`. |
| `POST .../media/:assetId/complete` | Checks the stored object. Returns `{ id, kind, fileName, url }`; `url` is `null` for certificates.      |
| `GET .../media/:assetId/download`  | Certificates only. Returns `{ url, expiresAt }`, valid for 5 minutes.                                   |

Providers accept `photoId` and return `photoUrl`. Branches accept `registrationCertificateId` and return `registrationCertificate` as `{ id, fileName }`. Both accept `null` to remove the file. An id that is not a finished upload of that kind in the organization returns `422`, as does completing an upload that is missing or differs from what was declared. Unconfigured or unreachable storage returns `503`.

## Clinic website

Owners and administrators edit the website as a draft. Visitors see the last published version, with the clinic's current doctors, fees, timings and contact details. [What visitors get](public-queue-api.md#clinic-website)

| Request under `/organizations/:organizationId/website` | Purpose                                                                                  |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `GET`                                                  | `{ website }`: the draft, address and published version. `null` before the first draft   |
| `POST`                                                 | Create the first draft. Body `{ design }`: `sunrise`, `pulse` or `arch`                  |
| `PUT /draft`                                           | Save the whole draft. Body `{ content, updatedAt }`, at most 500 KB                      |
| `GET /preview`                                         | The draft in the shape visitors get, or a new site when there is no draft                |
| `GET /checks`                                          | Things to look at before publishing, each with the page and section it is on             |
| `POST /publish`                                        | Body `{ updatedAt, confirmed?, approveLegal? }`. Adds a version and shows it to visitors |
| `POST /unpublish`                                      | Take the site offline. The draft and all versions stay                                   |
| `GET /versions`                                        | Published versions, latest first, with `page` and `limit`                                |
| `POST /versions/:id/restore`                           | Body `{ updatedAt }`. Copies the version into the draft; visitors see it once published  |
| `POST /domain/check`                                   | Test the clinic's own domain again. At most 10 a minute per clinic                       |

- `updatedAt` is the value from the website that was edited. When someone else saved in the meantime, the change is refused with `409`.
- The check looks for words that medical council advertising rules do not allow, missing registration numbers, missing translations and photos without a description. It never blocks publishing: with findings, `confirmed` must be `true`. It is a reminder, not legal advice.
- The first publish needs `approveLegal: true`, after someone at the clinic read the Terms and Privacy pages.
- Creating and publishing need the website in a plan that is not paused; otherwise the API returns `409`. Editing, previewing and taking offline keep working.
- Photos are uploaded as `SITE_PHOTO` [files](#files) first. A draft with a photo that is not a finished upload of the same clinic is refused with `422`. The `intro` and `text` sections also take a ready photo from our library, as `{ library: name }`.
- Creating, publishing, taking offline and address changes are audited. Publishing records the findings that were confirmed.

The operator reads the address and status with `GET /admin/organizations/:id/website` and changes the free address with `PUT /admin/organizations/:id/website/address` and `{ address }`. The old address stops working at once. A taken address returns `409` with a free one.

### Custom websites

A custom website has a design made for one clinic, in [its own folder of the web app](monorepo-structure.md#custom-websites). The clinic edits its text and photos in the same editor.

`PUT /admin/organizations/:id/website/custom-site` with `{ customSite }` connects one of the designs in `customSites` of `@qms/validation`, or goes back to the basic design with `null`.

- Visitors see a design from the next publish, so the clinic can look at it in the preview first. Disconnecting it applies at once.
- It also needs `CUSTOM` in the plan. With another size, visitors see the basic design at once, with the same pages, text and photos.
- A design belongs to one clinic. Connecting it to a second one returns `409`.
- Published versions remember their design. Restoring one brings back its text, not its design.
- Every change is audited.

A clinic with the website in its plan can ask for one:

| Request                                               | Purpose                                                                                   |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `GET /organizations/:organizationId/website/request`  | `{ request, demos }`: the clinic's open request or `null`, and the demo sites it can open |
| `POST /organizations/:organizationId/website/request` | Ask. Body `{ links, wishes, phone }`                                                      |
| `GET /admin/website-requests`                         | Open requests, oldest first, with `page` and `limit`                                      |
| `PATCH /admin/website-requests/:id`                   | Body `{ pricePaise?, note?, closed? }`. `closed: true` drops the request                  |

- `links` holds up to five websites the clinic likes and `wishes` up to 2,000 characters; one of the two is needed. The server never opens the links.
- A clinic has one open request at a time, and none while it has a custom design. Both return `409`, as does a plan that is paused or has no website.
- `state` is `ASKED`, then `MAKING` once a price is saved, then `READY` once the design is connected and the plan has `CUSTOM`. Publishing the new design closes the request.
- The clinic sees the agreed price, never the operator's `note`. The audit log leaves out the note, the wishes and the phone number.

### A clinic's own domain

Only the operator can connect a domain, so nobody can claim one that belongs to someone else. The clinic buys and renews it.

| Request under `/admin/organizations/:id/website` | Purpose                                                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `PUT /domain`                                    | Body `{ domain }`, such as `citycare.in`. Connects it and its `www` address to the web app |
| `POST /domain/check`                             | Test again whether the domain leads to us                                                  |
| `DELETE /domain`                                 | Disconnect it. The site stops there at once, and the free address works again              |

Each returns the website with its `domain`, which the clinic's own `GET` also has: `name`, `active`, `checkedAt` and the DNS `records` to add. A record has its `type`, `name`, `value`, whether it is `ok`, and `found`: where that name leads now when it is wrong.

- While `active` is `false`, the site still answers at the free address. Once a check finds the domain working, the free address leads to the domain. If a later check finds it broken, for example because it was not renewed or is in another Vercel project by now, the free address works again.
- The API checks every domain once an hour by itself. When no check has succeeded for a day, for example because the Vercel token expired, the free address stops leading to the domain, because a stranger may own it by then.
- A problem with only the `www` address does not hold the domain back.
- A `TXT` record is asked for only when another Vercel account used the domain before.
- A clinic has one domain: a second one returns `409` until the first is removed. So does a domain of another clinic, a domain in another Vercel project, and any request while `VERCEL_TOKEN` is not set. Our own domains return `400`, anything else that Vercel refuses `422` with its reason, and `503` means that Vercel did not answer.
- Connecting and removing are audited.

## Staff memberships

| Method  | Path under `/organizations/:organizationId` | Access         |
| ------- | ------------------------------------------- | -------------- |
| `GET`   | `/memberships`                              | Owner or admin |
| `POST`  | `/memberships`                              | Owner or admin |
| `PATCH` | `/memberships/:membershipId`                | Owner or admin |

Add someone with an existing active QMS account by sending their `email` and organization `role`. Duplicate memberships return `409`. The staff member signs in with their existing credentials. New accounts require a separate credential setup flow.

Send `role`, `status`, or both to update a membership. Only an owner can grant or manage owner and admin roles. Demoting or deactivating the last active owner returns `409`. Deactivating a membership blocks access to that organization immediately, including for signed-in staff.

The staff list supports `role` and `status` filters, `sortBy=name` or `sortBy=createdAt`, and the same paging and sort direction as the other lists.
