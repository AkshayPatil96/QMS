# Healthcare Phase 4: WhatsApp alerts

**Created**: 2026-12-30
**Status**: approved on 2026-12-30
**Author**: team
**Epic**: Healthcare pivot ([product-vision.md](../../product-vision.md), Phase 4)

## Problem

A patient who leaves the waiting room must keep a web page open to know when to
come back. Walk-in patients do not even get that page. Clinics ask for WhatsApp
messages first, and the dashboard only has a demo that sends nothing.

## Goal

A patient who agrees gets up to three WhatsApp messages for a token: confirmed,
turn is near, now calling. The clinic pays for this as an add-on with a monthly
limit, so Meta's charges never surprise us.

Success: a patient can wait outside and come back in time without opening
anything, and the queue works exactly as before when WhatsApp is down.

## User stories

- As a patient, I tick one box when I book and get a message when my turn is
  near.
- As a walk-in patient, I tell reception that I agree and get a link to follow
  my token.
- As a patient, I reply STOP and never get another message from this number.
- As a receptionist, I see whether a patient's message was delivered.
- As a clinic owner, I choose which messages are sent, how early, and in which
  language, and I see how many are left this month.
- As the operator, I turn WhatsApp on for a clinic, with a price and a monthly
  limit.

## The messages

| Message         | Sent when                                                        | Text in English                                                                                                                          |
| --------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Token confirmed | The token is given                                               | Your token at {clinic} is {token}. People ahead of you: {number}. We will message you here about your turn. Reply STOP to stop messages. |
| Turn is near    | No more than 3 people are ahead. The clinic can choose from 1–10 | Token {token} at {clinic}: people ahead of you: {number}. Please come to reception now. Reply STOP to stop messages.                     |
| Now calling     | The token is called for the first time                           | Token {token} at {clinic} is being called now. Please go to reception. Reply STOP to stop messages.                                      |

- The first two have a **Track my token** button that opens the tracking page.
- All three exist in English, Marathi and Hindi. The clinic picks one language.
  A native speaker checks the Marathi and Hindi before we submit them to Meta.
- The confirmation does not promise a message "when your turn is near", because
  a patient who is already near does not get one.
- Meta keeps trying to deliver for 30 days unless told otherwise. We tell it to
  give up after 1 hour, 30 minutes and 10 minutes, so nobody is called to
  reception the next day.
- No patient name, doctor, service or illness in any message. A service name
  such as a blood test is health information.
- No offers or advertising. Meta would reclassify the message as marketing,
  which costs about seven times as much, and medical advertising rules restrict
  it.

## One shared number first

| Option                                                  | For                                                                                       | Against                                                                                                                    |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **A. One number of ours for every clinic (chosen)**     | A clinic is ready as soon as we turn it on. We need one Meta account and one set of texts | Patients see our name, with the clinic's name inside the message. All clinics share one daily limit and one reputation     |
| B. One number per clinic in our Meta account            | The clinic's name at the top                                                              | Meta allows 2 numbers, then 20 after verification. We could not confirm that Meta allows our clients' names on our account |
| C. Each clinic connects its own number and Meta account | The clinic's name and number. The clinic pays Meta directly. No shared limit              | Meta must first review our app and approve us as a tech provider. Every clinic goes through Meta's setup                   |

Option C belongs with booking by chat in Phase 5, where a clinic's own number
matters. Nothing in A blocks it: each message records the number that sent it.

## Requirements

### Must have

1. **Consent for each token.** An empty tick box on the booking form names the
   clinic and our number's name and says what is sent. Reception has the same
   box in Add walk-in, "Patient agreed to WhatsApp updates". Booking works
   without it. Existing tokens count as not agreed.
2. **A valid mobile number is required only when the box is ticked.** Ten digits
   get +91. Anything else needs a country code.
3. **STOP works for the number, at every clinic**, because they share a sender.
   Only the patient can undo it, by sending START. Ticking the box again does
   not, because anybody can type somebody's number in the form.
4. **Turn off on the tracking page** stops the messages of that token.
5. **Each message goes out at most once per token.** Calling a token again does
   not send a second message.
6. **No late messages.** The token is checked again just before sending. A token
   that was cancelled, started or completed gets nothing, and a message that
   could not be sent within 2 minutes is dropped.
7. **No near message at once.** When a token is already near on being given, only
   the confirmation is sent.
8. **Queues that need check-in** count the patients already checked in, as the
   tracking page does. A patient who has not arrived yet still gets the near
   message, because that is who needs it.
