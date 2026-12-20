# Branding settings and real analytics

## Why

The Branding tab and the Analytics screen still showed sample data. Owners
could not tell what their business actually looked like to customers or how
their queues performed.

## Branding

- The Branding tab edits the organization's `logoUrl` and `brandColor`
  (already stored) with a colour picker, a hex box, a button preview and a logo
  thumbnail that warns when the image fails to load. Saving reloads the
  booking page preview.
- The General form no longer shows these two fields; platform admins still see
  them on the organization record. Saving General leaves branding unchanged.
- TV screens use the logo and colour in their header.
- A business with no bookable queue now gets its branded booking page with
  "Online booking is unavailable" instead of a plain 404 page.
- Not done: logo upload. There is no file storage yet, so the logo is a link.

## Analytics

- `GET /organizations/:id/analytics?days=1|7|14|30|90&branchId&serviceId&providerId`,
  owners and admins only (`queues:configure`). A limited admin only counts
  their own branches; another branch reads as no data.
- Computed live from tokens with two grouped SQL queries; one covers this
  period and the previous one for comparisons. Days are session service dates,
  so they are already local calendar days.
- Wait is check-in (or booking when there is no check-in) to call. Service is
  start to completion, for completed tokens only.
- The screen shows KPIs with comparisons, daily volume, online vs walk-in,
  busiest hours, share by service and a provider table. Export downloads a CSV
  of the daily rows, built in the browser.

## Approaches considered

- Live SQL aggregates (chosen): no new tables, always current.
- Nightly rollup table: faster at scale but stale and more code. Add it if the
  live queries become slow.
- Fetch raw tokens and add up in the browser: simplest, but too heavy for
  90 days across branches.
