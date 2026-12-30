import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@qms/database';
import { whatsappMessageLimit } from '@qms/validation';
import type { Environment } from '../../config/environment.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import { localDate, zonedTime } from '../queues/opening-hours.js';
import {
  peopleAhead,
  placeSelect,
  providersFor,
} from '../queues/people-ahead.js';
import { PublicQueueService } from '../queues/public-queue.service.js';
import { serviceDateAt } from '../queues/queue-session.js';
import { trackingCredential } from '../queues/tracking.js';
import { metaSender, sendToMeta } from './meta.js';
import { type WhatsappLanguage, whatsappMessage } from './whatsapp-texts.js';
import {
  canBecome,
  defaultAlerts,
  dueAlerts,
  failureReason,
  isLate,
  retryAt,
  writeReference,
} from './whatsapp.js';

const tickMs = 3000;
const batchSize = 50;
// Far longer than a request to Meta can take.
const lostAfterMs = 60_000;

const pendingSelect = {
  id: true,
  organizationId: true,
  kind: true,
  attempts: true,
  createdAt: true,
  token: {
    select: {
      id: true,
      status: true,
      trackingKeyVersion: true,
      whatsappPhone: true,
      whatsappOffAt: true,
    },
  },
} satisfies Prisma.WhatsappMessageSelect;
type Pending = Prisma.WhatsappMessageGetPayload<{
  select: typeof pendingSelect;
}>;
type Claimed = {
  id: string;
  attempt: number;
  sender: NonNullable<ReturnType<typeof metaSender>>;
  phone: string;
  content: object;
};

/**
 * Compares the queues with the messages already recorded, records the missing
 * ones and sends them. Queue actions know nothing about it, so they never wait
 * for WhatsApp and an outage never leads to messages about an older queue.
 */
