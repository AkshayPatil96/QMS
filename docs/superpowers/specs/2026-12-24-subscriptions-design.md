# Healthcare Phase 2: subscriptions

**Created**: 2026-12-24
**Status**: draft
**Author**: team
**Epic**: Healthcare pivot ([product-vision.md](../../product-vision.md), Phase 2)

## Problem

Every clinic gets everything today. We cannot sell only the token system to a
hospital that already has a website, sell only a website, charge different
clinics different prices, or see who has paid.

## Goal

The platform operator chooses each clinic's features and prices, records its
payments, and gives it more time when needed. The clinic sees only what it
bought. Features built later (websites, WhatsApp, appointments) plug into the
same check.

Success: the operator can onboard a tokens-only clinic, record its payment, and
an unpaid clinic pauses by itself after its grace period without losing data or
interrupting patients already in line.

## User stories

- As the operator, I turn features on or off for a clinic and set a price for
  each, so every clinic pays for what it uses.
- As the operator, I see which clinics are due or overdue and record a UPI or
  bank payment in under a minute.
- As the operator, I change one clinic's grace period from 7 days to 15 or 30
  when it asks for more time.
- As a clinic owner, I see my features, price and paid-until date, and get a
  warning before anything stops.
- As a receptionist, I never see screens my clinic has not bought.

## Requirements

### Must have

1. **Features:** `TOKENS`, `APPOINTMENTS`, `WHATSAPP` and `WEBSITE`. Base is
   always included and is not a feature. `WEBSITE` has a tier: `HOME`, `FULL`
   or `CUSTOM`.
2. **Only built features can be turned on.** At first that is `TOKENS`; the
   others appear as "Coming later". Each later phase adds its feature.
3. **`WHATSAPP` is an add-on, not a feature sold alone.** It can be turned on
   only while the clinic has `TOKENS` or `APPOINTMENTS`, because its messages
   are about a token or an appointment.
4. **Prices per clinic:** base price, price per feature (`0` is free), number
   of branches included and price per extra branch. The monthly total is
   calculated, never typed.
5. **Free trials:** a feature can have an end date, after which it turns off.
6. **Paid until** date and **grace period** per clinic. Grace is 7 days unless
   changed, from 0 to 90.
7. **Manual payments:** amount, date, method, reference and the period covered.
   A wrong entry is voided, never edited or deleted.
8. **Pausing** happens by date, with no job to run, and the operator can also
   pause or resume a clinic by hand.
9. **Dashboard** shows only bought features, warns owners and admins before and
   during grace, and tells all staff when the clinic is paused.
10. **Existing clinics keep working:** the migration gives each one `TOKENS` at
    price 0, no paid-until date, and its current branches as included.
11. Every change is written to the audit log with the old and new values.

### Nice to have

- Suggested website offer next to the website price ("2 features: home page is
  free"). The operator still sets the price.
- A note in the branch form when a new branch adds a monthly charge.

### Out of scope

- Razorpay, invoices and GST (Phase 6). Amounts are recorded as received.
- A standard price list. Prices are typed per clinic until we know them.
- Email or WhatsApp payment reminders. Reminders are shown in the dashboard.
- Refunds, part payments and discounts as separate records. Set a lower price.
- Building appointments, WhatsApp or websites themselves.

## When a clinic is paused

A clinic's state comes from its dates, in the clinic's own timezone:

| State      | When                                                       | Effect                            |
| ---------- | ---------------------------------------------------------- | --------------------------------- |
| **Active** | Today is on or before paid-until, or there is no such date | Everything works                  |
| **Grace**  | Up to the grace period after paid-until                    | Everything works, owner is warned |
| **Paused** | After grace, or paused by the operator                     | Nothing new can be started        |

One rule covers both a paused clinic and a feature that was turned off: **new
work stops, work already started can be finished.**

| Stops                                     | Keeps working                                                |
| ----------------------------------------- | ------------------------------------------------------------ |
| Creating a queue                          | Signing in, clinic profile, staff and settings               |
| Opening a session, by hand or on schedule | Calling, completing and closing sessions that are open       |
| New walk-in and online tokens             | Patients' tracking pages, the TV display, history, analytics |
|                                           | The public rate card                                         |

Pausing is not the same as the existing "Deactivate organization", which blocks
staff completely and takes the public pages offline.

## Data model

One migration, using this repo's conventions (foreign keys, UUID ids,
`timestamptz(3)`). The code says "feature" because `Service` already means a
clinic's treatment.

