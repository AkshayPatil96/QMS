import type { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import type { Environment } from '../../config/environment.js';

export const metaUrl = 'https://graph.facebook.com/v27.0';

export type MetaAnswer =
  | { status: 'ACCEPTED'; messageId: string }
  // Meta did not take the message. Without a code we could not even reach it.
  | { status: 'REFUSED'; code: number | null }
  // The answer got lost, so the message may have been sent.
  | { status: 'UNKNOWN' };

const accepted = z.object({
  messages: z.tuple([z.object({ id: z.string().min(1) })]),
});
const refused = z.object({ error: z.object({ code: z.number().int() }) });

// The connection was never made, so Meta cannot have received the message.
const neverConnected = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'UND_ERR_CONNECT_TIMEOUT',
]);

/** Our number in Meta's system, once it is set up. */
export function metaSender(config: ConfigService<Environment, true>) {
  const phoneNumberId = config.get('WHATSAPP_PHONE_NUMBER_ID', { infer: true });
  const accessToken = config.get('WHATSAPP_ACCESS_TOKEN', { infer: true });
  return phoneNumberId && accessToken
    ? { phoneNumberId, accessToken }
    : undefined;
}

/**
 * Sends one message. Meta's answers and errors can hold phone numbers and
 * settings, so only the message id or the error code leaves this function.
 */
export async function sendToMeta(
  sender: { phoneNumberId: string; accessToken: string },
  /** With country code and plus sign. */
  phone: string,
  message: object,
): Promise<MetaAnswer> {
  try {
    const response = await fetch(
      `${metaUrl}/${sender.phoneNumberId}/messages`,
      {
        method: 'POST',
        redirect: 'error',
        headers: {
          Authorization: `Bearer ${sender.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: phone.replace(/^\+/, ''),
          ...message,
        }),
        signal: AbortSignal.timeout(7000),
      },
    );
    const body: unknown = await response.json();
    if (response.ok)
      return {
        status: 'ACCEPTED',
        messageId: accepted.parse(body).messages[0].id,
      };
    return { status: 'REFUSED', code: refused.parse(body).error.code };
  } catch (error) {
    const cause = error instanceof Error ? error.cause : null;
    return cause instanceof Error &&
      'code' in cause &&
      neverConnected.has(String(cause.code))
      ? { status: 'REFUSED', code: null }
      : { status: 'UNKNOWN' };
  }
}
