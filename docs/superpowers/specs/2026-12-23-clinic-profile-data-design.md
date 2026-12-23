# Healthcare Phase 1: clinic profile data

**Created**: 2026-12-23
**Status**: draft
**Author**: team
**Epic**: Healthcare pivot ([product-vision.md](../../product-vision.md), Phase 1)

## Problem

Clinics cannot record the facts patients and regulators ask for: what each
service costs, who the doctors are and how they are qualified and registered,
and the establishment's own registration. The Maharashtra Clinical
Establishments Bill, 2026 (Clause 11, not yet notified) expects rates in
Marathi, Hindi and English and those doctor and registration details to be on
display. Today QMS only knows a service name, a provider name with a
free-text specialization, and a logo URL.

## Goal

An owner can enter fees, doctor credentials, branch registration and Marathi
and Hindi names in the dashboard, upload a logo, doctor photos and the
registration certificate, and share one public, printable rate card per branch
in all three languages. Phase 2 websites and the Phase 4 disclosure pack read
the same data without copying it.

Success: both demo clinics show a complete rate card in English, Marathi and
Hindi, and a pilot clinic can fill in its real data in under 30 minutes.

## User stories

- As a clinic owner, I set the consultation fee for each service at each
  branch, and a different fee for a senior doctor, so the rate card matches
  what reception charges.
- As a clinic owner, I record each doctor's qualifications, council and
  registration number and upload their photo, so patients see who treats them.
- As a clinic owner, I record the branch registration number, authority and
  validity date and upload the certificate, so it is on file when inspected.
- As a clinic owner, I enter Marathi and Hindi names for services and doctors,
  so the rate card reads correctly in each language.
- As a patient, I open the clinic's rate card from the booking page or a QR
  poster, switch to Marathi, and see doctors and fees before I book.

## Requirements

### Must have

1. **Fees.** Fee per service per branch (`BranchService.feePaise`), with an
   optional per-doctor override (`ProviderAssignment.feePaise`). Integer
   paise, `0` means free, `null` means not published. Changes are audited
   with old and new values.
2. **Doctor credentials** on `ServiceProvider`: qualifications, registration
   council, registration number and photo. All optional, because technicians
   and receptionists can be providers.
3. **Branch registration** on `Branch`: registration number, issuing
   authority, valid-until date and certificate file.
4. **Translations.** English stays in the existing columns. Marathi (`mr`)
   and Hindi (`hi`) live in a `translations` JSONB column on Organization,
   Branch, Service, ServiceProvider and BranchService, limited to the fields
   listed under Data model. Missing translations fall back to English.
5. **File storage.** S3-compatible storage through `@aws-sdk/client-s3`:
   Cloudflare R2 in production, MinIO in Docker Compose and CI. Public bucket
   for logos and photos, private bucket for certificates. Direct browser
   upload with a presigned PUT, then a server-side completion check.
6. **Logo upload** replaces typing a logo URL in the Branding tab. The
   completed upload writes its public URL to `Organization.logoUrl`, so
   existing readers keep working.
7. **Public rate card** at `/c/[slug]/rates` with a branch picker, an
   English/मराठी/हिंदी switcher, doctors with credentials, services with fees
   and per-doctor fees, branch registration (number, authority, validity; never
   the certificate) and a print stylesheet. The booking page links to it.
8. **Demo seed** fills fees, credentials, registration and translations for
   both clinics. Registration numbers are clearly fictional (`MMC-DEMO-0001`).

### Nice to have

- Fee note per branch service ("per session", "starting from"), translated.
- Completeness hint in the dashboard: services without fees, missing
  translations, doctors without registration numbers.
- Expiry warning in the dashboard when registration validity is past or
  within 30 days. Phase 4 adds the reminders.
- Daily job that deletes upload records left pending for over 24 hours, along
  with their objects.

### Out of scope

- Machine translation. Owners type Marathi and Hindi themselves.
- Image resizing, cropping or thumbnails. Uploads are stored as sent.
- Tax (GST) handling, price ranges, packages and discounts.
- The disclosure checklist, locked disclosure block, expiry reminders and
  change history screen (Phase 4).
- Clinic websites, themes and sections (Phase 2).
- Translating the dashboard itself. Only clinic data is translated.
- Video, SVG or arbitrary file types.

## Data model

One migration. Conventions follow this repo, not the generic rules: Prisma
relations with foreign keys, UUID ids from `gen_random_uuid()`, `status`
(`RecordStatus`) instead of `deleted_at`, `timestamptz(3)`.

