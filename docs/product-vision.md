# Product vision: healthcare-first

QMS is becoming a digital front desk for small healthcare establishments in India. It covers patient queues, appointments, a public clinic website and the information clinics must disclose. Each clinic subscribes only to the features it needs. The queue engine stays generic, but onboarding, demo data, copy and roadmap target clinics.

## Why healthcare

- Clinics feel the queue problem most: crowded waiting rooms, unpredictable waits and receptionists relaying turns by phone.
- The Maharashtra Clinical Establishments (Registration and Regulation) Bill, 2026 was passed on 16 December 2026 and replaces the Nursing Homes Registration Act, 1949. Clause 11 requires establishments to display service charges in Marathi, Hindi and English and to publish them on their website. It also requires them to display registration details and doctors' names, qualifications and registration numbers.
- The Act has not been notified yet, and the committee report reads the website clause as applying to establishments that already have a website. **Never market the product as legally required or as guaranteeing compliance until the final rules are published.** The product must be worth paying for without the law.

## Who it is for

| Segment                         | Priority      |
| ------------------------------- | ------------- |
| Independent general physicians  | Very high     |
| Small multi-doctor clinics      | Very high     |
| Dental clinics                  | High          |
| Physiotherapy centres           | High          |
| Diagnostic laboratories         | Medium        |
| Small nursing homes             | Later         |
| Large multispeciality hospitals | Not initially |

Start with three to five pilot clinics in Pune before building advanced features.

## What it does

1. **Virtual queue** (built): walk-in and QR tokens, live tracking, call, skip, hold and complete, per-doctor queues, waiting-room TV display and analytics.
2. **Clinic website**: a home page or a full site, rendered from themes and configurable sections, on a platform subdomain or the clinic's own domain.
3. **WhatsApp**: "your turn is near" and "now calling" messages, and later booking by chat.
4. **Appointments**: booked times per doctor, in the same line as walk-ins.
5. **Disclosures**: rate cards in three languages, registration and doctor details, certificate expiry reminders and a completeness checklist. The requirements live in versioned rule sets per state, not in business logic.

## What clinics buy

The platform operator turns features on for each clinic and sets its prices. Billing is monthly, and payments are recorded by hand until Razorpay is added.

| Feature          | Notes                                                                                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Base**         | Always included: clinic profile, branches, doctors, services, fees, staff and the public rate card                                                                              |
| **Tokens**       | Walk-ins and same-day online tokens. A clinic with its own website links to our booking page or prints the QR code                                                              |
| **Appointments** | Booking a time in advance. Works without Tokens, with walk-ins off                                                                                                              |
| **WhatsApp**     | Add-on for clinics with Tokens or Appointments, never sold alone, because it has nothing to send without them. Meta charges for messages, so the price includes a monthly limit |
| **Website**      | Home page only, full site, or custom                                                                                                                                            |

- **Website offer:** one of Tokens, Appointments and WhatsApp makes the website a paid extra. Two include a free home page. All three include a free full website and connecting the clinic's own domain. The operator can override this for any clinic.
- **Branches:** the price covers a number of branches, and each further branch adds a monthly charge. Both numbers are set per clinic, so a clinic with many branches can get an offer.
- **Late payment:** features keep working for a grace period, 7 days unless the operator changes it for that clinic, and then pause. Nothing is deleted.

### Websites

- A full site has Home, About, Doctors with a page for each doctor, Services and fees, Gallery, FAQ, Contact, Terms and Privacy pages. Clinics can add pages of their own, such as "Insurance", from the same sections.
- Doctor pages show facts only: qualifications, registration, timings, services and fees. There are no testimonials, reviews, before-and-after photos or offers, because the National Medical Commission's [advertising guidelines](https://nmc.org.in/whats-new/download/1874) of 6 October 2026 restrict them. [Websites spec](superpowers/specs/2026-12-24-clinic-websites-design.md)
- Terms and Privacy start from template text that the clinic reviews and approves.
- **The clinic buys, owns and renews its own domain.** We give it the DNS records to add (CNAME or A), or add them ourselves if the clinic gives us access. We never pay for or register domains, and never change a clinic's email records.
- Every clinic with Website chooses from three basic designs. A custom website is a paid extra, designed for one clinic from its own ideas and filled from the same dashboard. It has a one-time design fee on top of the monthly price. [Basic and custom websites](superpowers/specs/2026-12-26-basic-and-custom-websites-design.md)

