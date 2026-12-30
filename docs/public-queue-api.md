# Public queue API

Set `PUBLIC_TRACKING_KEYS` to a JSON object mapping a positive integer version to a randomly generated secret of at least 32 characters. Generate each secret separately from the staff JWT secret. New bookings use the highest configured version. Keep older versions configured for at least 48 hours after they stop issuing links so booking retries can reconstruct their original credentials.

An owner or admin can set `allowPublicBooking: true` in the existing queue create or update API. Open a queue session as staff before taking bookings. The listing includes only published, active offerings and reports `OPEN`, `PAUSED`, `FULL`, or `CLOSED`.

| Request                                            | Example                                                                                                                                                                                                      |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/v1/public/organizations/:slug/booking`   | The response contains `organization` branding and `offerings` with queue IDs, branch and service details, session IDs, availability, and provider choices.                                                   |
| `POST /api/v1/public/organizations/:slug/bookings` | Send `queueId`, `sessionId`, and `customerName` as JSON. Optional fields include `customerPhone`, `providerId`, and `entryChannel: "QR"`. Set `Idempotency-Key` to a fresh random UUIDv4 per booking intent. |
| `GET /api/v1/public/tracking`                      | Send `Authorization: Bearer <trackingCredential>`. The snapshot includes `displayLabel`, token and session statuses, check-in state, revision, and an ahead count when available.                            |
| `POST /api/v1/public/tracking/cancel`              | Use the same bearer credential to cancel a waiting token and receive the updated snapshot.                                                                                                                   |

A successful booking returns `displayLabel`, `trackingCredential`, and `trackingExpiresAt`. Keep the credential private and send it in the authorization header for tracking calls. A retry with the same normalized inputs and idempotency key returns the same credential until expiration, including after the session closes. Booking tokens begin unchecked and follow the session's check-in policy. Staff can operate them through the existing queue API.

The listing's `whatsapp` is the name WhatsApp messages come from, or `null` when the clinic does not offer them. When it is set, a booking may send `whatsapp: true` if the patient ticked the consent box, and it then needs a mobile number: ten digits for India, or `+` and the country code. The confirmation's `whatsapp` says whether messages are on for this token. It is `false` when the clinic stopped offering them in the meantime; the token is given anyway. `WHATSAPP_MODE=test` on the API records the messages without sending them.

An invalid link or missing listing returns `404`, an expired link returns `410`, and conflicting inputs or queue state return `409`. When availability changes, reload the offering and confirm the new session before generating a new booking key. A rate-limited request returns `429`; wait briefly and reuse the original key when retrying a booking.

## Reception display

An owner or admin can read display link status, issue a link, or revoke it using `GET`, `POST`, and `DELETE` on `/api/v1/organizations/:organizationId/queues/:queueId/display`. Each queue has one active link. `POST` replaces it and returns the new credential once. QMS stores only its hash.

The browser opens `/display#key=<credential>` and sends the credential as a bearer header to `GET /api/v1/public/display`. The response includes queue and branch labels, session status, active token labels, and up to five eligible waiting token labels. The previous credential returns `404` after a replacement or revocation.

## Rate card

`GET /api/v1/public/organizations/:slug/rate-card?branch=<branchSlug>` needs no sign-in and shares the booking listing's rate limit. Without `branch`, it uses the first active branch by name.

The response holds the organization's branding, the branch address and registration (number, issuing authority and `registrationValidUntil` as `YYYY-MM-DD`), its `mapsUrl` and `weeklyHours`, the other active `branches`, the doctors working there with their credentials, `weeklyHours` at that branch and `photoUrl`, and the active `services` with `feePaise`, `feeNote` and `providerFees`. A `feePaise` of `0` means free and `null` means the fee is not published. `providerFees` lists only doctors whose fee differs from the branch fee. Each record carries its Marathi and Hindi `translations`; show the English field when a translation is missing. `mapsUrl` and `weeklyHours` are `null` when the clinic has not given them, and `photoUrl` is `null` unless the clinic shows doctor photos on public pages. The certificate file is never included. `bookingAvailable` is `false` when no branch has a queue to join online, including when the organization's plan is paused or has no Tokens. The rate card itself stays online.

An unknown or inactive organization or branch returns `404`. The page at `/c/<slug>/rates` reads this endpoint and accepts `?branch=` and `?lang=mr` or `?lang=hi`, so a printed QR code can open a language directly.

## Clinic website

`GET /api/v1/public/sites/:host` takes the host a visitor opened, such as `city-care.example.in` or the clinic's own `citycare.in`, and needs no sign-in. Our web server makes this request for every visitor, so requests are counted per host instead of per IP address. Above 600 a minute, the site is not refused, because that would let one person take a clinic's site down. It is served from a copy that is at most five seconds old.

| Response | When                                                                                              | Contents                                                                           |
| -------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `LIVE`   | The clinic has the Website feature and a published version, and is paid up or in the grace period | Everything below                                                                   |
| `PAUSED` | The plan is paused                                                                                | `organization` and `branches` only, so patients can still call and find the clinic |
| `MOVED`  | The free address once the clinic's own domain works, and always the `www` address of that domain  | `domain`. The web app sends visitors to the same page there with a `308`           |
| `404`    | Unknown host, nothing published, no Website feature, or an inactive organization                  | "This website is not available"                                                    |

A live response holds the `tier` (`HOME` or `FULL`), the name of the `customSite` design (`null` for a basic one), the published `content`, the addresses of its `photos` by id, and the clinic's current `doctors`, `services` and `bookingAvailable`. Fees, hours and doctors are read on every request, so a change shows without publishing again. A photo in `content` has the `id` of an upload, or the name of a `library` photo that is part of our web app. Hidden pages and sections are left out, and `HOME` contains only the home page, Terms and Privacy. A doctor's `slug` is the address of their page; when two doctors share a name, the newer one ends in `-2`. The response never contains draft text, staff names or email addresses, private files, or anything about payment.
