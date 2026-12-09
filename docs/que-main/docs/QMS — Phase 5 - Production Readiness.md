# QMS — Phase 5 - Production Readiness

## 1. Objective

Prepare `qms-app` to run a pilot clinic on a repeatable release process. Verify tenant and patient-data handling, deployment and recovery, the full queue workflow, and the first business analytics dashboard. Use Demo Clinic as the primary staging rehearsal and a salon as the second organization for tenant isolation and workflow checks.

Phase 5 can start on CI and hosting while the earlier work is in progress. Its release rehearsal requires Phase 3 public booking and tracking and Phase 4 notification delivery. An explicitly agreed pilot without WhatsApp can run with messaging disabled after verifying that the UI and background worker respect that state. Clinic demonstrations, pilot onboarding, and feedback belong to Week 6. [Roadmap](foundation-plan.md) · [Phase 3 plan](<QMS — Phase 3 - Customer Booking and Live Queue.md>) · [Phase 4 plan](<QMS — Phase 4 - WhatsApp Notifications.md>)

## 2. Hosting and environment setup

- Select the hosting provider and region before deployment work. Plan for a Next.js web service, NestJS API, BullMQ worker, managed PostgreSQL and Redis, and a one-off release job for database migrations. Verify HTTPS, database backup and restore, Redis configured with `noeviction` for BullMQ, and the API's WebSocket transport on the selected host.
- Isolate staging and production databases, Redis, domains, email and WhatsApp configuration, and credentials. Use synthetic demo data in staging and disable demo seeding in production. Use a 1:1 environment variable checklist based on the current configuration schema and maintain values in the deployment secret store.
- Configure trusted web origins and session cookies for the final domains. Set up the public URLs for auth emails, booking, and Meta callbacks. Start with one API instance if it satisfies the load rehearsal. For multiple instances, verify cross-instance Socket.IO updates and reconnect behavior.
- Retain separate API liveness and dependency readiness. Add a worker heartbeat and queue backlog check. Verify that environment toggles and a provider outage keep core queue operations available. [Repository setup](../qms-app/README.md) · [Architecture](../qms-app/docs/architecture.md)

## 3. CI and release process

1. Start each checkpoint on a feature branch from current `staging`. Require GitHub Actions to install with the frozen lockfile and pass formatting, lint, type checking, unit tests, PostgreSQL and Redis integration tests, production builds, and browser smoke tests.
2. Build the web, API, and worker from the same revision. Record the commit, artifact identifiers, migration set, and environment config changes. Run migrations once per release and verify readiness and the smoke checks in staging.
3. Promote `staging` to `main` for a production release after explicit release approval. Deploy the verified revision with production settings, run the production smoke checks with authorized test accounts, and record the result in the release checklist.
4. When a release fails, pause the rollout and use the documented recovery path. Use additive migrations where possible so the previous app version can run against the upgraded schema. For a migration that cannot safely coexist with the previous app, document the maintenance window, recovery point, and forward fix or restore decision before deployment. [Repository workflow](../qms-app/AGENTS.md) · [Testing strategy](../qms-app/docs/testing-strategy.md)

## 4. Security and data handling

- Verify that owners, receptionists, providers, and platform administrators can perform only the actions allowed by their roles. Test organization boundaries across direct reads, writes, realtime subscriptions, analytics, and notification history. Confirm access is removed when membership ends.
- Verify expiry and revocation for staff invites, owner setup links, tracking links, and display links. Check cookie settings, trusted origins, CORS, socket authorization, webhook signature validation, and rate limiting for sign-in, public booking, and sensitive mutations. Exercise public booking on a shared clinic network to verify limits allow normal use.
- Verify that the public booking, tracking, and TV responses expose only their intended fields. Keep names, phone numbers, credentials, tracking links, and message contents out of logs, error tracking, and analytics. Audit administrative actions such as staff changes, sender enablement, and display link rotation.
- Agree before launch who owns retention, requests for deletion, and operational access to booking/contact data. Document how long pilot booking data, notification receipts, logs, and backups are kept. Keep clinical records outside QMS. [OWASP guidance on logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)

## 5. Monitoring, backups, and recovery