**`subscriptions`**, one per organization:

| Column                     | Type and rule                          |
| -------------------------- | -------------------------------------- |
| `organization_id`          | UUID, unique, FK                       |
| `base_price_paise`         | INTEGER, default 0, not negative       |
| `included_branches`        | INTEGER, default 1, at least 1         |
| `extra_branch_price_paise` | INTEGER, default 0, not negative       |
| `active_until`             | DATE, last paid day; null means no end |
| `grace_days`               | INTEGER, default 7, from 0 to 90       |
| `paused_at`                | TIMESTAMPTZ, set when paused by hand   |
| `note`                     | TEXT, operator only                    |

**`subscription_features`**, primary key `(organization_id, feature)`:

| Column         | Type and rule                                |
| -------------- | -------------------------------------------- |
| `feature`      | enum                                         |
| `price_paise`  | INTEGER, not negative                        |
| `website_tier` | enum, set only when `feature` is `WEBSITE`   |
| `ends_on`      | DATE, last day of a trial; null means no end |

**`subscription_payments`**: `organization_id`, `amount_paise` (above 0),
`paid_on`, `method` (`UPI`, `BANK`, `CASH`, `OTHER`), `reference`,
`covers_from`, `covers_until`, `recorded_by_user_id`, `created_at`,
`voided_at`, `voided_by_user_id`.

Monthly total = base + sum of features that are on + extra branches ×
extra branch price, where extra branches = active branches − included branches,
never below 0.

An organization without a subscription row has Base only, so a mistake never
gives a feature away.

## API changes

Same REST style and guards as the [management API](../../management-api.md).
The admin routes use the existing `platform:organizations:manage` permission.

