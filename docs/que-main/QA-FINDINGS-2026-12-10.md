# QMS QA Findings

- **First pass:** 2026-12-10
- **Retest:** 2026-12-11, on branch `fix/qa-findings-2026-12` (commits `5f9cb57`, `ddec8bb`, `0b87221`, `4773f20`)

Scope: platform admin, clinic owner, receptionist, invited staff, the customer booking and tracking pages, and the display screens. Testing used Playwright on web :3001 and scripted API calls on :4000/api/v1.

Severity: **H** = high, **M** = medium, **L** = low/UX.

How to read this document:

- **Open issues** lists everything that still needs work.
- **Verified working** lists features that were retested and pass. They don't need retesting unless their code changes.
- **Original findings** gives the outcome for each first-pass finding.

---

## Open issues

### Needs a decision or setup

**H2. No bot protection on public booking (partly fixed).**
- Fixed:
  - Limits are 5 bookings per 10 min per device per business, and 3 per hour per phone number per business.
  - A phone number can hold only one active token per session.
  - Unstaffed queues can't be booked.
- Still open: there's no captcha or phone OTP, and the phone number is optional. A bot that leaves out the phone and rotates IP addresses can still fill a queue that has a cap.
- Decision needed: a captcha provider (Turnstile or hCaptcha), or phone OTP, which also gives verified numbers for WhatsApp.

**Forgot-password email isn't configured.**
The reset flow works, but the email only goes out once `RESEND_API_KEY`, `STAFF_INVITE_FROM_EMAIL` and `APP_WEB_URL` are set. Until then a warning is logged (never the link) and nobody receives a reset email.

### Product gaps found in the retest

**R1 (M). Closing a day means resolving every leftover token one at a time.**
Demo Clinic's session from the 10th has 20 unresolved tokens, and the session can't be closed until each one is resolved separately. Reception needs an "End day" action that marks every remaining token as no-show or cancelled.

**R2 (M). Sessions never open or close on a schedule.**
There are no opening hours per queue and no automatic close at the end of the day.
- Retest fix: online booking now refuses an earlier day's session, and staff see a warning on the live queue.
- Still open: someone must close and open a session every day.

**R3 (M). Branding colour and WhatsApp notification settings are still mock-ups.**
The Settings tabs "Branding" (primary colour) and "Notifications" say "Not saved yet" and have no "Preview" label. The logo URL on the General tab does save.

**R4 (L). The booking page header shows "QMS" instead of the business.**
The tracking page now shows the business name. The booking page (`/c/<slug>`) still shows the QMS brand.

**R5 (L). Onboarding finds an owner-email conflict only at the final step.**
The error message is clear, but it appears after all five steps. Checking the email at step 2 would save a round trip.

**R6 (L). The session list doesn't name the device.**
Entries say "This browser" or "Other browser" with sign-in times. Showing the browser and OS needs a user-agent column, which means a schema change.

**R7 (L). The default language is saved but nothing uses it.**
The interface is English only. The onboarding copy now says so. See the roadmap for Hindi and Marathi.

**R8 (L). Booking a suspended business shows a generic "Public booking is unavailable".**
Tracking links now show "temporarily unavailable". The booking page doesn't distinguish a suspended business from one that doesn't exist.

### Carried over from the first pass

**M8 (partial). Preview screens use example data.**
- Affected screens: My workspace (fake doctor), Analytics, Notifications, Platform users / Usage / Audit / Health / Settings.
- They're now clearly labelled "Preview · example data", with a notice saying nothing is saved and export disabled. The made-up claims are gone.
- They're still in the nav. For a client demo, hide them or build them; see the roadmap.

**L1. Soft 404s return HTTP 200.**
This comes from streaming under the root `loading.tsx`. The page copy and link are fixed.

**L9. Unverified: first loads of sessions and bookings felt slow.**
The 5–7 s first loads were in dev mode. Measure on a production build before the demo.

---

## Verified working (no retest needed unless the code changes)

### Platform admin

- All 7 admin sections render: Users, Categories, Usage, Notifications, Audit, Health, Settings. (H1)
- Dashboard and organization detail show real data only. The audit notice now reads "Changes you make here are recorded in the audit log", which is accurate.
- The organization list search ignores case and is kept in the URL across reloads. (L2)
- Deactivating and reactivating an organization:
  - Tenant APIs return 403.
  - Staff see "<Org> is suspended".
  - Customer tracking says the business is temporarily unavailable.
  - Online booking is off.
  - Reactivating restores everything. (M12)