@Injectable()
export class WhatsAppAlertsService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(WhatsAppAlertsService.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    private readonly config: ConfigService<Environment, true>,
    private readonly publicQueues: PublicQueueService,
  ) {}

  // Tests call tick() with a chosen time instead of waiting on a timer.
  onApplicationBootstrap() {
    if (
      this.config.get('NODE_ENV', { infer: true }) === 'test' ||
      this.config.get('WHATSAPP_MODE', { infer: true }) === 'off'
    )
      return;
    this.timer = setInterval(() => void this.tick(), tickMs);
    this.timer.unref();
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  // Several API instances can run this at once: a unique key lets one of them
  // record a message, and only one can move it out of PENDING.
  async tick(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      const sessions = await this.prisma.queueSession.findMany({
        where: {
          status: { in: ['OPEN', 'PAUSED'] },
          alertsRevision: { lt: this.prisma.queueSession.fields.revision },
          tokens: { some: { whatsappPhone: { not: null } } },
        },
        select: { id: true },
      });
      for (const { id } of sessions)
        await this.attempt(`session ${id}`, () => this.check(id, now));
      // A server stopped between sending and noting the answer.
      await this.prisma.whatsappMessage.updateMany({
        where: {
          status: 'SENDING',
          updatedAt: { lt: new Date(now.getTime() - lostAfterMs) },
        },
        data: { status: 'UNCONFIRMED' },
      });
      const pending = await this.prisma.whatsappMessage.findMany({
        where: {
          status: 'PENDING',
          OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }],
        },
        orderBy: { createdAt: 'asc' },
        take: batchSize,
        select: pendingSelect,
      });
      // One after the other, so that the monthly limit counts each of them.
      const claimed: Claimed[] = [];
      for (const message of pending)
        await this.attempt(`message ${message.id}`, async () => {
          const ready = await this.claim(message, now);
          if (ready) claimed.push(ready);
        });
      // Together, so that a slow answer does not hold up the others.
      await Promise.all(
        claimed.map((message) =>
          this.attempt(`message ${message.id}`, () => this.send(message, now)),
        ),
      );
    } catch (error) {
      this.logger.error('WhatsApp check failed', error);
    } finally {
      this.running = false;
    }
  }

  // One failure must not hold up the other clinics; the next tick tries again.
  private async attempt(subject: string, work: () => Promise<void>) {
    try {
      await work();
    } catch (error) {
      this.logger.error(`WhatsApp check failed for ${subject}`, error);
    }
  }

  private async check(sessionId: string, now: Date) {
    const [session, tokens] = await this.prisma.$transaction(
      [
        this.prisma.queueSession.findUniqueOrThrow({
          where: { id: sessionId },
          select: {
            organizationId: true,
            status: true,
            serviceDate: true,
            timezone: true,
            requiresCheckIn: true,
            revision: true,
            queue: {
              select: {
                branchService: {
                  select: {
                    assignments: {
                      where: {
                        status: 'ACTIVE',
                        provider: { status: 'ACTIVE' },
                      },
                      select: { providerId: true },
                    },
                    branch: {
                      select: {
                        organization: { select: { settings: true } },
                      },
                    },
                  },
                },
              },
            },
          },
        }),
        this.prisma.token.findMany({
          where: { sessionId, status: { in: ['WAITING', 'CALLED'] } },
          select: {
            ...placeSelect,
            id: true,
            status: true,
            createdAt: true,
            calledAt: true,
            whatsappPhone: true,
            whatsappOffAt: true,
            whatsappMessages: { select: { kind: true } },
          },
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    const { organizationId, revision, requiresCheckIn, queue } = session;
    const { assignments, branch } = queue.branchService;
    const available = assignments.map(({ providerId }) => providerId);
    const waiting = tokens.filter(({ status }) => status === 'WAITING');
    // Sessions can stay open after midnight, but nobody waits in them.
    const today = session.serviceDate >= serviceDateAt(now, session.timezone);
    const data = tokens
      .filter((token) => today && token.whatsappPhone && !token.whatsappOffAt)
      .flatMap((token) =>
        dueAlerts(
          {
            ...token,
            recorded: token.whatsappMessages.map(({ kind }) => kind),
            ahead: peopleAhead(
              token,
              waiting,
              providersFor(token, available),
              requiresCheckIn,
            ),
          },
          session.status === 'PAUSED',
          branch.organization.settings ?? defaultAlerts,
          now,
        ).map((alert) => ({
          ...alert,
          organizationId,
          tokenId: token.id,
          createdAt: now,
        })),
      );
    if (data.length)
      await this.prisma.whatsappMessage.createMany({
        data,
        skipDuplicates: true,
      });
    // Last, so a failure above is tried again. Another instance may be ahead.
    await this.prisma.queueSession.updateMany({
      where: { id: sessionId, alertsRevision: { lt: revision } },
      data: { alertsRevision: revision },
    });
  }

  /**
   * Marks a message as ours to send, so that no other server sends it too.
   * Returns nothing when there is nothing to send, as in test mode.
   */
  private async claim(message: Pending, now: Date): Promise<Claimed | null> {
    const { id, attempts, token } = message;
    const reason = await this.skipReason(message, now);
    const sender =
      this.config.get('WHATSAPP_MODE', { infer: true }) === 'live'
        ? metaSender(this.config)
        : undefined;
    const content = sender && !reason ? await this.write(message) : null;
    const attempt = attempts + 1;
    const { count } = await this.prisma.whatsappMessage.updateMany({
      where: { id, status: 'PENDING', attempts },
      data: reason
        ? { status: 'SKIPPED', reason }
        : {
            status: sender ? 'SENDING' : 'SENT',
            senderId: sender?.phoneNumberId,
            sentAt: now,
            attempts: attempt,
            nextAttemptAt: null,
          },
    });
    return count && sender && content && token.whatsappPhone
      ? { id, attempt, sender, phone: token.whatsappPhone, content }
      : null;
  }

  // Asks the tracking page, so that both always show the same number.
  private async write({ organizationId, kind, token }: Pending) {
    const credential = trackingCredential(
      this.config.get('PUBLIC_TRACKING_KEYS', { infer: true }),
      token.id,
      token.trackingKeyVersion ?? 0,
    );
    const [{ displayLabel, ahead, organization }, settings] = await Promise.all(
      [
        this.publicQueues.track(`Bearer ${credential}`),
        this.prisma.businessSettings.findUnique({
          where: { organizationId },
          select: { whatsappLanguage: true },
        }),
      ],
    );
    return whatsappMessage(
      kind,
      (settings?.whatsappLanguage ?? 'en') as WhatsappLanguage,
      {
        clinic: organization.name,
        token: displayLabel,
        ahead: ahead === null ? '-' : String(ahead),
      },
      credential,
    );
  }

  private async send(
    { id, attempt, sender, phone, content }: Claimed,
    now: Date,
  ) {
    const answer = await sendToMeta(sender, phone, {
      ...content,
      biz_opaque_callback_data: writeReference(id, attempt),
    });
    const messages = this.prisma.whatsappMessage;
    if (answer.status === 'ACCEPTED') {
      // Meta's first update can be faster than this answer.
      await messages.updateMany({
        where: { id, status: { in: canBecome.SENT } },
        data: { status: 'SENT', providerMessageId: answer.messageId },
      });
      return;
    }
    const sending = { id, status: 'SENDING', attempts: attempt } as const;
    if (answer.status === 'UNKNOWN') {
      // Never repeated, because the patient may have got it. Meta's update
      // corrects the status later.
      await messages.updateMany({
        where: sending,
        data: { status: 'UNCONFIRMED' },
      });
      this.logger.warn(`WhatsApp message ${id}: no answer from Meta`);
      return;
    }
    const nextAttemptAt = retryAt(answer.code, attempt, now);
    const reason = failureReason(answer.code);
    await messages.updateMany({
      where: sending,
      data: nextAttemptAt
        ? { status: 'PENDING', nextAttemptAt }
        : { status: 'FAILED', reason },
    });
    this.logger.warn(`WhatsApp message ${id}, attempt ${attempt}: ${reason}`);
  }

  private async skipReason(
    { organizationId, kind, createdAt, token }: Pending,
    now: Date,
  ) {
    if (token.status !== (kind === 'CALLED' ? 'CALLED' : 'WAITING'))
      return 'NOT_NEEDED';
    if (!token.whatsappPhone || token.whatsappOffAt) return 'TURNED_OFF';
    if (isLate(createdAt, now)) return 'TOO_LATE';
    const stopped = await this.prisma.whatsappStop.findUnique({
      where: { phone: token.whatsappPhone },
    });
    if (stopped) return 'STOPPED';
    return (await this.limitReached(organizationId, now)) ? 'LIMIT' : null;
  }

  private async limitReached(organizationId: string, now: Date) {
    const { timezone, subscription } =
      await this.prisma.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: {
          timezone: true,
          subscription: {
            select: {
              features: {
                where: { feature: 'WHATSAPP' },
                select: { messageLimit: true },
              },
            },
          },
        },
      });
    const month = localDate(now, timezone).slice(0, 7);
    const used = await this.prisma.whatsappMessage.count({
      where: {
        organizationId,
        createdAt: { gte: zonedTime(`${month}-01`, '00:00', timezone) },
        status: { in: ['SENDING', 'SENT', 'DELIVERED', 'READ', 'UNCONFIRMED'] },
      },
    });
    // Tokens that agreed keep their messages after WhatsApp left the plan.
    const limit =
      subscription?.features[0]?.messageLimit ?? whatsappMessageLimit;
    return used >= limit;
  }
}
