import type { ConfigService } from '@nestjs/config';
import type {
  BusinessSettings,
  Token,
  WhatsappMessageKind,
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