### Onboarding

- "Create new account" with an existing email is refused with a clear message pointing to "Use existing user". (M1)
- "Use existing user" with an unknown email is refused.
- A duplicate slug gets a message that names the slug. (M3)
- The organization phone is validated. Formatted numbers like "+91 98765-43210" are stored as `+919876543210`, and "abc" is rejected. (M2, L3)
- A locale such as `xx-YY` is rejected. (M11)
- Step 4 labels and language are saved with the organization. (M4)
- From the review page, "Edit" keeps later steps unlocked and shows "Save and review". Errors clear when moving between steps, and the review shows phone and language. (M5)

### Accounts and security

- **Password policy:** these are rejected on change, staff setup, owner setup and reset:
  - shorter than 8 characters;
  - common passwords;
  - fewer than 4 distinct characters (`aaaaaaaa1` was accepted before the retest fix);
  - passwords containing the email name.

  `Abcd@1234` and `Lantern-Orbit-42` are accepted. (H5)
- **Change password:**
  - A wrong current password is refused.
  - On success, other sessions are signed out and the current one stays.
  - The old password stops working and the new one works. (H4)
- **Sessions:**
  - The list marks the current session.
  - "Sign out others" works.
  - An unknown session id returns 404.
- **Password and sessions** is in the account menu for every role. The platform admin gets a new `/admin/account` page. Before the retest fix, receptionists and admins had no way to reach it.
- **Forgot password:**
  - The reply is identical and immediate for known and unknown emails, so it can't be used to discover accounts.
  - A bogus reset code is rejected.
- **Rate limits:**
  - Sign-in: "Too many sign-in attempts. Try again in 15 minutes."
  - Change password: 5 attempts per 15 min.
  - Booking has its own message. (M9)
- The login page sends signed-in users to their workspace.
- **Staff invites:**
  - Invite links survive a reload. (L12)
  - Weak passwords are refused at setup.
  - Codes are single-use.
  - The new receptionist can sign in.

### Tenant management

- All 13 owner pages render with no errors, broken text or stuck loading states.
- Tab titles follow the business's own terms, for example "Doctors · QMS", "Consultations · QMS" and "Doctor assignments · QMS". (L5)
- **Add branch:**
  - The slug fills in from the name.
  - Timezone is a dropdown with common zones first.
  - Editing a branch keeps `Asia/Kolkata`. That was broken in the first fix and is fixed in the retest. (L6)
- The Assign doctor dialog has Cancel, and its lookups show skeletons instead of "—". (L7, L8)
- The live-queue doctor filter lists only eligible doctors. (L10)
- The QR tab text renders correctly: "Demo Clinic · General Consultation". (M10)
- Session dates read "Thu, 10 Dec" instead of "2026-12-10". Expiry and session dates use month names. (L13)
- **Receptionist view:**
  - The nav shows Overview, Live Queue and Tokens only.
  - Staff management says it's restricted.
  - Settings is read-only. (L11)

### Queue and booking

- An unstaffed queue is listed as "No one available" and online booking is refused. Staff can still add walk-ins. (H3)
- Online booking accepts formatted phone numbers.
- A second active booking for the same phone is refused with a generic message that doesn't reveal the other token.
- The booking confirmation survives a reload ("You already booked a token on this page · Track my token"). (M6)
- **Tracking:**
  - Shows the business name.
  - Shows how many checked-in people are ahead before check-in.
  - Shows an estimated wait: people ahead × service duration ÷ eligible doctors, for example "About 40 min wait if you check in now". (M7)
- The cancel dialog reads "Keep my token" / "Cancel token", and the cancelled status shows on tracking. (L4)
- An earlier day's session shows as Closed online and bookings are refused ("Today's session hasn't opened yet"). The live queue warns staff to close it and open today's.

### Still passing from the first pass (spot-checked)

- Cross-tenant access returns 403 and foreign IDs return 404.
- Role gates and last-owner protection work.
- Token idempotency, stale revisions and invalid transitions return 409.
- The capacity cap, pause and XSS escaping work. The test token `<img src=x onerror=alert(1)>` renders as text.
- Display link replace and revoke work.