```sql
CREATE TYPE "media_kind" AS ENUM ('LOGO', 'PROVIDER_PHOTO', 'REGISTRATION_CERTIFICATE');
CREATE TYPE "media_status" AS ENUM ('PENDING', 'READY');

CREATE TABLE "media_assets" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL REFERENCES "organizations"("id") ON DELETE RESTRICT,
  "kind" "media_kind" NOT NULL,
  "status" "media_status" NOT NULL DEFAULT 'PENDING',
  "storage_key" TEXT NOT NULL UNIQUE,          -- org/<orgId>/<kind>/<uuid>.<ext>
  "content_type" TEXT NOT NULL,
  "byte_size" INTEGER NOT NULL CHECK ("byte_size" > 0),
  "file_name" TEXT NOT NULL,
  "uploaded_by_user_id" UUID REFERENCES "users"("id") ON DELETE RESTRICT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  "completed_at" TIMESTAMPTZ(3)
);
CREATE INDEX ON "media_assets" ("organization_id", "kind");
CREATE INDEX ON "media_assets" ("status", "created_at") WHERE "status" = 'PENDING';

ALTER TABLE "organizations"     ADD COLUMN "translations" JSONB;
ALTER TABLE "branches"          ADD COLUMN "registration_number" TEXT,
                                ADD COLUMN "registration_authority" TEXT,
                                ADD COLUMN "registration_valid_until" DATE,
                                ADD COLUMN "registration_certificate_id" UUID REFERENCES "media_assets"("id"),
                                ADD COLUMN "translations" JSONB;
ALTER TABLE "services"          ADD COLUMN "translations" JSONB;
ALTER TABLE "service_providers" ADD COLUMN "qualifications" TEXT,
                                ADD COLUMN "registration_council" TEXT,
                                ADD COLUMN "registration_number" TEXT,
                                ADD COLUMN "photo_id" UUID REFERENCES "media_assets"("id"),
                                ADD COLUMN "translations" JSONB;
ALTER TABLE "branch_services"   ADD COLUMN "fee_paise" INTEGER CHECK ("fee_paise" BETWEEN 0 AND 100000000),
                                ADD COLUMN "fee_note" TEXT,
                                ADD COLUMN "translations" JSONB;
ALTER TABLE "provider_assignments" ADD COLUMN "fee_paise" INTEGER CHECK ("fee_paise" BETWEEN 0 AND 100000000);
```

All new columns are nullable, so existing rows stay valid with no backfill.
Media rows are not soft deleted: attached assets stay for history, and only
never-attached `PENDING` rows are removed by the cleanup job.

Translatable fields per table (anything else in `translations` is rejected):

| Table             | Fields                                            |
| ----------------- | ------------------------------------------------- |
| organizations     | `name`                                            |
| branches          | `name`, `addressLine1`, `addressLine2`, `city`    |
| services          | `name`, `description`                             |
| service_providers | `displayName`, `qualifications`, `specialization` |
| branch_services   | `feeNote`                                         |

Shape: `{ "mr": { "name": "दंत तपासणी" }, "hi": { "name": "दंत जांच" } }`. One
shared Zod schema in `packages/validation` builds per-table variants, so the
API and the web forms reject the same input.

Effective fee for a doctor = `ProviderAssignment.feePaise ?? BranchService.feePaise`.

## API changes

Same REST style, guards and `organization:manage` permission as the existing
management API ([management-api.md](../../management-api.md)). JSON is
camelCase.

| Request                                                          | Change                                                                                                                                       |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `PATCH /organizations/:organizationId`                           | Accepts `translations`.                                                                                                                      |
| `PATCH .../branches/:branchId`                                   | Accepts `registrationNumber`, `registrationAuthority`, `registrationValidUntil` (`YYYY-MM-DD`), `registrationCertificateId`, `translations`. |
| `PATCH .../services/:serviceId`                                  | Accepts `translations`.                                                                                                                      |
| `PATCH .../providers/:providerId`                                | Accepts `qualifications`, `registrationCouncil`, `registrationNumber`, `photoId`, `translations`.                                            |
| `PUT .../branches/:branchId/services/:serviceId`                 | Body grows from `{ status }` to `{ status, feePaise?, feeNote?, translations? }`. Omitted fields stay unchanged; `null` clears them.         |
| `PUT .../providers/:providerId/assignments/:branchId/:serviceId` | Accepts `feePaise` (override, `null` clears).                                                                                                |
| `POST .../media/uploads`                                         | New. Body `{ kind, contentType, byteSize, fileName }`. Returns `{ assetId, uploadUrl, headers, expiresAt }`.                                 |
| `POST .../media/:assetId/complete`                               | New. Checks the object with `HeadObject` (exists, size and type match). Returns `{ id, kind, url }`; `url` is `null` for private kinds.      |
| `GET .../media/:assetId/download`                                | New. Private kinds only. Returns a presigned GET `{ url, expiresAt }` valid for 5 minutes.                                                   |
| `GET /public/organizations/:slug/rate-card?branch=<branchSlug>`  | New, unauthenticated, rate limited like the booking listing.                                                                                 |

