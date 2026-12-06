# Phase 1 scope

Phase 1 delivers the local monorepo, migrations, tenant isolation, staff authentication, operator-led onboarding, business configuration, dashboards, demo fixtures and automated verification.

The platform workspace manages organizations and their status. The business workspace manages branches, offered services, providers, provider assignments, existing staff accounts and configurable settings. Platform and tenant permissions are independent. A single account can have different roles in multiple organizations.

## Deferred work

- Queue engine, token generation, customer registration, public booking, QR booking, appointment scheduling and waiting-time estimates.
- Socket.IO, reception TV display and realtime queue updates.
- BullMQ workers, WhatsApp Cloud API and SMS notifications.
- Automatic invitation email delivery and first-time staff registration.
- Subscription billing, Razorpay, advanced analytics, AI agents and native mobile applications.
- Microservices, Kubernetes and production deployment infrastructure.

Phase 2 starts with the queue engine. Branch offerings and provider assignments supply the organization-scoped configuration for the next milestone.