9. **The queue never waits for WhatsApp.** Giving, calling and completing tokens
   do not contact Meta and cannot fail because of it.
10. **Monthly limit per clinic**, typed by the operator beside the price and
    3,000 at first. The owner is warned at 80%. At the limit, messages stop
    until the 1st and tokens continue. The operator can raise it at any time.
11. **Walk-ins get a tracking page** when they agree, using today's private link.
12. **Delivery status**: waiting, sent, delivered, read, failed or not sent, with
    a plain reason.
13. **Test mode** for local work and automated tests: everything runs and the
    messages appear in the list, but nothing leaves the computer.
14. **One switch turns all sending off** without touching the queues.

### Nice to have

- One automatic reply a day to patients who write something else: "This number
  only sends token updates. Please call the clinic."
- The patient chooses the language.

### Out of scope

- Booking by chat and clinics' own numbers (Phase 5).
- Marketing, reminders, feedback and reviews.
- "The doctor is late" messages to everybody in line.
- SMS for patients without WhatsApp.
- Checking a patient's number with a code.
- Deleting old patient data. It affects all tokens, not only WhatsApp, and needs
  its own small plan before May 2027, when most duties of the data protection
  rules start.

## What it costs

Meta charges for each delivered message, not each sent one. Since 1 October 2026
it also charges when the patient has just written to us.

| For one clinic                                      |                |
| --------------------------------------------------- | -------------- |
| One message, about ₹0.115 + 18% GST                 | about ₹0.14    |
| One token with all three messages                   | about ₹0.41    |
| 3,000 messages, the first limit                     | about ₹410     |
| 50 agreeing patients a day, 26 days, three messages | 3,900, or ₹530 |

The rate and the GST come from Indian price guides. Meta's own price list could
only be opened as a download, so **check it in the Meta account before setting
prices**. Meta may change prices four times a year with a month's notice.

The price stays monthly. A clinic that needs more gets a higher limit and a
higher monthly price, never a price per patient.

**Daily limit.** Meta lets a new account write to 250 different people in 24
hours, and 2,000 once the business is verified. It rises further with good
quality. All clinics share it, so 2,000 is about 40 clinics with 50 agreeing
patients a day. Business verification is therefore needed before the first
paying clinic.

## How it works

Every 3 seconds the API looks for open sessions that changed since the last look,
compares their waiting and called tokens with the messages already recorded, and
records the missing ones. It then sends them. This is the pattern of today's
queue scheduler.

- **Queue code barely changes.** Every queue action already raises the session's
  `revision`; the check compares it with the revision it saw last.
- **Restarts are safe.** After an outage the check sees the queue as it is now,
  so old events are never sent late.
- **Several servers are safe.** A unique key on token and message lets only one
  of them record a message, and it is claimed in the database before sending.
- **Retries:** up to 3 times when Meta clearly refused for a passing reason. When
  the answer never arrived, the message is marked "not confirmed" and never
  repeated. Meta's status update corrects it later, using the message id we send
  along.

"People ahead" uses the same function as the tracking page, moved out of
`PublicQueueService.track`, so the two can never disagree.

## Data model

One additive migration. Nothing is sent for existing clinics.

**`whatsapp_messages`**

| Column                                           | Rule                                                                                  |
| ------------------------------------------------ | ------------------------------------------------------------------------------------- |
| `id`, `organization_id`, `token_id`              | Composite FK to the token, like `token_events`                                        |
| `kind`                                           | `CONFIRMED`, `NEAR` or `CALLED`. Unique with `token_id`                               |
| `status`                                         | `PENDING`, `SENDING`, `SENT`, `DELIVERED`, `READ`, `FAILED`, `SKIPPED`, `UNCONFIRMED` |
| `reason`                                         | Short code, such as `LIMIT`, `STOPPED`, `TOO_LATE`, `NOT_ON_WHATSAPP`                 |
| `attempts`, `next_attempt_at`                    | For retries                                                                           |
| `sender_id`, `provider_message_id`, `wa_user_id` | Meta's ids. `provider_message_id` is unique                                           |
| `created_at`, `sent_at`, `updated_at`            |                                                                                       |

The phone number is read from the token and not copied.

**`whatsapp_stops`**: `phone` (primary key) and `stopped_at`. START removes the
row.

**New columns**