### Automated checks on the branch

- `pnpm lint`, `typecheck`, `test` and `build` pass.
- `pnpm db:test` passes (database 1/1, API integration 9/9) against a local `qms_test` database.
- `pnpm format:check` passes once Windows line endings are ignored. The failures are files checked out with CRLF.
- The Playwright e2e suite (`pnpm test:e2e`) was not run.

---

## Original findings: outcome

| ID | Finding | Status |
|---|---|---|
| H1 | Admin sections 404 | Fixed, verified |
| H2 | Booking spam | Partial: limits added; captcha/OTP open |
| H3 | Booking with no providers | Fixed, verified |
| H4 | No password lifecycle | Fixed, verified (reset email needs Resend) |
| H5 | Weak password policy | Fixed, verified (rule tightened in retest) |
| M1 | Onboarding takes over accounts | Fixed, verified |
| M2 | Org phone not validated | Fixed, verified |
| M3 | Vague conflict error | Fixed, verified |
| M4 | Step 4 discarded | Fixed, verified |
| M5 | Review flow friction | Fixed, verified |
| M6 | Confirmation lost on reload | Fixed, verified |
| M7 | No position, ETA or branding on tracking | Fixed, verified (ETA added in retest) |
| M8 | Mock screens look real | Partial: labelled; still in nav (see R3) |
| M9 | Generic rate-limit message | Fixed, verified |
| M10 | Broken text encoding | Fixed, verified |
| M11 | Nonsense locale accepted | Fixed, verified |
| M12 | Suspension unexplained | Fixed, verified (customer message fixed in retest) |
| L1 | Soft 404 | Copy fixed; HTTP status open |
| L2 | No org search | Fixed, verified |
| L3 | Formatted phones rejected | Fixed, verified |
| L4 | Ambiguous cancel buttons | Fixed, verified |
| L5 | Terminology inconsistent | Fixed, verified (tab titles fixed in retest) |
| L6 | Branch dialog lags | Fixed, verified (timezone regression fixed in retest) |
| L7 | No Cancel in assign dialog | Fixed, verified |
| L8 | "—" while loading | Fixed, verified |
| L9 | Slow first loads | Unverified (measure on a production build) |
| L10 | Ineligible doctors in filter | Fixed, verified |
| L11 | Receptionist sees Display Screens | Fixed, verified |
| L12 | Setup links lost on reload | Fixed, verified |
| L13 | Ambiguous dates | Fixed, verified |
| L14 | CORS missing :3001 | Environment; documented in `.env.example` |

Bugs found and fixed during the retest:

- `aaaaaaaa1` passed the password policy.
- The suspended-business message was hidden behind "Service Unavailable".
- Tab titles were overwritten after hydration.
- `Asia/Calcutta` vs `Asia/Kolkata` blanked branch timezones on edit.
- There was no way to reach change-password from the menu.
- The "every view is audited" claim was false.
- Yesterday's session kept taking online bookings.
- Two security findings: reset-request timing revealed which accounts exist, and the conflict message revealed another customer's token label.

---

## Test data left on the server

- **Orgs:**
  - QA Salon & Spa (`qa-salon`): its owner is reception@clinic.com, from the original M1 bug.
  - QA Garage: owner `qa.garage.owner@example.test` / `Garage@12345`.
  - RT Salon 825f3d (`rt-salon-825f3d`): owner `rt-owner-825f3d@example.test`, setup not completed.
- **Demo Clinic:**
  - Kolhapur Branch and the Kolhapur OPD queue.
  - Service and queue "RT Unstaffed XXXX", with an open session and one walk-in.
  - The 10 Dec session is still open with about 20 test tokens, including GC3-007 (the XSS test) and GC3-025 "Retest Customer", which is waiting.
- **Staff:**
  - `qa.admin@example.test`: the password is now **`Lantern-Orbit-42`**.
  - New receptionist `rt-inv-825f3d@example.test` / `Harbor-Maple-77`.
  - Pending invite `rec2@example.test`.
- Demo Clinic was deactivated and reactivated twice.
- The local `qms_test` database was created and migrated for `pnpm db:test`.
- The API runs from `apps/api/dist/main.js` with `CORS_ORIGINS` including :3001. The web dev server runs on :3001.
