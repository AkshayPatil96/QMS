# Multi-Tenant Queue Management SaaS — UI/UX Design

## 1. Project overview

Design a complete, modern, professional, responsive web application (PWA & mobile first design so users can access it from any device like smartphones and tablets and laptops and desktops) for a multi-tenant Queue Management System (QMS) SaaS platform.

The platform allows businesses to manage physical and virtual customer queues, generate digital tokens, reduce waiting times and automatically notify customers through WhatsApp when their turn is approaching.

The initial target audience is small and medium-sized clinics in India. However, the platform must be industry-independent and adaptable to:

- Doctors and clinics
- Dental clinics
- Diagnostic centres
- Hospitals and OPDs
- Salons and barbershops
- Spas and wellness centres
- Automotive service centres
- Restaurants
- Retail service centres
- Banks and customer service counters

The primary product experience should eliminate unnecessary physical waiting without requiring customers to download a mobile application.

Use "QMS" as a temporary product name. The branding should be easily replaceable.

## 2. Design objectives

Create a cohesive SaaS design system covering four primary interfaces:

1. Public website and customer booking portal.
2. Business management dashboard.
3. Platform super administrator dashboard.
4. Digital queue display for reception TVs and monitors.

The design should prioritize:

- Simplicity and usability.
- Fast customer onboarding.
- Minimal receptionist interactions.
- Real-time queue visibility.
- Clear operational information.
- Accessibility for elderly and non-technical users.
- Mobile-first customer experience.
- Desktop-first administrative experience.
- Consistent components across all interfaces.
- Industry-independent terminology and branding.

The application should feel like a real commercial SaaS product, not a generic admin dashboard template.

## 3. Visual design direction

Use a modern, minimal, professional SaaS aesthetic inspired by the usability and visual clarity of Linear, Stripe, Vercel and contemporary healthcare management applications.

### Visual style

- Clean layouts.
- Generous but practical whitespace.
- Neutral backgrounds.
- Subtle borders and shadows.
- Clear typography hierarchy.
- Compact, readable data tables.
- Consistent spacing.
- Medium border radius.
- Minimal decorative elements.
- Accessible contrast ratios.
- Professional iconography.

Avoid:

- Excessive gradients.
- Glassmorphism.
- Oversized dashboard cards.
- Excessive animations.
- Unnecessary illustrations.
- Overly colourful interfaces.
- Healthcare-specific visual branding throughout the platform.
- Excessive use of pill-shaped components.

### Suggested colour palette

- Primary: Indigo or professional blue.
- Background: Off-white or light neutral grey.
- Surface: White.
- Primary text: Dark slate.
- Secondary text: Muted grey.
- Success: Green.
- Warning: Amber.
- Error: Red.
- Information: Blue.
- Neutral/inactive: Grey.

Use semantic colours consistently for queue statuses and system feedback.

Support light and dark themes for administrative dashboards. Customer-facing pages should prioritize a clean light theme, while the TV display should use a high-contrast dark theme.

### Typography

Use Inter, Geist or a similar modern sans-serif font.

Use large, highly readable numbers for digital tokens, queue positions and waiting times.

Use Lucide-style icons throughout the application.

## 4. Technical design compatibility

The design will be implemented using:

- Next.js App Router.
- React.
- TypeScript.
- Tailwind CSS v4.
- Shadcn UI.
- Lucide React.
- TanStack Query.
- React Hook Form.
- Zod.

Design reusable components that can be implemented using Shadcn UI primitives.

Avoid custom visual components that introduce unnecessary implementation complexity.

## 5. User roles

Design interfaces for the following roles.

### Platform Super Administrator

Manages the overall SaaS platform, organizations, business onboarding and platform operations.

### Business Owner

Manages their organization, branches, staff, services, providers, settings and analytics.

### Business Administrator

Manages day-to-day business configuration and operations.

### Receptionist

Manages customer tokens, walk-ins, check-ins and queue progression.

### Service Provider

A doctor, stylist, technician or other professional who serves customers.

### Customer

A patient, client or visitor who joins a queue, tracks their token and receives notifications.

Customers should not require a permanent account for the MVP.

Design role-specific navigation and permissions without creating completely separate visual systems.

# PART A — PUBLIC WEBSITE

## 6. Landing page

Design a professional SaaS marketing website.

### Header

