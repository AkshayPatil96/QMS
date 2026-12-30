# WhatsApp messages

Patients who agree get up to three messages about their token: confirmed, turn is near, now calling. The [design](superpowers/specs/2026-12-30-whatsapp-alerts-design.md) explains what is sent when, and why.

`WHATSAPP_MODE` on the API decides what happens:

| Mode   | What happens                                                                               |
| ------ | ------------------------------------------------------------------------------------------ |
| `off`  | Patients are not asked, and nothing is recorded or sent. This is the default               |
| `test` | Everything runs and is recorded, but nothing leaves the computer. For local work and demos |
| `live` | Messages go to patients through Meta, and each delivered one costs money                   |

Setting it back to `off` stops all messages at once. Queues keep working in every mode, and replies such as STOP are still noted.

## Set up Meta

You need a verified Meta business account with a payment card in INR, and a phone number that is not used in WhatsApp.

1. In Meta's [app dashboard](https://developers.facebook.com/apps), create a business app with WhatsApp, and add the phone number to it.
2. Collect these values. Treat the token and both secrets like passwords: never send them by chat or email.

   | Setting on the API         | Where it comes from                                                                                                                                                  |
   | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp → API Setup. It is not the phone number itself                                                                                                              |
   | `WHATSAPP_ACCESS_TOKEN`    | A token of a [system user](https://developers.facebook.com/documentation/business-messaging/whatsapp/access-tokens). The one in API Setup expires after a short time |
   | `WHATSAPP_APP_SECRET`      | App settings → Basic                                                                                                                                                 |
   | `WHATSAPP_WEBHOOK_TOKEN`   | Your own new secret: `node -p "require('node:crypto').randomBytes(32).toString('hex')"`                                                                              |
   | `WHATSAPP_SENDER_NAME`     | The name patients see, exactly as Meta approved it                                                                                                                   |
   | `WHATSAPP_TEST_RECIPIENT`  | Your own number, such as `+919876543210`, for the operator's test message                                                                                            |

3. Send the nine texts to Meta, as described [below](#the-texts), and wait until all of them are approved.
4. Add the settings to the API, but leave `WHATSAPP_MODE` as it is.
5. In the app dashboard under WhatsApp → Configuration, enter the callback URL `https://api.<domain>/api/v1/whatsapp/webhook` and your `WHATSAPP_WEBHOOK_TOKEN`. Then subscribe to **messages**. Without this step, STOP does not work.
6. Set `WHATSAPP_MODE` to `live`. If a setting is missing, the API does not start and its log names it.

## Check before the first patient

- [ ] Sign in as the operator, open **Notifications → Send WhatsApp test**, and receive the message.
- [ ] Give yourself a token in a test clinic with WhatsApp in its plan. All three messages arrive, on Android and on iPhone.
- [ ] **Track my token** opens the tracking page of your token. The private key in that link is behind a `#`, and Meta's documents do not say whether a button may contain one.
- [ ] The status changes to delivered and read.
- [ ] Reply STOP. The next message is not sent. Reply START, and messages come again.

## The texts

They are in [`whatsapp-texts.ts`](../apps/api/src/modules/notifications/whatsapp-texts.ts), in English, Marathi and Hindi. Print them for a native speaker to check:

```sh
pnpm --filter @qms/api build
pnpm --filter @qms/api whatsapp:texts
```

To send them to Meta, set `WHATSAPP_ACCESS_TOKEN` and the live `APP_WEB_URL`, which becomes part of the button, and add the id of the WhatsApp business account from API Setup:

```sh
pnpm --filter @qms/api whatsapp:texts 123456789012345
```

Create them this way and not by hand. The script also tells Meta to give up on a message after a while: one hour for the confirmation, 30 minutes for "turn is near" and 10 minutes for "now calling". Meta's default is [30 days](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/time-to-live), so a patient whose phone was off would be called to reception the next day.

Meta must answer with the category UTILITY. If it says MARKETING, do not use the text: it costs about seven times as much, and Meta then also removes the time limit.

## What a status means

| Status                    | Meaning                                                                                                                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PENDING`, `SENDING`      | On its way. When Meta is busy or cannot be reached, we try three times within half a minute                                                                                                                               |
| `SENT`                    | Meta has it. It stays like this when the patient's phone is off                                                                                                                                                           |
| `DELIVERED`, `READ`       | It reached the phone. Patients can switch off read receipts                                                                                                                                                               |
| `UNCONFIRMED`             | Meta's answer got lost. We never repeat it, and Meta's next update corrects the status                                                                                                                                    |
| `FAILED NOT_ON_WHATSAPP`  | Usually the number has no WhatsApp                                                                                                                                                                                        |
| `FAILED META_UNREACHABLE` | We could not connect to Meta                                                                                                                                                                                              |
| `FAILED META_<number>`    | Look up the number in [Meta's list](https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes). 190 is an expired token, 131042 a payment problem, 132001 a text that is not approved |
| `SKIPPED`                 | We did not send it, for example after STOP or at the monthly limit                                                                                                                                                        |

A 190 or 131042 stops the messages of every clinic, so fix it first.