Upload limits: `LOGO` and `PROVIDER_PHOTO` accept `image/jpeg`, `image/png`
and `image/webp` up to 5 MB. `REGISTRATION_CERTIFICATE` also accepts
`application/pdf`, up to 10 MB. The presigned PUT signs `Content-Type` and
`Content-Length`, so the browser must send exactly what it declared. R2 has
no presigned POST policy, so the completion check is the real size guard: an
object that does not match is deleted and the call returns `422`.

Setting `photoId`, `registrationCertificateId` or a logo requires a `READY`
asset of the matching kind in the same organization; otherwise `422`.

Rate card response (trimmed):

```json
{
  "organization": {
    "name": "City Care Clinic",
    "logoUrl": "https://media.example/org/…/logo.webp",
    "brandColor": "#0F766E",
    "translations": { "mr": { "name": "सिटी केअर क्लिनिक" } }
  },
  "branch": {
    "slug": "main-branch",
    "name": "Main Branch",
    "addressLine1": "…",
    "city": "Sample City",
    "establishmentType": "CLINIC",
    "registration": {
      "number": "MMC-DEMO-0001",
      "authority": "Demo Municipal Corporation",
      "validUntil": "2028-03-31"
    },
    "translations": { "mr": { "name": "मुख्य शाखा" } }
  },
  "branches": [{ "slug": "main-branch", "name": "Main Branch" }],
  "providers": [
    {
      "id": "…",
      "displayName": "Mira Shah",
      "qualifications": "MBBS, MD (Medicine)",
      "registrationCouncil": "Maharashtra Medical Council",
      "registrationNumber": "MMC-DEMO-1001",
      "photoUrl": null,
      "translations": { "mr": { "displayName": "मीरा शहा" } }
    }
  ],
  "services": [
    {
      "id": "…",
      "name": "General Consultation",
      "feePaise": 50000,
      "feeNote": null,
      "providerFees": [{ "providerId": "…", "feePaise": 80000 }],
      "translations": {
        "mr": { "name": "सामान्य सल्ला" },
        "hi": { "name": "सामान्य परामर्श" }
      }
    }
  ],
  "updatedAt": "2026-12-23T09:30:00.000Z"
}
```

Only `ACTIVE` organization, branch, branch services, services, providers and
assignments appear. Services with `feePaise: null` are listed with the fee
shown as "Ask at reception". `providerFees` lists only overrides that differ
from the branch fee. Unknown slug, suspended organization or unknown branch
returns `404`. Without `branch`, the first active branch by name is used.

## Configuration

New environment variables, documented in `.env.example` and
`docs/local-development.md`:

```
STORAGE_ENDPOINT=http://127.0.0.1:9000        # R2: https://<account>.r2.cloudflarestorage.com
STORAGE_REGION=auto
STORAGE_ACCESS_KEY_ID=
STORAGE_SECRET_ACCESS_KEY=
STORAGE_PUBLIC_BUCKET=qms-public
STORAGE_PRIVATE_BUCKET=qms-private
STORAGE_PUBLIC_BASE_URL=http://127.0.0.1:9000/qms-public   # R2: custom domain on the public bucket
```

Docker Compose gains a `minio` service (bound to 127.0.0.1) and a one-shot
`minio-setup` that creates both buckets, makes `qms-public` anonymously
readable and sets CORS for the web origin. The API fails at startup when the
storage variables are missing, the same way it treats other required
configuration.

## Frontend changes

