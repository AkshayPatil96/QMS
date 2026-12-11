# QMS: Making the MVP Demo-Ready and Sellable

Viewpoint: owner, PM and CTO. Target buyers: Indian clinics, diagnostic labs, salons and service centres, mostly single-branch or 2–5 branches. Written 2026-12-11, after the QA retest.

## Where the product stands

The core works and is solid:

- Multi-tenant setup with real isolation and roles.
- Walk-ins, QR self-booking, check-in, call-next, skip, requeue and cancel.
- Customer tracking with position and an estimated wait.
- TV display links.
- Business-specific terms (Patient / Doctor, or Client / Stylist).
- Onboarding, staff invites and password security.

What a clinic or salon owner will ask for in the first five minutes of a demo is mostly not built:

1. "Will my patients get a WhatsApp message when their turn is near?" Not yet (preview screen).
2. "Can I see how long people waited and how many we served?" Not yet (preview screen).
3. "Does it work in Hindi or Marathi?" No.
4. "Can it call out the token number on the TV?" No.
5. "What does it cost and how do I pay?" No billing.

**The pitch:** "Patients wait outside or at the chai stall, not in your crowded waiting room. WhatsApp tells them when to come in. You see your daily numbers." Today the product delivers the first sentence. The roadmap below is about delivering the other two.

---

## P0: before showing it to a client (about 1–2 weeks)

Goal: a demo with no dead ends and the "wow" moments working.

| # | Item | Why it matters | Notes |
|---|---|---|---|
| 1 | **WhatsApp notifications (real)** | The single biggest value. A patient leaves, gets "2 ahead of you" and comes back. This is what owners pay for. | Use the Meta WhatsApp Cloud API or an Indian BSP (Gupshup, Interakt, AiSensy). Approved templates: confirmation, "your turn is near", "now calling". The settings UI and message types already exist as a mock; wire them up. |
| 2 | **Voice call-out on the TV display** | A visible, audible wow in every demo. Clinics expect "Token GC-12, Room 2". | Browser Web Speech API on the display page. No backend work, about a day. |
| 3 | **Hide or finish the preview screens** | Fake data in a live demo kills trust ("is any of this real?"). | Put Analytics, Notifications, My workspace and the platform previews behind a feature flag. Show them only once real. |
| 4 | **End-of-day and opening hours** (R1, R2) | Reception will not resolve 20 leftover tokens one by one at closing time. Forgetting to open a session means online booking is down. | "End day" action that bulk-marks leftovers as no-show. Opening hours per queue, with automatic open and close. |
| 5 | **Branded booking page** (R3, R4) | The customer should see "Sharma Clinic" with its logo and colour, not "QMS". | Save the branding colour. Show the name and logo on the booking page, as tracking already does. |
| 6 | **Clean demo tenants plus a reset script** | Demos run on a polished clinic and salon, not on QA leftovers. | Seed "Sharma Multispeciality Clinic" and "Glow Salon" with realistic doctors, stylists, queues and a day of history. Add `pnpm demo:reset`. |
| 7 | **Production deploy with monitoring** | A demo on localhost isn't credible, and a pilot needs uptime. | Use a managed Postgres and Redis, HTTPS on a real domain, Sentry for errors, daily backups, and Resend configured so invites and resets send email. |
| 8 | **Bot protection on booking** (H2) | A public QR link will be abused eventually. | Turnstile (free) now; phone OTP in P1. |

## P1: pilot with 3–5 paying businesses (weeks 3–6)

Goal: one month of real daily use, with retention data.

| # | Item | Why |
|---|---|---|
| 9 | **Real analytics** | Owners renew for insight: average wait, patients served per day per doctor, no-show rate, peak hours, online vs walk-in share. The token event history already has the raw data. Add a weekly WhatsApp or email summary to the owner. |
| 10 | **Hindi and Marathi customer pages** | Booking and tracking are used by patients, many of whom prefer their own language. The locale is already stored per business. Translate the customer pages first and staff screens later. |
| 11 | **Phone OTP on booking** | Verified numbers mean real WhatsApp delivery, fewer fake tokens, and a reliable "one token per phone" rule. |
| 12 | **Self-serve signup and free trial** | Today a platform admin must create every business, which doesn't scale sales. Let an owner sign up, pick a category and get a working queue plus QR poster in under 10 minutes. |
| 13 | **Billing (Razorpay subscriptions)** | Without it there's no revenue, only goodwill. Run plans, trial, invoices with GST, and dunning. |
| 14 | **Doctor / stylist screen (real)** | The provider calls the next patient from their own phone, without reception relaying. "My workspace" is a preview today. |
| 15 | **Printable QR poster and token slips** | A standee at reception drives online joins. Add an A4/A5 PDF poster with the business name, and optional thermal-printer slips for walk-ins. |
| 16 | **Feedback after service, with a Google review prompt** | Salons especially value this: more 5-star reviews means more customers. Cheap to build on WhatsApp. |

## P2: grow and differentiate (after the pilot)

- **Appointments plus walk-ins in one queue.** Clinics mix booked slots with walk-ins; the "Appointments: Soon" nav item already promises it. This is the biggest feature for clinics and the main reason they would choose QMS over a simple token app.
- **Repeat-customer view.** Show visit count and last visit by phone number. Keep it minimal for healthcare: comply with the DPDP Act 2023 (consent at booking, a retention period, delete on request). Avoid storing medical details.
- **Multi-branch owner dashboard.** Compare branches, move a patient to a less busy branch, and run one TV per room.
- **Tablet kiosk mode** for walk-in self check-in.
- **Offline tolerance at reception.** Indian clinic internet drops; queue actions should retry instead of failing.
- **Integrations.** Google Business Profile booking link, UPI payment for paid consultations, and later a clinic EMR hand-off.

---

## Pricing and positioning (starting hypothesis to test in the pilot)

- **Free:** 1 branch, 1 queue, up to about 50 tokens a day, QMS branding. This drives word of mouth through the QR posters.
- **Basic, ₹999–1,499 per branch per month:** unlimited tokens, own branding, TV display with voice, analytics.
- **Pro, ₹2,499+ per branch per month:** WhatsApp notifications (message cost passed through or bundled up to a cap), appointments, multi-branch dashboard.
- Annual plan at 2 months free. Setup and training as a one-time fee for multi-branch customers.

Positioning: global queue tools are priced in dollars, aimed at large enterprises, and English-only. QMS can win on **India pricing, WhatsApp-first, local languages, and being set up in 10 minutes from a phone**.

## Metrics to watch from day one

- **Activation:** time from signup to first real token, with a target under 10 minutes.
- **Usage:** tokens per business per day, and the share of customers joining by QR instead of walk-in.
- **Value:** average wait time trend, WhatsApp delivery rate, and no-show rate.
- **Retention:** businesses active 4 weeks after signup, and churn after the trial.
- **Revenue:** trial-to-paid conversion and average revenue per business.

## Technical health to fix along the way

- Add the Playwright e2e suite to CI. It wasn't run during QA.
- Add a user-agent column so session lists can name devices.
- Return real 404 status codes for missing pages.
- Measure page load on a production build (L9). Dev-mode loads took 5–7 s.
- Rate-limit counters live in Redis; plan Redis persistence and memory limits for production.
- Watch how long it takes to resolve a support issue. Add an audit log viewer for tenant owners ("who cancelled this token?"), since the data is already recorded.