- Product logo.
- Features.
- Industries.
- How it works.
- Pricing.
- Login.
- Request demo button.

### Hero section

Headline:

"Less waiting. Better service."

Supporting text:

"Manage customer queues digitally, reduce waiting-room congestion and notify customers automatically when their turn is approaching."

Primary CTA: Request a demo.

Secondary CTA: See how it works.

Include a realistic product preview showing a business dashboard alongside a mobile customer token tracking screen.

### Additional sections

- Problems solved by virtual queues.
- How the platform works in three simple steps.
- Key product features.
- Supported industries.
- WhatsApp notification demonstration.
- Business dashboard preview.
- Digital reception display preview.
- Pricing section with illustrative plans.
- Frequently asked questions.
- Request demo form.
- Footer with contact information, privacy policy and terms.

Do not invent customer testimonials, adoption numbers or business statistics.

Pricing should be treated as placeholder content rather than finalized commercial pricing.

# PART B — AUTHENTICATION

## 7. Authentication pages

Design the following pages:

### Login

- Email address.
- Password.
- Show/hide password.
- Remember me, if supported.
- Login button.
- Forgot password link, marked as future functionality if not implemented.
- Validation and authentication error states.

### Organization selection

For users belonging to multiple businesses:

- Organization logo.
- Organization name.
- Business category.
- User role.
- Organization status.
- Search.
- Select organization button.

### Additional authentication states

- Initial account setup.
- Session expired.
- Unauthorized access.
- Account disabled.
- Organization inactive.
- Access denied.

Do not include public staff registration in the MVP.

# PART C — BUSINESS DASHBOARD

## 8. Dashboard application shell

Create a responsive SaaS dashboard layout.

### Desktop sidebar

- Product logo.
- Organization switcher.
- Branch selector.
- Overview.
- Live Queue.
- Tokens.
- Services.
- Service Providers.
- Branches.
- Staff.
- Notifications.
- Display Screens.
- Analytics.
- Settings.

Place future features such as appointments and billing in a separate optional design section.

### Top navigation

- Breadcrumbs.
- Current branch.
- Current date.
- Queue status.
- Notifications.
- User avatar.
- Profile dropdown.
- Theme switcher.

### Mobile layout

- Collapsible navigation.
- Responsive tables.
- Touch-friendly controls.
- Prioritized operational actions.
- Sticky actions where appropriate.

Receptionists must be able to perform essential queue operations using a tablet or mobile phone.

## 9. Business overview dashboard

Design a business dashboard displaying:

### KPI cards

- Total tokens today.
- Currently waiting.
- Customers served.
- Average waiting time.
- Average service duration.
- No-show count.

### Operational sections

- Live queue summary.
- Currently serving customers.
- Active service providers.
- Active and paused queues.
- Upcoming customers.
- Recent queue activity.
- Peak business hours.
- Daily customer volume chart.
- Quick actions.

### Quick actions

- Add walk-in customer.
- Open queue.
- Manage queue.
- Generate booking QR code.
- Open TV display.
- Add service provider.

Use fictional demonstration data.

The dashboard must also include an empty state for a newly onboarded business that has not configured its first queue.

## 10. Live queue management — Primary operational screen

This is the most important screen in the business dashboard.

Design it for fast receptionist interactions with minimal clicks.

### Header

- Queue name.
- Selected branch.
- Selected service.
- Selected service provider.
- Current queue status.
- Open/close queue.
- Pause/resume queue.
- Queue settings.

### Currently serving panel

Display:

- Large token number.
- Customer name.
- Service.
- Assigned provider.
- Service start time.
- Elapsed service duration.
- Customer check-in status.

Primary actions:

- Call next customer.
- Start service.
- Complete service.
- Skip customer.
- Recall customer.

### Waiting queue

Display a structured table or list with:

- Queue position.
- Token number.
- Customer name.
- Masked phone number.
- Service.
- Booking source.
- Check-in status.
- Estimated waiting time.
- Token status.
- Quick actions.

Booking sources:

- Online booking.
- QR code.
- Receptionist.
- WhatsApp, when conversational booking is implemented.

### Queue filters

- All.
- Waiting.
- Called.
- In service.
- Skipped.
- Completed.
- Cancelled.
- No-show.

### Additional actions

- Add walk-in token.
- Check in customer.
- Move skipped customer back to queue.
- Assign or transfer customer.
- Set manual priority with a reason.
- Cancel token.
- Mark no-show.
- Search by token number, name or phone.

