import type { ConfigService } from '@nestjs/config';
import type {
  BusinessSettings,
  Token,
  WhatsappMessageKind,
  WhatsappMessageStatus,
} from '@qms/database';
import type { Plan } from '@qms/types';
import type { Environment } from '../../config/environment.js';
import { canStart } from '../subscriptions/plan.js';

/** The sender's name when new tokens may ask for messages, or else null. */
export function whatsappSender(
  config: ConfigService<Environment, true>,
  plan: Plan,
) {
  return config.get('WHATSAPP_MODE', { infer: true }) !== 'off' &&
    canStart(plan, 'WHATSAPP')
    ? (config.get('WHATSAPP_SENDER_NAME', { infer: true }) ?? null)
    : null;
}

// Older news would confuse a patient more than no message.
const lateAfterMs = 2 * 60_000;
export const isLate = (since: Date, now: Date) =>
  now.getTime() - since.getTime() > lateAfterMs;

/**
 * The statuses a message can still leave for each new one. Meta's updates can
 * come twice or out of order, so a status only moves forward.
 */
export const canBecome = {
  SENT: ['PENDING', 'SENDING', 'UNCONFIRMED'],
  DELIVERED: ['PENDING', 'SENDING', 'UNCONFIRMED', 'SENT', 'FAILED'],
  READ: ['PENDING', 'SENDING', 'UNCONFIRMED', 'SENT', 'FAILED', 'DELIVERED'],
  FAILED: ['SENDING', 'UNCONFIRMED', 'SENT'],
} satisfies Partial<Record<WhatsappMessageStatus, WhatsappMessageStatus[]>>;

// Meta sends this back with every update about the message.
export const writeReference = (id: string, attempt: number) =>
  `${id}.${attempt}`;
export function readReference(value = '') {
  const [, id, attempt] =
    /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.(\d{1,3})$/.exec(value) ??
    [];
  return id ? { id, attempt: Number(attempt) } : null;
}

/** Meta's error code as our short reason. Null when we could not reach Meta. */
export const failureReason = (code: number | null) =>
  code === 131026
    ? 'NOT_ON_WHATSAPP'
    : code === null
      ? 'META_UNREACHABLE'
      : `META_${code}`;

const maxAttempts = 3;
// Meta is busy or down for a moment, and has not sent the message.
const passing = [2, 4, 80007, 130429, 131000, 131016, 131056, 131057, 133004];
/** When to try again after a refusal, or null when that would not help. */
export const retryAt = (code: number | null, attempt: number, now: Date) =>
  attempt < maxAttempts && (code === null || passing.includes(code))
    ? new Date(now.getTime() + attempt * 10_000)
    : null;

export type AlertSettings = Pick<
  BusinessSettings,
  'whatsappConfirmed' | 'whatsappNear' | 'whatsappCalled' | 'whatsappNearCount'
>;
/** The database defaults, for a clinic without a settings row. */
export const defaultAlerts: AlertSettings = {
  whatsappConfirmed: true,
  whatsappNear: true,
  whatsappCalled: true,
  whatsappNearCount: 3,
};

type Alert = { kind: WhatsappMessageKind; status?: 'SKIPPED'; reason?: string };

/** The messages a token needs now, out of those not recorded before. */
export function dueAlerts(
  token: Pick<Token, 'status' | 'createdAt' | 'calledAt'> & {
    recorded: WhatsappMessageKind[];
    /** Null when nobody can serve the token. */
    ahead: number | null;
  },
  paused: boolean,
  settings: AlertSettings,
  now: Date,
): Alert[] {
  const { status, createdAt, calledAt, recorded, ahead } = token;
  if (status === 'CALLED')
    return settings.whatsappCalled &&
      !recorded.includes('CALLED') &&
      calledAt &&
      !isLate(calledAt, now)
      ? [{ kind: 'CALLED' }]
      : [];
  if (status !== 'WAITING') return [];
  const near =
    settings.whatsappNear &&
    !recorded.includes('NEAR') &&
    ahead !== null &&
    ahead <= settings.whatsappNearCount;
  if (settings.whatsappConfirmed && !recorded.length && !isLate(createdAt, now))
    return [
      { kind: 'CONFIRMED' },
      // The confirmation already says how many people are ahead.
      ...(near
        ? [
            {
              kind: 'NEAR',
              status: 'SKIPPED',
              reason: 'ALREADY_NEAR',
            } as const,
          ]
        : []),
    ];
  return near && !paused ? [{ kind: 'NEAR' }] : [];
}