- Track HTTP error rate and latency, API and worker readiness, queue operation errors, database connection saturation, notification backlog and oldest job age, and webhook processing failures. Use request IDs for diagnosis and record the first responder and escalation contact for each alert.
- Verify that alerts reach the operator during staging tests, including an unavailable API and a stalled worker. Document how to diagnose a paused queue, database or Redis outage, failed migration, and an email or WhatsApp provider incident.
- Enable automated database backups and point-in-time recovery where the selected service supports it. Agree on recovery point and recovery time objectives before launch. Restore into a separate environment, record the elapsed time and restore point, and verify sample organizations, queue state, token history, and notification records. Keep restored external delivery disabled during the exercise. [PostgreSQL backup and recovery](https://www.postgresql.org/docs/current/continuous-archiving.html)
- Run a deployment rollback rehearsal and an API or worker restart with an open queue. Verify that token numbering and committed state remain correct and that pending notifications can resume safely.

## 6. Business analytics

- Replace sample data on **Analytics** with a tenant-scoped, owner/admin API over PostgreSQL. Filter by service date, branch, and service. Use the service date recorded on the session to report activity by each branch's local calendar day, including sessions around midnight.
- Start with issued and completed counts, online versus walk-in bookings, cancellations, no-shows, daily volume, and service mix. Count each token once and use its final recorded outcome for completion, cancellation, and no-show totals. For the same session cohort, show how many WhatsApp messages Meta accepted and how many reached at least delivered status as of the report.
- Calculate average wait from check-in to first service start when both timestamps exist and are ordered. Calculate average service duration from start to completion for completed tokens with valid timestamps. State the sample size and show an empty state when there are no eligible measurements.
- Verify every metric against seeded sessions with known results, including mixed sources, outcomes, missing timestamps, and multiple branches. Return aggregates to the browser. Defer provider rankings and report exports until the pilot confirms a need for them. [Analytics design requirements](design-requirements.md#31-business-analytics-dashboard)

## 7. UI polish and accessibility

- Review staff workspace, customer booking and tracker, and 16:9 reception display on representative devices. Follow the existing design system for status colors, spacing, forms, and readable type.
- Verify keyboard operation, form error recovery, focus order, accessible status changes, and appropriate loading, empty, stale, and offline states. Confirm that live queue updates preserve the current token selection and that errors offer a way to retry.
- Rehearse a real QR scan and confirm the mobile tracker survives reload and reconnect. Verify branch-local times, queue state across shift changes, notification status labels, and analytics dates. Label any remaining sample screens clearly. [Responsive design](design-requirements.md#42-responsive-design-requirements) · [Accessibility requirements](design-requirements.md#43-accessibility-requirements) · [QMS design system](<../design template/qms-design-system.html>)

## 8. Staging verification

| Rehearsal                   | What to verify                                                                                                                                                                                                                                                                                                  |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Provision and invite        | Superadmin creates Demo Clinic. Owner completes setup and invites a receptionist through Resend. Receptionist accepts and signs in.                                                                                                                                                                             |
| Prepare and operate a queue | Owner configures a branch, service, provider, queue, booking QR, and reception display. Receptionist opens the session. Issue an online and a walk-in token, check in, call, start, and complete. Verify tracking and the TV update.                                                                            |
| Exceptions and integrations | Exercise pause, resume, skip, cancellation, no-show, and close. Verify notification consent, rule triggers, delivery history, opt-out, and recovery from a temporary provider failure. Run the same booking-to-service path without notifications.                                                              |
| Multiple tenants            | Complete a separate salon flow. Verify that users, public links, socket subscriptions, analytics, and notification receipts cannot cross organizations.                                                                                                                                                         |
| Load and reconnect          | Use concurrent public and walk-in issuance, two receptionist sessions, and a proposed pilot peak of 50 active tracking clients and two TVs. Verify unique numbering, correct final state, timely updates, and bounded worker backlog. Record observed latency and errors against targets agreed before the run. |
| Recovery and reporting      | Restore staging data in isolation, recover from a service restart, and reconcile seeded analytics with source tokens. Verify a previous app revision against the upgraded schema where rollback is supported.                                                                                                   |

## 9. Implementation order

1. Establish hosting, GitHub Actions release jobs, secrets, health checks, and the staging smoke flow. Merge after verifying a deployment from a known revision.
2. Implement the analytics API and UI, then verify real data and finish the staff, customer, and display usability pass.
3. Run security, load, rollback, and restore rehearsals. Fix release blockers in feature branches and rerun affected checks before signing off staging.

Use a fresh feature branch from `staging` for each checkpoint and merge back to `staging` once verified. [Repository workflow](../qms-app/AGENTS.md)

## 10. Release criteria and Week 6 handoff

- The staging release passes automated checks and the full Demo Clinic rehearsal. The team has a recorded result for tenant isolation, the salon flow, load, and reconnect tests.
- Release owners can deploy the same revision with production settings, see where it fails, and demonstrate recovery through a verified rollback or restore. Backup objectives, incident ownership, and data retention are recorded.
- Owners can read actual queue activity in **Analytics**. The customer, staff, and TV screens are usable on their intended devices. The chosen pilot notification mode has passed its staging checks.
- Hand off a release checklist, operator runbook, and repeatable Demo Clinic walkthrough for Week 6. Use the walkthrough for clinic demonstrations and pilot onboarding, then capture staff feedback against the actual booking-to-service workflow.