Destructive or exceptional actions should use appropriate confirmation dialogs.

Keep frequently used actions visible without requiring nested menus.

Design both single-provider and multiple-provider queue layouts.

## 11. Add walk-in customer

Design a quick modal or side drawer.

Fields:

- Customer name.
- Mobile number.
- Country code.
- Service.
- Service provider, if applicable.
- Optional notes.
- WhatsApp notification opt-in.
- Check-in immediately.

Actions:

- Generate token.
- Generate and call, if permitted.
- Cancel.

After submission, show:

- Generated token number.
- Current queue position.
- Estimated waiting time.
- WhatsApp notification status.
- Copy tracking link.
- Print token option.

The receptionist should be able to generate a token in less than 15 seconds.

Do not require unnecessary personal information.

## 12. Token details

Design a token details page or side drawer.

Display:

- Token number.
- Customer name.
- Masked contact information.
- Branch.
- Service.
- Service provider.
- Booking source.
- Current status.
- Queue position.
- Created time.
- Check-in time.
- Called time.
- Service start time.
- Completion time.
- Estimated and actual waiting time.

Include:

- Token activity timeline.
- Notification history.
- Queue status changes.
- Staff actions.
- Cancellation or priority reasons, where applicable.

Available actions should depend on the current token state and user permissions.

## 13. Token history

Design a searchable token history page.

Include:

- Date range filter.
- Branch filter.
- Service filter.
- Provider filter.
- Token status filter.
- Booking source filter.
- Search.
- Pagination.
- CSV export.

Table columns:

- Token.
- Customer.
- Service.
- Provider.
- Booking time.
- Waiting duration.
- Service duration.
- Status.

Include empty, loading and error states.

## 14. Queue configuration

Design a queue configuration page or drawer.

Settings:

- Queue name.
- Branch.
- Service.
- Service provider or shared provider pool.
- Token prefix.
- Maximum tokens per session.
- Queue opening time.
- Queue closing time.
- Default service duration.
- Online booking availability.
- Walk-in booking availability.
- Remote booking capacity.
- Check-in requirement.
- Grace period.
- No-show handling.
- Skipped-token recall policy.
- Notification thresholds.
- Queue visibility.

Design actions for opening, closing, pausing and resuming a queue session.

Support a business that operates morning and evening sessions.

Do not introduce complex recurring scheduling functionality in the MVP.

## 15. Service management

Design a service listing page.

Display:

- Service name.
- Description.
- Default service duration.
- Assigned branches.
- Assigned providers.
- Status.
- Actions.

Include:

- Create service.
- Edit service.
- Activate/deactivate service.
- Assign service to branches.
- Search and filters.

Create and edit forms should include service name, description, default duration and status.

Example services:

- General consultation.
- Dental consultation.
- Blood test.
- Haircut.
- Beard grooming.
- Vehicle inspection.

## 16. Service provider management

Design a service provider listing page.

Display:

- Provider avatar or initials.
- Name.
- Specialization.
- Assigned services.
- Assigned branches.
- Availability.
- Status.
- Actions.

Create and edit provider forms should include:

- First name.
- Last name.
- Display name.
- Specialization.
- Optional linked staff account.
- Branch assignments.
- Service assignments.
- Status.

Design a provider detail page with assignment information and a basic performance summary.

Terminology must be configurable.

For clinics, display Doctor.

For salons, display Stylist.

For automotive businesses, display Technician.

## 17. Branch management

Design a branch listing page.

Display:

- Branch name.
- Address.
- Contact number.
- Timezone.
- Active services.
- Assigned providers.
- Status.

Include:

- Add branch.
- Edit branch.
- Activate/deactivate branch.
- Branch details.
- Service assignments.
- Provider assignments.

Branch forms should include:

- Branch name.
- Slug.
- Address.
- City.
- State.
- Postal code.
- Country.
- Phone number.
- Timezone.
- Status.

## 18. Staff management

Design a staff management page.

Display:

- Name.
- Email.
- Phone.
- Role.
- Membership status.
- Assigned branch access, if supported.
- Last activity.
- Actions.

Roles:

- Owner.
- Administrator.
- Receptionist.
- Service Provider.

Include:

- Add staff member.
- Associate existing user.
- Initial credential setup.
- Edit membership role.
- Activate/deactivate membership.
- View permissions.

