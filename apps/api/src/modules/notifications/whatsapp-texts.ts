import type { WhatsappMessageKind } from '@qms/database';

export const whatsappLanguages = ['en', 'mr', 'hi'] as const;
export type WhatsappLanguage = (typeof whatsappLanguages)[number];

/** What a message says about the token. Never a patient, doctor or service. */
export type MessageFacts = { clinic: string; token: string; ahead: string };

type Text = {
  /** The name of the text in Meta's system. */
  name: string;
  /** Meta gives up after this. Its own default is 30 days. */
  deliverWithinSeconds: number;
  hasButton: boolean;
  body: Record<WhatsappLanguage, string>;
};

/**
 * Meta approves each text before it can be sent. After a change here, send the
 * texts to Meta again with `pnpm --filter @qms/api whatsapp:texts`.
 */
export const whatsappTexts: Record<WhatsappMessageKind, Text> = {
  CONFIRMED: {
    name: 'token_confirmed',
    deliverWithinSeconds: 60 * 60,
    hasButton: true,
    body: {
      en: 'Your token at {clinic} is {token}. People ahead of you: {ahead}. We will message you here about your turn. Reply STOP to stop messages.',
      mr: 'नमस्कार, {clinic} येथे तुमचा टोकन क्रमांक {token} आहे. तुमच्या पुढे असलेले लोक: {ahead}. तुमच्या नंबरबद्दल आम्ही इथेच संदेश पाठवू. संदेश थांबवण्यासाठी STOP असे उत्तर द्या.',
      hi: 'नमस्ते, {clinic} में आपका टोकन नंबर {token} है। आपसे आगे लोग: {ahead}। आपकी बारी के बारे में हम यहीं संदेश भेजेंगे। संदेश रोकने के लिए STOP लिखकर भेजें।',
    },
  },
  NEAR: {
    name: 'turn_is_near',
    deliverWithinSeconds: 30 * 60,
    hasButton: true,
    body: {
      en: 'Token {token} at {clinic}: people ahead of you: {ahead}. Please come to reception now. Reply STOP to stop messages.',
      mr: 'टोकन {token}, {clinic}: तुमच्या पुढे असलेले लोक: {ahead}. कृपया आता रिसेप्शनवर या. संदेश थांबवण्यासाठी STOP असे उत्तर द्या.',
      hi: 'टोकन {token}, {clinic}: आपसे आगे लोग: {ahead}। कृपया अब रिसेप्शन पर आएँ। संदेश रोकने के लिए STOP लिखकर भेजें।',
    },
  },
  CALLED: {
    name: 'now_calling',
    deliverWithinSeconds: 10 * 60,
    hasButton: false,
    body: {
      en: 'Token {token} at {clinic} is being called now. Please go to reception. Reply STOP to stop messages.',
      mr: 'टोकन {token}, {clinic}: तुमचा नंबर आला आहे. कृपया रिसेप्शनवर जा. संदेश थांबवण्यासाठी STOP असे उत्तर द्या.',
      hi: 'टोकन {token}, {clinic}: आपका नंबर आ गया है। कृपया रिसेप्शन पर जाएँ। संदेश रोकने के लिए STOP लिखकर भेजें।',
    },
  },
};

const buttonLabels: Record<WhatsappLanguage, string> = {
  en: 'Track my token',
  mr: 'माझे टोकन पहा',
  hi: 'मेरा टोकन देखें',
};

const placeholder = /\{(clinic|token|ahead)\}/g;

/** The facts in the order in which a text uses them, as Meta numbers them. */
const inOrder = (body: string, facts: MessageFacts) =>
  [...body.matchAll(placeholder)].map(([, name]) =>
    // Meta refuses empty values and line breaks.
    facts[name as keyof MessageFacts].replace(/\s+/g, ' ').trim(),
  );

/** One message in the form Meta wants. */
export function whatsappMessage(
  kind: WhatsappMessageKind,
  language: WhatsappLanguage,
  facts: MessageFacts,
  trackingCredential: string,
) {
  const { name, hasButton, body } = whatsappTexts[kind];
  const text = (value: string) => ({ type: 'text', text: value });
  return {
    type: 'template',
    template: {
      name,
      language: { code: language },
      components: [
        {
          type: 'body',
          parameters: inOrder(body[language], facts).map(text),
        },
        ...(hasButton
          ? [
              {
                type: 'button',
                sub_type: 'url',
                index: '0',
                parameters: [text(trackingCredential)],
              },
            ]
          : []),
      ],
    },
  };
}

/** One text in the form Meta wants for its approval. */
export function whatsappTemplate(
  kind: WhatsappMessageKind,
  language: WhatsappLanguage,
  /** The address of the web app. */
  webUrl: string,
) {
  const { name, deliverWithinSeconds, hasButton, body } = whatsappTexts[kind];
  const example = { clinic: 'Sunrise Clinic', token: 'A12', ahead: '5' };
  let number = 0;
  const trackingPage = `${webUrl}/t#token=`;
  return {
    name,
    language,
    category: 'UTILITY',
    message_send_ttl_seconds: deliverWithinSeconds,
    components: [
      {
        type: 'BODY',
        text: body[language].replace(placeholder, () => `{{${(number += 1)}}}`),
        example: { body_text: [inOrder(body[language], example)] },
      },
      ...(hasButton
        ? [
            {
              type: 'BUTTONS',
              buttons: [
                {
                  type: 'URL',
                  text: buttonLabels[language],
                  url: `${trackingPage}{{1}}`,
                  example: [`${trackingPage}example`],
                },
              ],
            },
          ]
        : []),
    ],
  };
}
