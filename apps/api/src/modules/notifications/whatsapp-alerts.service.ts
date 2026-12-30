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
import { serviceDateAt } from '../queues/queue-session.js';
import { defaultAlerts, dueAlerts, isLate } from './whatsapp.js';

const tickMs = 3000;
const batchSize = 50;

const pendingSelect = {
  id: true,
  organizationId: true,
  kind: true,
  createdAt: true,
  token: { select: { status: true, whatsappPhone: true, whatsappOffAt: true } },
} satisfies Prisma.WhatsappMessageSelect;
type Pending = Prisma.WhatsappMessageGetPayload<{
  select: typeof pendingSelect;
}>;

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
      const pending = await this.prisma.whatsappMessage.findMany({
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'asc' },
        take: batchSize,
        select: pendingSelect,
      });
      for (const message of pending)
        await this.attempt(`message ${message.id}`, () =>
          this.send(message, now),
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

  private async send(message: Pending, now: Date) {
    const reason = await this.skipReason(message, now);
    // ponytail: test mode has nothing to send. Real sending goes here, and
    // claims the message as SENDING before it contacts Meta.
    await this.prisma.whatsappMessage.updateMany({
      where: { id: message.id, status: 'PENDING' },
      data: reason
        ? { status: 'SKIPPED', reason }
        : { status: 'SENT', sentAt: now, attempts: { increment: 1 } },
    });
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
