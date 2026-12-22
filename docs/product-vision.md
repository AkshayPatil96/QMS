# Product vision: healthcare-first

QMS is becoming a digital front desk for small healthcare establishments in India. It covers patient queues, appointments, a public clinic website and the information clinics must disclose. The queue engine stays generic, but onboarding, demo data, copy and roadmap target clinics.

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
2. **Clinic website**: one public site per clinic on a platform subdomain, rendered from themes and configurable sections, never from per-clinic code.
3. **WhatsApp**: "your turn is near" and "now calling" messages.
4. **Appointments**: time slots per doctor, combined with the walk-in queue.
5. **Disclosures**: rate cards in three languages, registration and doctor details, certificate expiry reminders and a completeness checklist. The requirements live in versioned rule sets per state, not in business logic.

## What it does not do

Electronic medical records, prescriptions, pharmacy, inpatient beds, lab reports, insurance claims, telemedicine, AI diagnosis, free-form drag-and-drop website editing and tenant-supplied HTML or JavaScript.

Patient data stays minimal: name and phone number. Consent, retention and deletion follow the DPDP Act, 2023.

## Roadmap

| Phase | Scope                                                                                                           |
| ----- | --------------------------------------------------------------------------------------------------------------- |
| 0     | Healthcare positioning: establishment types, healthcare onboarding, dental demo clinic, this document           |
| 1     | Clinic profile data: doctor credentials, service fees, branch registration, translations, file storage          |
| 2     | Clinic websites: hostname routing, themes, section registry, editor, publish and rollback, SEO, three languages |
| 3     | Real WhatsApp notifications and voice call-out on the TV display                                                |
| 4     | Disclosure pack: checklist, locked disclosure block, certificate expiry reminders, change history               |
| 5     | Appointments combined with walk-ins                                                                             |
| 6     | Self-serve signup, Razorpay billing, custom domains, monitoring and backups                                     |

Start Meta WhatsApp business verification during Phase 0, because template approval takes weeks.

## Principles

- One codebase, one deployment and one database for every clinic. Never create a branch or fork per customer.
- Clinic facts (fees, doctors, timings, registration) live in their own tables. Website pages reference them and never copy them.
- A new design request becomes a reusable section variant that every clinic can use.
- Salon and other categories keep working for existing tenants but are no longer offered in onboarding.