| Table                   | Column                                                                                                               |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `tokens`                | `whatsapp_agreed_at`, `whatsapp_phone` (with country code), `whatsapp_off_at`                                        |
| `queue_sessions`        | `alerts_revision`, the last revision that was checked                                                                |
| `business_settings`     | `whatsapp_confirmed`, `whatsapp_near`, `whatsapp_called` (on), `whatsapp_near_count` (3), `whatsapp_language` (`en`) |
| `subscription_features` | `message_limit`, set only for WhatsApp                                                                               |

The source of the token already tells who gave consent: the patient online, or
the staff member in the token's history.

## API changes

| Request                                                      | Purpose                                                                                                          |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `POST /public/organizations/:slug/bookings`                  | Accepts `whatsapp: true`                                                                                         |
| `GET /public/organizations/:slug/booking`                    | Gains `whatsapp`, the sender's name, or null when it is off                                                      |
| `POST /organizations/:id/queue-sessions/:id/tokens`          | Accepts `whatsapp: true`                                                                                         |
| `GET /organizations/:id/queue-sessions/:id`                  | Gains `whatsapp`, whether reception can ask for consent                                                          |
| `GET /organizations/:id/queue-sessions/:id/tokens/:id`       | Gains `messages` with kind, status, reason and time                                                              |
| `GET /public/tracking`, `POST /public/tracking/whatsapp-off` | Shows whether messages are on, and turns them off for this token                                                 |
| `GET`, `PATCH /organizations/:id/whatsapp`                   | Settings and this month's use. Owners and admins                                                                 |
| `GET /organizations/:id/whatsapp/messages`                   | List with token, last 4 digits, message, status and time. Owners and admins                                      |
| `PUT /admin/organizations/:id/subscription`                  | WhatsApp carries `messageLimit`                                                                                  |
| `GET /whatsapp/webhook`                                      | Meta's check of our address                                                                                      |
| `POST /whatsapp/webhook`                                     | Status updates, STOP and START. The signature is checked against the unchanged request body before anything else |

The webhook is public and answers quickly. Updates can come twice or out of
order, so a status only moves forward. People with a WhatsApp username may
arrive without a phone number; then `wa_user_id` finds the number.

Phone numbers, message contents, tracking links and Meta's raw requests stay out
of the logs.

**Settings on the API:** `WHATSAPP_MODE` (`off`, `test`, `live`; off when empty),
`WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`,
`WHATSAPP_WEBHOOK_TOKEN`, `WHATSAPP_SENDER_NAME`. They replace the first two
`WHATSAPP_TEST_*` settings. The operator's test send stays.

## When the plan changes

- WhatsApp needs Tokens or Appointments, as today.
- Consent is offered only while WhatsApp is on and the plan is active or in
  grace. Tokens that already agreed keep their messages until they end, like all
  other work that has started.
- WhatsApp counts as a feature for the free website offer, as already agreed.

## Frontend changes

- **Booking form:** the tick box under the phone number, hidden when WhatsApp is
  off for the clinic. The phone number becomes required when it is ticked.
- **Tracking page:** "WhatsApp updates are on" with **Turn off**.
- **Add walk-in:** the tick box. **Token drawer:** the messages with their status.
- **WhatsApp page**, replacing the demo under Notifications: switches for the
  three messages, "Tell patients when N people are ahead", language, a preview
  of each text, use this month and the list. In test mode it says "Test mode.
  Nothing is sent".
- **Plan tab and operator's plan form:** the WhatsApp price and monthly limit,
  and this month's use.
- **Operator's Notifications page:** sender name, mode, messages and failures of
  the last 24 hours, and the test send.
- **Privacy page of clinic websites:** one sentence about WhatsApp messages. The
  owner approves the page again.

## Voice call-out on the TV

This was planned for Phase 4 and **already works in English**. Two gaps remain:

1. **Recall is silent.** The display cannot tell a second call from the first.
   It gets a call number, and says the token again when it changes.
2. **Marathi and Hindi.** The display gets a language choice. The voice comes
   from the TV's browser, so a TV without a Marathi voice says so and stays with
   English.

## Edge cases

1. **The patient is not on WhatsApp.** "Failed: not on WhatsApp" in the drawer.
   Reception calls them as before.
2. **Wrong number.** A stranger gets at most three messages and can reply STOP.
   Today's booking limits and one live token per phone stop anyone from
   flooding a number.
3. **Tokens are called quickly.** The token is called before the near message
   goes out: only "now calling" is sent.