Prevent destructive actions against the last active organization owner.

Design role descriptions that are understandable to non-technical business owners.

## 19. Service provider workspace

Design a simplified operational interface for doctors, stylists and other service providers.

Display:

- Currently serving customer.
- Token number.
- Elapsed service duration.
- Next customer.
- Upcoming queue.
- Today's completed customers.

Actions:

- Call next.
- Start service.
- Complete service.
- Skip.
- Pause availability.
- Resume availability.

The workspace should work well on tablets and desktops.

Do not include medical records, prescriptions or diagnosis functionality.

# PART D — CUSTOMER PORTAL

## 20. Public business booking page

Create a mobile-first public booking page that can be accessed through a direct URL or QR code.

Example URL:

qms.example.com/c/city-care-clinic

Display:

- Business logo.
- Business name.
- Branch address.
- Contact information.
- Opening hours.
- Current availability.
- Queue status.
- Available services.
- Available service providers.
- Estimated waiting times.

Primary CTA:

"Join queue"

Customers must not be required to create an account.

Use business-specific branding while maintaining the same overall design system.

## 21. Customer booking flow

Design a short booking flow.

### Step 1 — Select branch and service

- Branch selection, when multiple branches exist.
- Available services.
- Estimated waiting time.
- Service availability.

### Step 2 — Select provider

- Provider name.
- Specialization.
- Current queue length.
- Estimated wait.
- First available provider option, if supported.

### Step 3 — Customer information

- Full name.
- Mobile number.
- Country code.
- WhatsApp notification consent.
- Privacy notice.

### Step 4 — Review and confirm

- Selected branch.
- Service.
- Provider.
- Estimated wait.
- Confirm token button.

Reduce the number of steps automatically when only one branch, service or provider exists.

Do not require date of birth, gender, email address, medical history or other unnecessary information.

## 22. Token confirmation page

Design a clear confirmation page.

Display:

- Successful booking indicator.
- Large token number.
- Business name.
- Service provider.
- Queue position.
- Estimated waiting time range.
- Booking date and time.
- WhatsApp notification status.

Actions:

- Track my token.
- Copy tracking link.
- Get directions.
- Cancel token.

Explain that waiting times are estimates and may change.

## 23. Live token tracking page

This is the most important customer-facing screen.

Design it primarily for mobile devices.

Display:

- Business name and logo.
- Customer token number.
- Currently serving token.
- Number of waiting customers ahead.
- Estimated waiting time range.
- Queue progress indicator.
- Last updated time.
- Queue status.
- Check-in status.
- WhatsApp notification status.

Include actions:

- I'm on my way, if supported.
- I've arrived / Check in.
- Get directions.
- Contact business.
- Cancel token.
- Refresh queue status.

Create separate visual states for:

- Waiting.
- Turn approaching.
- Next in queue.
- Token called.
- Checked in.
- In service.
- Queue paused.
- Queue delayed.
- Token skipped.
- No-show.
- Token cancelled.
- Service completed.

When the customer has five or fewer waiting customers ahead, make the approaching-turn message clearly visible.

When the customer is called, prioritize the token number and instructions.

Do not display other customers' names or personal information.

The tracking page must be accessible without a customer account through a secure private tracking link.

## 24. Customer error and edge-case screens

Design screens for:

- Business closed.
- Queue not opened.
- Queue temporarily paused.
- Queue full.
- Online booking disabled.
- Provider unavailable.
- Invalid tracking link.
- Expired token.
- Duplicate active booking.
- Network disconnected.
- Booking failed.
- Service unavailable.

Provide clear explanations and useful next actions.

# PART E — DIGITAL QUEUE DISPLAY

## 25. Reception TV display

Design a fullscreen, high-contrast digital token display for a 16:9 TV or monitor.

The display should be readable from several metres away.

Include:

- Business logo.
- Business name.
- Current date and time.
- Queue status.
- Large currently serving token.
- Assigned provider or room number.
- Upcoming tokens.
- Queue delay announcements.
- Optional scrolling announcement text.
- QR code for joining the queue.

Create two display variants:

### Single-provider display

One large currently serving token with the next three to five tokens.

### Multiple-provider display

A grid of service providers or counters showing the currently serving token and upcoming tokens for each.

Use a dark background with highly readable text and large numbers.