| Request                                                       | Purpose                                                                                                                                                   |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /admin/subscriptions?due=true`                           | Clinics by paid-until date, earliest first. `due` keeps those ending within 7 days or already past it                                                     |
| `GET /admin/organizations/:id/subscription`                   | Features, prices, dates, state, branch count and monthly total                                                                                            |
| `PUT /admin/organizations/:id/subscription`                   | Replaces the plan: features, prices, `activeUntil`, `graceDays`, `note`                                                                                   |
| `POST /admin/organizations/:id/subscription/pause`, `/resume` | Pause or resume by hand                                                                                                                                   |
| `GET`, `POST /admin/organizations/:id/payments`               | List and record payments. Recording one moves `activeUntil` to `coversUntil`, never backwards. A plan without an end date gets one from its first payment |
| `POST /admin/organizations/:id/payments/:paymentId/void`      | Body `{ activeUntil }`, so the operator confirms the date that applies without this payment                                                               |
| `POST /admin/organizations`                                   | Accepts `subscription`. Without it the clinic gets Base only                                                                                              |
| `GET /auth/memberships`                                       | Each membership gains `plan: { state, features, pausesOn }`                                                                                               |
| `GET /organizations/:organizationId/subscription`             | For owners and admins (`organization:manage`). Leaves out `note`                                                                                          |
| `GET /public/organizations/:slug/rate-card`                   | Gains `bookingAvailable`, so the "Join the queue" button hides when it leads nowhere                                                                      |

**Where the check runs.** One function, `requireFeature(tx, organizationId,
...anyOf)`, is called in three existing places: creating a queue,
`QueuesService.openSession` (hand-opened and scheduled sessions) and
`TokensService.issueToken` (walk-in and online tokens). It returns `409` with a
clear message, like today's "Queue is inactive". It does not use `403`, because
the web app reads that as lost access and signs the person out of the screen.

- The scheduler skips clinics whose features are off, so it does not log a
  failure every minute, but still closes their open sessions.
- The public booking page shows the clinic with no bookable queues, as it
  already does when none are published.

## Frontend changes

**Operator**

- **Organization page:** a "Subscription" card with state, features, monthly
  total and dates, plus Edit, Record payment, Pause and Resume. A payment
  history list with Void.
- **Subscriptions page**, replacing "Subscriptions: Soon" in the menu: every
  clinic with its features, monthly total, state and paid-until date, and a
  "Due or overdue" filter.
- **Onboarding:** a "Plan" step before Review, with Tokens on by default.
- **WhatsApp in both forms:** listed under Tokens and Appointments as an add-on.
  It cannot be selected until one of them is on, with the hint "Needs Tokens or
  Appointments". Turning off the last of the two also turns WhatsApp off in the
  form and says so before saving.
- Record payment suggests one month starting the day after the current
  paid-until date, and the monthly total as the amount. Both can be changed.

**Clinic**

| Screen                                                                                 | Shown when                   |
| -------------------------------------------------------------------------------------- | ---------------------------- |
| Overview, services, doctors, branches, staff, settings                                 | Always                       |
| My queue, Live Queue, Tokens, Queue settings, Displays, Analytics, Booking and QR tabs | Tokens or Appointments is on |
| Notifications                                                                          | WhatsApp is on               |

- **Overview** shows only queue figures today. Without Tokens or Appointments
  it shows a setup summary: branches, doctors, services, fees not set yet, and
  the rate card link.
- **Turning Tokens off during a session** keeps the queue screens for
  reception, owners and admins until that session is closed, so patients in line
  can be served.
- **Opening a hidden page by its address** shows "This feature is not in your
  plan" with our contact details.
- **Settings → Plan:** features, monthly price and paid-until date, read-only.
- **Messages:** owners and admins see "Your plan runs until 31 Jan" from 7 days
  before, and "Payment is due. New tokens stop after 7 Feb" during grace. All
  staff see "Paused. New tokens cannot be given. Your data is safe" when paused.

## Edge cases

1. **Pause while patients are waiting.** The open session can be finished; no
   new tokens join it.
2. **Grace changed while paused.** Raising it from 7 to 30 days brings the
   clinic back at once, because the state is calculated from the dates.
3. **Late payment.** The suggested period starts the day after the last
   paid-until date. The operator can move it to today.
4. **Payment recorded twice.** Void the wrong one and confirm the date. Both
   entries stay in the history.
5. **WhatsApp left without Tokens or Appointments.** The form prevents it, and
   the API rejects such a plan with `400`. If a Tokens trial ends on its own
   date, WhatsApp counts as off and is not charged until one of the two is on
   again.
6. **A clinic drops a feature and buys it again.** Old queues, tokens and
   settings are still there.
7. **More branches than included.** Never blocked. The total goes up and the
   operator sees the branch count.
8. **Doctor login at a clinic without Tokens.** They see the Overview only.
9. **Two operators edit the same plan.** The second save fails with `409` and
   asks them to reload, using the row's `updatedAt`.
10. **Clinics in different timezones.** Dates change at the clinic's midnight,
    not the server's.

## Testing criteria

- **Unit:** state for each boundary day (last paid day, first grace day, last
  grace day, first paused day), no end date, 0 grace days, paused by hand,
  trial end date, timezone midnight; monthly total with extra branches;
  WhatsApp rule; website offer suggestion.
- **Integration:** migration backfill keeps existing clinics working; paused
  clinic cannot create a queue, open a session, issue a walk-in or book online,
  but can call and complete in an open session; scheduler neither opens nor
  logs for paused clinics and still closes sessions; recording and voiding
  payments moves the date correctly; only a super admin reaches admin routes;
  another clinic's plan is never returned; audit entries hold old and new
  values.
- **E2E:** the operator onboards a tokens-only clinic and records a payment; a
  Base-only clinic's owner sees no queue screens; an overdue clinic shows the
  warning, then the paused message, then works again after payment.
- Nine existing test files create organizations directly and need a
  subscription added. The seed gives both demo clinics Tokens.

## Delivery

Three pull requests into `staging`, in order:

1. **Features and checks:** migration with backfill, state calculation, the
   three checks, scheduler, public pages, `plan` in memberships, tests. Nothing
   changes for existing clinics.
2. **Operator screens:** subscription card, payments, Subscriptions page and
   the onboarding Plan step.
3. **Clinic dashboard:** menu and pages by plan, new Overview without queues,
   messages and the Plan tab.

## Approaches considered

- **Features per clinic (chosen)** over fixed plans such as Basic and Pro.
  Clinics want different combinations, and fixed plans would need an exception
  for nearly every one. Plans can be added later as a shortcut that fills in
  features.
- **State from dates (chosen)** over a stored status changed by a nightly job.
  A missed job would leave clinics in the wrong state, and changing the grace
  period would need a second step.
- **Check when starting work (chosen)** over blocking every queue route.
  Blocking everything would strand patients already in line and hide a clinic's
  own history.

## Needed before clinics pay

- The phone number, WhatsApp number or email that clinics see for support.
- Whether the business is GST-registered, which decides what invoices show.
