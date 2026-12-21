import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { MyQueue, QueueToken } from '@qms/types';
import type { TenantContext } from '../../common/access.js';
import { branchWhere } from '../../common/branch-scope.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import { activeTokenStatuses } from './queue-session.js';
import type { MyTokenActionDto } from './token.dto.js';
import { tokenSelect, tokenView } from './token-lifecycle.js';
import { TokensService } from './tokens.service.js';

const UP_NEXT = 5;

// A provider serves the sessions of queues whose branch and service they are
// assigned to, and only acts on tokens that are theirs.
@Injectable()
export class MyQueueService {
  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    private readonly tokens: TokensService,
  ) {}

  private provider(tenant: TenantContext, userId: string) {
    return this.prisma.serviceProvider.findFirst({
      where: {
        organizationId: tenant.organizationId,
        userId,
        status: 'ACTIVE',
      },
      select: { id: true, displayName: true },
    });
  }

  private async requireProvider(tenant: TenantContext, userId: string) {
    const provider = await this.provider(tenant, userId);
    if (!provider)
      throw new NotFoundException(
        'Your account is not linked to a provider profile',
      );
    return provider;
  }

  async view(tenant: TenantContext, userId: string): Promise<MyQueue> {
    const { organizationId } = tenant;
    const provider = await this.provider(tenant, userId);
    if (!provider) return { provider: null, busyElsewhere: null, sessions: [] };
    const assignments = await this.prisma.providerAssignment.findMany({
      where: {
        organizationId,
        providerId: provider.id,
        status: 'ACTIVE',
        ...branchWhere(tenant),
      },
      select: { branchId: true, serviceId: true },
    });
    const sessions = assignments.length
      ? await this.prisma.queueSession.findMany({
          where: {
            organizationId,
            status: { in: ['OPEN', 'PAUSED'] },
            OR: assignments,
          },
          orderBy: { openedAt: 'asc' },
          include: {
            queue: {
              select: {
                name: true,
                branchService: {
                  select: {
                    branch: { select: { name: true } },
                    service: { select: { name: true } },
                  },
                },
              },
            },
          },
        })
      : [];
    const mine = await this.prisma.token.findMany({
      where: {
        organizationId,
        providerId: provider.id,
        status: { in: [...activeTokenStatuses] },
      },
      select: {
        ...tokenSelect,
        session: { select: { queue: { select: { name: true } } } },
      },
    });
    const views = await Promise.all(
      sessions.map(async (session) => {
        const where = {
          organizationId,
          sessionId: session.id,
          status: 'WAITING' as const,
          OR: [{ providerId: provider.id }, { providerId: null }],
          ...(session.requiresCheckIn ? { checkedInAt: { not: null } } : {}),
        };
        const [waiting, upNext] = await Promise.all([
          this.prisma.token.count({ where }),
          this.prisma.token.findMany({
            where,
            orderBy: [{ waitingSince: 'asc' }, { number: 'asc' }],
            take: UP_NEXT,
            select: tokenSelect,
          }),
        ]);
        const current = mine.find((token) => token.sessionId === session.id);
        return {
          id: session.id,
          queueName: session.queue.name,
          branchName: session.queue.branchService.branch.name,
          serviceName: session.queue.branchService.service.name,
          status: session.status,
          revision: session.revision,
          requiresCheckIn: session.requiresCheckIn,
          waiting,
          current: current ? tokenView(current) : null,
          upNext: upNext.map(tokenView),
        };
      }),
    );
    const elsewhere = mine.find(
      (token) => !sessions.some((session) => session.id === token.sessionId),
    );
    return {
      provider,
      busyElsewhere: elsewhere
        ? {
            displayLabel: elsewhere.displayLabel,
            queueName: elsewhere.session.queue.name,
          }
        : null,
      sessions: views,
    };
  }

  async callNext(
    tenant: TenantContext,
    userId: string,
    sessionId: string,
    revision: number,
  ) {
    const provider = await this.requireProvider(tenant, userId);
    return this.tokens.callNext(userId, tenant, sessionId, {
      providerId: provider.id,
      revision,
    });
  }

  async change(
    tenant: TenantContext,
    userId: string,
    sessionId: string,
    tokenId: string,
    input: MyTokenActionDto,
  ): Promise<QueueToken> {
    const provider = await this.requireProvider(tenant, userId);
    const token = await this.prisma.token.findUnique({
      where: { organizationId: tenant.organizationId, sessionId, id: tokenId },
      select: { providerId: true },
    });
    if (!token) throw new NotFoundException('Token not found in this session');
    if (token.providerId !== provider.id)
      throw new ConflictException('This token is not assigned to you');
    return this.tokens.change(userId, tenant, sessionId, tokenId, input);
  }
}