Do not display customer names, phone numbers or sensitive information.

Do not include administrative controls in the public display.

## 26. Display management

Design a business dashboard page for managing digital displays.

Include:

- Display name.
- Assigned branch.
- Assigned queues.
- Display layout.
- Theme.
- Show/hide QR code.
- Voice announcement toggle, if supported.
- Announcement text.
- Open fullscreen display.
- Copy display link.
- Preview display.

# PART F — WHATSAPP AND NOTIFICATIONS

## 27. WhatsApp integration settings

Design a business notification settings page.

Display:

- WhatsApp connection status.
- Business phone number.
- Sender configuration status.
- Message template approval status.
- Last successful message.
- Messaging usage.
- Integration errors.

Include:

- Configure integration.
- Test notification.
- Enable/disable notifications.
- Configure notification thresholds.
- View message templates.
- View notification history.

Never display full access tokens or API secrets.

Use masked credential fields where applicable.

## 28. Notification rules

Design configurable notification rules for:

- Token confirmation.
- Five customers remaining.
- Three customers remaining.
- Estimated turn approaching.
- Customer is next.
- Token called.
- Queue paused.
- Queue resumed.
- Significant queue delay.
- Token skipped.
- Token cancelled.
- Service completed.

Each rule should include:

- Enable/disable toggle.
- Trigger condition.
- Notification channel.
- Template selection.
- Message preview.

Support configurable thresholds rather than hardcoding five customers.

## 29. WhatsApp message previews

Design realistic WhatsApp-style message previews for the following scenarios.

### Token confirmation

"Hello Rahul, your token A-024 has been confirmed at City Care Clinic. Track your live queue status using the link below."

### Turn approaching

"Your turn is approaching. There are 5 patients waiting ahead of you. Estimated wait: 25–35 minutes."

### Next customer

"You are next in the queue. Please check in at the reception."

### Token called

"Your token A-024 has been called. Please proceed to the consultation room."

### Queue delayed

"The queue is temporarily delayed. Your estimated waiting time has been updated."

### Queue paused

"The doctor is temporarily unavailable. We will notify you when the queue resumes."

Include appropriate action buttons such as Track Token and Cancel Token.

These previews should represent transactional notifications rather than promotional marketing messages.

## 30. Notification history

Design a notification log page.

Table columns:

- Recipient, masked where appropriate.
- Token number.
- Notification type.
- Channel.
- Trigger time.
- Sent time.
- Delivery status.
- Failure reason.
- Actions.

Statuses:

- Pending.
- Processing.
- Sent.
- Delivered.
- Read.
- Failed.

Include filters, search, pagination and a notification details drawer.

# PART G — ANALYTICS

## 31. Business analytics dashboard

Design an analytics dashboard with:

- Total tokens.
- Customers served.
- Average waiting time.
- Average service duration.
- Cancellation rate.
- No-show rate.
- Peak business hours.
- Daily and weekly customer volume.
- Service-wise customer distribution.
- Provider-wise performance.
- Online versus walk-in bookings.
- Notification delivery rate.

Include:

- Date range filter.
- Branch filter.
- Service filter.
- Provider filter.
- Export report.

Use line charts, bar charts and simple distribution charts.

Avoid unnecessary chart types and decorative visualizations.

Clearly distinguish estimated values from measured values.

# PART H — BUSINESS SETTINGS

## 32. Organization settings

Design settings sections for:

### General information

- Business name.
- Business category.
- Logo.
- Contact email.
- Phone number.
- Timezone.
- Default language.

### Branding

- Business logo.
- Primary colour.
- Public booking page preview.
- Business slug.
- Booking link.

### Terminology

Allow configurable display labels:

- Customer / Patient / Client.
- Provider / Doctor / Stylist / Technician.
- Service / Consultation / Treatment.

### Booking settings

- Online booking enabled.
- Walk-in booking enabled.
- Maximum active tokens.
- Check-in rules.
- Cancellation rules.
- Booking availability.

### Notifications

- WhatsApp configuration.
- Notification thresholds.
- Enabled message types.

### Security

- Change password.
- Active sessions.
- Revoke session.

### QR code

- Generate business booking QR code.
- Branch-specific QR code.
- Download QR code.
- Print QR code poster.
- Copy public booking URL.

Design a printable A4 QR code poster containing:

- Business logo.
- Business name.
- Large QR code.
- "Scan to join the queue."
- Short booking instructions.