| File                                                                | Change                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/types/index.d.ts`                                         | `Translations<F>`, `MediaAsset`, new fields on `Organization`, `Branch`, `Service`, `ServiceProvider`, `BranchService`, `ProviderAssignment`, and `RateCard`.                                                                                                                             |
| `features/management/fields.ts`                                     | Branch: registration number, authority, valid-until date (`<input type="date">`). Provider: qualifications, council, registration number. Payload builders send `null` for cleared fields.                                                                                                |
| New `features/management/translation-fields.tsx`                    | English / मराठी / हिंदी tabs inside the branch, service, provider and General forms, showing only that table's translatable fields. Empty means "use English". Inputs set `lang="mr"` or `lang="hi"`.                                                                                      |
| New `features/management/media-upload.tsx`                          | File input with an accept list and size check, then upload request, PUT, complete. Shows a preview for images, a file name and "View" link for certificates, progress, and errors from the API. Used for logo (Branding tab), doctor photo (provider form) and certificate (branch form). |
| `features/management/assignments.tsx`                               | Branch services screen: fee column in rupees (`₹` prefix, numeric input with 2 decimals, converted to paise), and fee note. Provider assignments screen: optional "Doctor fee" column whose placeholder shows the branch fee. Saves through the existing PUT per row.                     |
| `features/management/settings-tabs.tsx`                             | Branding tab swaps the logo URL text box for the upload control.                                                                                                                                                                                                                          |
| New `app/c/[slug]/rates/page.tsx` + `features/public/rate-card.tsx` | Server-rendered rate card. `?branch=` and `?lang=en                                                                                                                                                                                                                                       | mr  | hi`in the URL so a printed QR can open Marathi directly. Fees formatted with`Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })`. Print CSS hides the switcher and navigation. Noto Sans Devanagari via `next/font`for`mr`and`hi`. |
| `features/public/customer-booking.tsx`                              | "Fees and doctors" link to the rate card.                                                                                                                                                                                                                                                 |

Behaviour: fee input rejects negatives, more than two decimals and values over
₹10,00,000, with the message from the API. Saving a form syncs it with the
response. An upload that fails leaves the previous file in place.

## Edge cases

1. **Fee 0 vs null.** `0` shows "Free"; `null` shows "Ask at reception". An
   override equal to the branch fee is stored but not listed in
   `providerFees`.
2. **Doctor at two branches with different fees.** Overrides are per
   assignment, so each branch's rate card shows its own fee.
3. **Inactive doctor or service.** Hidden from the rate card; their fee data
   is kept and reappears when reactivated.
4. **Partial translations.** A Marathi rate card shows English for any field
   without a Marathi value; it never shows an empty label.
5. **Translation keys outside the allowed list or longer than the English
   column limit.** `400` with the field path.
6. **Upload lies about size or type.** The completion check deletes the
   object and returns `422`; the asset stays `PENDING` and cannot be attached.
7. **Asset from another organization or wrong kind** sent as `photoId`:
   `422`. Storage keys include the organization id, and lookups always filter
   by it.
8. **Completing twice.** Idempotent: a `READY` asset returns the same result.
9. **Replacing a photo or logo.** The old asset is not deleted in Phase 1, so
   a failed save never leaves a broken image. Cleanup comes with the pending
   asset job.
10. **Certificate link shared.** Download URLs expire in 5 minutes and need
    `organization:manage` to request.
11. **Registration expired.** Shown as entered on the rate card with its
    date; the dashboard warning is a nice-to-have.
12. **Organization with several branches.** The rate card shows a branch
    picker; a branch with no published services shows an empty state.
13. **Storage down.** Upload request or completion returns `503`; every
    other screen keeps working because nothing else reads storage.

## Testing criteria

- **Unit (node test runner):** translation schema per table (allowed keys,
  fallback, limits); effective fee resolution; rupee-to-paise conversion
  (`499.99` to `49999`, rejects `1.001`); upload limit checks per kind.
- **Integration (`pnpm db:test`, against MinIO in CI):**
  - PATCH and PUT accept, update and clear every new field; invalid values
    return `400`; fee changes write audit logs with old and new values.
  - Upload, PUT to the presigned URL, then complete gives `READY` with a
    public URL; a mismatched size returns `422` and removes the object.
  - Another organization's asset id is rejected; a staff member without
    `organization:manage` gets `403`.
  - Private download URL works and expires; public kinds return `400` there.
  - Rate card: only active records, override listing rules, `404` for unknown
    or suspended organizations, no certificate data in the response.
- **E2E (Playwright):** owner sets a branch fee and a doctor override, enters
  a Marathi service name, uploads a doctor photo, then the rate card in
  Marathi shows the Marathi name, both fees and the photo. The existing eight
  tests keep passing.
- **Seed:** running it twice stays idempotent and fills every new field for
  both demo clinics.

## Dependencies

- `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` in `apps/api`.
- MinIO in Docker Compose and in CI. GitHub service containers cannot pass
  MinIO's `server /data` command, so CI starts it with a `docker run` step.
- A Cloudflare R2 account with two buckets, an API token and a custom domain
  for the public bucket before the first production deploy.
- Noto Sans Devanagari through `next/font/google`.
- Phase 0 (establishment type), already merged.

## Delivery

Three pull requests into `staging`, in order:

1. Profile data: migration, fees, credentials, registration, translations,
   dashboard forms, seed.
2. File storage: MinIO and R2 setup, media API, upload control, logo, photo
   and certificate.
3. Public rate card and booking page link.

## Approaches considered

- **Translations as JSONB per row (chosen):** one column per table, read
  with the row, no joins. A separate `translations(entity, id, locale,
field, value)` table scales to many languages but needs joins everywhere for
  three fixed languages.
- **Fee on the branch service with a doctor override (chosen)** over a fee
  per branch only (cannot express senior-doctor fees) or per doctor only
  (services without a doctor would have no price).
- **Presigned direct upload (chosen)** over streaming files through the API,
  which would put file bytes on the API servers and their timeouts.
