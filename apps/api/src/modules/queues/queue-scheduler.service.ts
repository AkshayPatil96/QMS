import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../../config/environment.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import { canStart, planAt, planSource } from '../subscriptions/plan.js';
import { scheduleSteps } from './opening-hours.js';
import { schedulesFor, unresolvedTokenStatuses } from './queue-session.js';
import { QueuesService } from './queues.service.js';

const tickMs = 60_000;

@Injectable()
export class QueueSchedulerService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(QueueSchedulerService.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    private readonly queues: QueuesService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  // Tests call tick() with a chosen time instead of waiting on a timer.
  onApplicationBootstrap() {
    if (this.config.get('NODE_ENV', { infer: true }) === 'test') return;
    this.timer = setInterval(() => void this.tick(), tickMs);
    this.timer.unref();
    void this.tick();
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  // Every step is idempotent and guarded by row locks and unique indexes, so
  // several API instances can run this at once.
  async tick(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      // ponytail: loads every scheduled queue each minute; page through them once there are thousands.
      const queues = await this.prisma.queue.findMany({
        where: {
          autoSchedule: true,
          status: 'ACTIVE',
          branchService: {
            status: 'ACTIVE',
            service: { status: 'ACTIVE' },
            branch: { status: 'ACTIVE', organization: { status: 'ACTIVE' } },
          },
        },
        select: {
          id: true,
          organizationId: true,
          weeklyHours: true,
          branchService: {
            select: {
              branch: {
                select: {
                  timezone: true,
                  organization: { select: planSource },
                },
              },
            },
          },
          sessions: {
            where: { status: { in: ['OPEN', 'PAUSED'] } },
            take: 1,
            select: {
              id: true,
              serviceDate: true,
              openedAt: true,
              scheduledStart: true,
              scheduledEnd: true,
              _count: {
                select: {
                  tokens: {
                    where: { status: { in: [...unresolvedTokenStatuses] } },
                  },
                },
              },
            },
          },
        },
      });
      if (!queues.length) return;
      const schedules = await schedulesFor(
        this.prisma,
        queues.map(({ organizationId }) => organizationId),
        queues.map(({ id, weeklyHours, branchService }) => ({
          id,
          weeklyHours,
          timezone: branchService.branch.timezone,
        })),
        now,
      );
      const opened = await this.prisma.queueSession.findMany({
        where: {
          queueId: { in: queues.map(({ id }) => id) },
          scheduledStart: { gte: new Date(now.getTime() - 86_400_000) },
        },
        select: { queueId: true, scheduledStart: true },
      });
      for (const queue of queues) {
        const schedule = schedules.get(queue.id);
        if (!schedule) continue;
        const [session] = queue.sessions;
        const steps = scheduleSteps(
          now,
          schedule,
          session
            ? { ...session, unresolvedTokens: session._count.tokens }
            : null,
          new Set(
            opened
              .filter(({ queueId }) => queueId === queue.id)
              .map(({ scheduledStart }) => scheduledStart?.getTime() ?? 0),
          ),
        );
        const tenant = { organizationId: queue.organizationId };
        const mayOpen = canStart(
          planAt(queue.branchService.branch.organization, now),
          'TOKENS',
          'APPOINTMENTS',
        );
        try {
          for (const step of steps) {
            if (step.type === 'OPEN') {
              // Not a failure to log each minute; open sessions still close below.
              if (mayOpen)
                await this.queues.openSession(
                  null,
                  tenant,
                  queue.id,
                  step.slot,
                );
            } else if (session)
              await this.queues.changeSession(
                null,
                tenant,
                session.id,
                step.type,
              );
          }
        } catch (error) {
          // Another instance or a staff action got there first; the next tick re-reads.
          this.logger.warn(
            `Schedule step skipped for queue ${queue.id}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    } catch (error) {
      this.logger.error('Queue schedule check failed', error);
    } finally {
      this.running = false;
    }
  }
}