### One line for tokens and appointments

Each doctor has one line per day. A token joins it on the day. An appointment reserves a time in advance and joins the same line when the patient checks in, so reception and the doctor use one screen and one "Call next".

1. Free times depend on the length of the booked treatments.
2. Once their time comes, booked patients who have checked in are called first. Walk-ins fill empty slots, early finishes and no-shows.
3. Finishing early never moves a booking earlier. Running late changes the expected time the patient sees, not the booking.
4. A late patient keeps the booked time for 10 minutes and then joins the walk-ins.
5. A share of each day is kept for walk-ins, 1 slot in 4 to start with. Clinics can change this share and the 10 minutes.
6. The TV shows the booked time beside the token, so walk-ins see why someone went ahead.

## What it does not do

Electronic medical records, prescriptions, pharmacy, inpatient beds, lab reports, insurance claims, telemedicine, AI diagnosis, free-form drag-and-drop website editing and tenant-supplied HTML or JavaScript.

Patient data stays minimal: name and phone number. Consent, retention and deletion follow the DPDP Act, 2023.

## Roadmap

| Phase | Scope                                                                                                                                         | Status |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 0     | Healthcare positioning: establishment types, healthcare onboarding, dental demo clinic, this document                                         | Done   |
| 1     | Clinic profile data: doctor credentials, service fees, branch registration, translations, file storage, public rate card                      | Done   |
| 2     | Subscriptions: features per clinic, operator screens for prices and payments, a dashboard that shows only what the clinic bought              | Done   |
| 3     | Clinic websites: pages and sections, editor, publish and rollback, gallery, themes, SEO, three languages, subdomains and clinic-owned domains | Done   |
| 4     | WhatsApp alerts, and voice call-out on the TV display                                                                                         |        |
| 5     | Appointments in the same line as walk-ins, then booking through WhatsApp                                                                      |        |
| 6     | Online payment: Razorpay monthly auto-pay and invoices                                                                                        |        |
| 7     | Disclosure pack: checklist, locked disclosure block, certificate expiry reminders, change history                                             |        |
| 8     | Self-serve signup                                                                                                                             |        |

Hosting, database backups and monitoring must be in place before the first paying clinic goes live, whichever phase is being built then. The [deployment guide](deployment.md) covers all three. The free database it starts with has no automatic backups, so upgrade it before that clinic.

This order replaced the earlier one on 24 December 2026. The [Phase 1 spec](superpowers/specs/2026-12-23-clinic-profile-data-design.md) uses the old numbers: its Phase 2 (websites) is now Phase 3, and its Phase 4 (disclosure pack) is now Phase 7.

Start Meta WhatsApp business verification and Razorpay account verification during Phase 2, because approvals can take weeks.

## Principles

- One codebase, one deployment and one database for every clinic. Never create a branch or fork per customer. A custom website is a folder of its own in the web app. It is a separate project on the public API only when a clinic brings its own developer. A clinic that leaves can buy its custom website out for a one-time payment; we then move its folder to a repository of its own and hand it over.
- A clinic pays for a feature by having it turned on, never by running different code.
- Prices are monthly. Never charge per patient or per booking: the medical commission's advertising guidelines forbid payment linked to getting individual patients.
- Clinic facts (fees, doctors, timings, registration) live in their own tables. Website pages reference them and never copy them.
- A new design request becomes a reusable section variant that every clinic can use.
- Salon and other categories keep working for existing tenants but are no longer offered in onboarding.