4. **The queue is paused.** No near messages. They continue after it resumes.
5. **A skipped token returns to the line.** The near message is not repeated.
6. **People get ahead again** after the near message, for example when a patient
   checks in late. Nothing is sent. The tracking page shows the current number.
7. **STOP during a visit.** Waiting messages are dropped at once.
8. **The limit is reached during the day.** The next messages are "not sent:
   monthly limit". Two servers sending at the same moment can pass the limit by a
   few messages.
9. **Meta pauses a text or blocks the number.** The operator's page shows the
   failures. Queues, tracking and TV continue.
10. **A session stays open after midnight.** Online bookings already stop. No
    messages are sent for a session of an earlier day.

## Testing criteria

- **Unit:** which messages a token needs in each state; the near number with and
  without check-in, with a chosen doctor, and paused; phone numbers with and
  without country code; statuses arriving out of order; the month in the clinic's
  timezone.
- **Integration, with a pretend Meta server:** nothing without consent; one
  message per token and kind with two checks running together; a refusal is
  retried, a lost answer is not; a token cancelled before sending gets nothing;
  the limit; STOP and START; a wrong webhook signature is refused; a clinic never
  sees another clinic's messages; giving and calling tokens works while Meta is
  down.
- **E2E in test mode:** a patient agrees, books and is called, and the owner sees
  three messages; turning off on the tracking page stops the rest; a walk-in with
  consent gets a tracking link; a clinic without WhatsApp shows no tick box.
- **By hand on staging:** all nine texts on Android and iPhone, the button, the
  status updates, and STOP. **Test the button early:** the private key of the
  tracking link is behind a `#` so that it never reaches server logs, and Meta's
  documents do not say whether a button may contain one. If it may not, the
  button opens a short address that forwards to the tracking page, with the key
  left out of our logs.

## Delivery

Four pull requests into `staging`, in order:

1. **Consent and messages in test mode:** migration, the check every 3 seconds,
   the monthly limit, the tick boxes, walk-in tracking.
2. **Real sending:** Meta, retries, webhook, STOP and START.
3. **Screens:** WhatsApp page, token drawer, tracking page, operator's page, the
   limit in the plan form, privacy text.
4. **TV voice:** Recall, Marathi and Hindi. It does not depend on the others.

WhatsApp can be turned on for a clinic only after part 3. Parts 1, 3 and 4 need
nothing from Meta, and part 2 needs it only for the test on staging.

## Approaches considered

- **Compare the queue with the messages sent (chosen)** over recording an event
  in each queue action. Events need changes in every place that moves the queue,
  and after an outage they would describe a queue that no longer exists.
- **A timer in the API (chosen)** over a separate worker with a job queue. It
  needs no new service to host. Move to a worker when one API server can no
  longer keep up.
- **Meta directly (chosen)** over an Indian provider such as Gupshup or AiSensy.
  A provider adds a fee and holds the account. The three texts and one webhook
  are little work.

## Needed from the business owner

Start now, because approvals can take weeks:

1. A **Meta business account** and its **business verification** with the
   company's registration documents.
2. A **new phone number** that can receive an SMS or call and is not used in
   WhatsApp.
3. The **name patients see**. Meta must approve it. Check Meta's rules for names
   first; we could not open that page.
4. A **payment card** in the Meta account, with **INR** as its currency. From 1
   January 2027 Meta stops delivering for eligible Indian customers billed in
   another currency.
5. A native speaker for the Marathi and Hindi texts.
6. A **lawyer's look at the consent sentence**, together with Terms and Privacy.

## Confirmed decisions

1. One shared number first, clinics' own numbers with Phase 5.
2. All three messages on at first, and "near" at 3 people.
3. 3,000 messages a month as the first limit.
4. One language per clinic.

## Sources

Read on 30 December 2026, except the last one, which we know only from a search result:
[prices](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) ·
[daily limits](https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits) ·
[consent](https://developers.facebook.com/documentation/business-messaging/whatsapp/getting-opt-in) ·
[policy](https://whatsappbusiness.com/policy/) ·
[message categories](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization) ·
[phone numbers](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/phone-numbers) ·
[tech providers](https://developers.facebook.com/documentation/business-messaging/whatsapp/solution-providers/get-started-for-tech-providers) ·
[status updates](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/status) ·
[Indian rates, not from Meta](https://amomic.in/blog/whatsapp-business-api-pricing-india) ·
[data protection rules timeline](https://www.azbpartners.com/bank/indias-digital-personal-data-protection-act-phased-rollout-and-key-compliance-milestones/)