# PART I — PLATFORM SUPER ADMIN

## 33. Platform administration shell

Create a separate administrative layout using the same design system.

Sidebar navigation:

- Overview.
- Organizations.
- Platform Users.
- Business Categories.
- Usage.
- Notifications.
- Audit Logs.
- System Health.
- Platform Settings.

Future billing and subscription management should be designed separately from the MVP navigation.

## 34. Platform overview

Display:

- Total organizations.
- Active organizations.
- Inactive organizations.
- Total branches.
- Total platform users.
- Tokens generated today.
- Monthly token volume.
- WhatsApp messages sent.
- Notification failure rate.
- Recent organizations.
- Recent platform activity.

Include organization growth and usage charts.

## 35. Organization management

Design an organization listing page.

Table columns:

- Organization name.
- Logo.
- Business category.
- Owner.
- Branch count.
- Staff count.
- Status.
- Created date.
- Actions.

Include:

- Search.
- Category filter.
- Status filter.
- Pagination.
- Create organization.
- View details.
- Edit organization.
- Activate/deactivate organization.

## 36. Organization onboarding

Design a simple multi-step onboarding flow for the platform administrator.

### Step 1 — Business information

- Business name.
- Business category.
- Slug.
- Contact email.
- Phone number.
- Timezone.

### Step 2 — Owner account

- First name.
- Last name.
- Email.
- Phone number.
- Associate existing user or create new account.
- Secure initial credential setup.

### Step 3 — Initial branch

- Branch name.
- Address.
- City.
- State.
- Postal code.
- Country.
- Phone number.

### Step 4 — Business settings

- Customer terminology.
- Provider terminology.
- Service terminology.
- Default language.

### Step 5 — Review and create

Show a complete summary before submitting.

After successful onboarding, provide:

- Organization details.
- Owner account setup instructions.
- Public booking URL when available.
- Open organization details.

## 37. Organization details

Design a detailed platform administration page.

Include:

- Business information.
- Owner information.
- Organization status.
- Branches.
- Staff.
- Services.
- Providers.
- Usage summary.
- Token activity.
- Notification usage.
- Audit history.

Platform administrators should not automatically receive unrestricted access to private customer records.

## 38. Audit logs and system health

Design an audit log page showing:

- Actor.
- Organization.
- Action.
- Entity.
- Timestamp.
- Result.

Include filters and an audit event details drawer.

Design a basic system health page showing:

- API status.
- PostgreSQL status.
- Redis status.
- Background job processing status.
- WhatsApp integration status.
- Last checked time.

Do not expose internal credentials, sensitive payloads or infrastructure secrets.

# PART J — FUTURE FEATURES

## 39. Future design concepts

Create separate, clearly labelled future-phase design concepts for:

### Appointment scheduling

- Calendar view.
- Available time slots.
- Appointment creation.
- Rescheduling.
- Cancellation.
- Appointment-to-queue check-in.

### Subscription and billing

- Pricing plans.
- Current subscription.
- Usage limits.
- Billing history.
- Upgrade/downgrade.
- Payment methods.

### AI WhatsApp booking agent

- Conversational booking.
- Queue status enquiries.
- Token cancellation.
- Multilingual interactions.
- Conversation history.
- Agent configuration.

### AI voice agent

- Incoming call booking.
- Call history.
- Voice agent configuration.
- Human handoff.

Do not make these features appear functional in the current MVP.

# PART K — DESIGN SYSTEM

## 40. Reusable components

Create a reusable component library containing:

- Primary, secondary, outline and destructive buttons.
- Input fields.
- Phone number input.
- Select fields.
- Comboboxes.
- Search inputs.
- Date pickers.
- Time pickers.
- Checkboxes.
- Radio buttons.
- Switches.
- Cards.
- KPI cards.
- Data tables.
- Pagination.
- Tabs.
- Breadcrumbs.
- Dropdown menus.
- Side drawers.
- Dialogs.
- Confirmation dialogs.
- Toast notifications.
- Tooltips.
- Avatars.
- Status badges.
- Progress indicators.
- Queue position cards.
- Token number cards.
- Timeline components.
- QR code cards.
- Charts.
- Skeleton loaders.
- Empty states.
- Error states.

## 41. Queue status design

Create consistent visual styles for:

- WAITING — Blue or neutral.
- CALLED — Indigo.
- IN_SERVICE — Purple.
- COMPLETED — Green.
- SKIPPED — Amber.
- CANCELLED — Red or muted neutral.
- NO_SHOW — Orange or grey.

Queue session statuses:

- OPEN.
- PAUSED.
- CLOSED.

Check-in status should be represented separately from the token lifecycle.

Notification statuses:

- PENDING.
- PROCESSING.
- SENT.
- DELIVERED.
- READ.
- FAILED.

Do not rely exclusively on colour to communicate status. Include text labels and appropriate icons.

## 42. Responsive design requirements

Create responsive layouts for:

- Mobile: 390px.
- Tablet: 768px.
- Laptop: 1280px.
- Desktop: 1440px.
- TV display: 1920 × 1080px.

Prioritize:

- Mobile-first public booking.
- Mobile-first live token tracking.
- Tablet-friendly receptionist controls.
- Desktop-first business administration.
- Desktop-first platform administration.
- Fullscreen TV displays.

Avoid horizontal scrolling on essential mobile customer pages.

## 43. Accessibility requirements

Follow WCAG AA accessibility principles.

Include:

- Accessible text contrast.
- Visible keyboard focus.
- Clear form labels.
- Appropriate touch target sizes.
- Keyboard-accessible dialogs.
- Descriptive error messages.
- Readable typography.
- Status labels in addition to colour.
- Reduced-motion support.
- Clear navigation hierarchy.

The customer portal must be easy to use for elderly patients and people with limited technical knowledge.

# PART L — SAMPLE DATA

## 44. Primary demo organization

Business name: City Care Clinic.

Category: Healthcare.

Branch: Main Branch.

Providers:

- Dr. Amit Sharma — General Physician.
- Dr. Neha Patil — Dentist.
- Dr. Rohan Mehta — Consultant.

Services:

- General Consultation — 10 minutes.
- Dental Consultation — 20 minutes.
- Follow-up Consultation — 5 minutes.

Sample queue:

- Currently serving: A-019.
- Next token: A-020.
- Customer tracking token: A-024.
- Waiting customers ahead of A-024: 4.
- Estimated wait: 25–35 minutes.
- Queue status: Open.

Use fictional customer names and masked phone numbers.

## 45. Secondary demo organization

Business name: Urban Style Salon.

Category: Beauty and Wellness.

Providers:

- Alex — Senior Stylist.
- Priya — Hair Stylist.
- Sam — Grooming Specialist.

Services:

- Haircut.
- Beard Grooming.
- Hair Styling.
- Facial.

Demonstrate how the same design adapts from healthcare terminology to salon terminology without changing the core layout.

# PART M — EXPECTED DELIVERABLES

## 46. Design output

Generate a cohesive, high-fidelity UI/UX design covering all MVP screens.

Provide:

1. Complete design system.
2. Desktop and mobile layouts.
3. Reusable components.
4. Public website.
5. Authentication screens.
6. Business dashboard.
7. Receptionist queue management.
8. Service provider workspace.
9. Customer booking flow.
10. Live token tracking.
11. Digital TV display.
12. WhatsApp settings and previews.
13. Business analytics.
14. Organization settings.
15. Platform administration.
16. Loading, empty, error and permission states.
17. Clearly separated future-feature concepts.

If the design tool supports interactive prototypes, connect the primary user journeys.

### Primary prototype journey

Platform administrator creates a clinic → Clinic owner configures services and providers → Receptionist opens queue → Customer scans QR code → Customer generates token → Receptionist progresses queue → Customer receives simulated WhatsApp alert → Customer checks in → Provider completes service.

Use consistent navigation, typography, spacing, colour tokens and component variants across all screens.

Do not generate backend implementations or introduce additional business functionality outside this specification.

The final design should be implementation-ready for Next.js, Tailwind CSS and Shadcn UI.

## 47. Design generation priority

Generate screens in the following order:

1. Design system and dashboard shell.
2. Authentication.
3. Platform organization onboarding.
4. Business configuration pages.
5. Live queue management.
6. Customer booking.
7. Live token tracking.
8. Reception TV display.
9. WhatsApp notifications.
10. Analytics and settings.
11. Public marketing website.
12. Future-feature concepts.

Prioritize functional consistency over decorative visual complexity.

The finished product should feel trustworthy, intuitive, fast and commercially viable.