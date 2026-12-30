import { createHash, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  GoneException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma, RecordStatus } from '@qms/database';
import type { QueueCallNextResult, QueueTokenDetail } from '@qms/types';
import {
  queueMaxTokenCapacity,
  whatsappNumber,
  whatsappPhoneHint,
} from '@qms/validation';
import type { TenantContext } from '../../common/access.js';
import {
  type BranchScope,
  branchWhere,
  canSeeBranch,
} from '../../common/branch-scope.js';
import { hasPrismaCode } from '../../common/prisma-error.js';
import type { Environment } from '../../config/environment.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import { whatsappSender } from '../notifications/whatsapp.js';
import { requireFeature } from '../subscriptions/plan.js';
import {
  activeTokenStatuses,
  lockSession,
  onlineQuotaTokens,
  requireActiveOffering,
  sessionView,
} from './queue-session.js';
import type {
  CallNextDto,
  IssueWalkInDto,
  ListQueueTokensDto,
  QueueTokenActionDto,
  SearchTokensDto,
} from './token.dto.js';
import {
  nextWaitingTime,
  requireBookableSession,
  requireEligibleProvider,
  tokenSelect,
  tokenTransitions,
  tokenView,
} from './token-lifecycle.js';
import { newTracking } from './tracking.js';

@Injectable()
export class TokensService {
  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  async list(
    tenant: TenantContext,
    sessionId: string,
    query: ListQueueTokensDto,
  ) {
    const { organizationId } = tenant;
    const { page, limit, status, providerId } = query;
    const sortOrder =
      query.sortOrder ?? (status === 'WAITING' ? 'asc' : 'desc');
    const where = { organizationId, sessionId, status, providerId };
    const orderBy: Prisma.TokenOrderByWithRelationInput[] =
      status === 'WAITING'
        ? [{ waitingSince: sortOrder }, { number: sortOrder }]
        : [{ number: sortOrder }];
    const [session, tokens, total] = await this.prisma.$transaction(
      [
        this.prisma.queueSession.findUnique({
          where: { organizationId, id: sessionId, ...branchWhere(tenant) },
          select: { id: true },
        }),
        this.prisma.token.findMany({
          where,
          orderBy,
          skip: (page - 1) * limit,
          take: limit,
          select: tokenSelect,
        }),
        this.prisma.token.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    if (!session) throw new NotFoundException('Queue session not found');
    return { items: tokens.map(tokenView), total, page, limit };
  }

  async search(tenant: TenantContext, query: SearchTokensDto) {
    const { organizationId } = tenant;
    const { q, from, to, page, limit } = query;
    const digits = q.replace(/\D/g, '');
    const where: Prisma.TokenWhereInput = {
      organizationId,
      ...branchWhere(tenant),
      OR: [
        { customerName: { contains: q, mode: 'insensitive' } },
        { displayLabel: { contains: q, mode: 'insensitive' } },
        // Staff only see the last 4 digits, so a phone matches on those or on
        // a full number; a free substring would let search reveal the rest.
        ...(digits.length === 4 || digits.length >= 10
          ? [{ customerPhone: { endsWith: digits } }]
          : []),
      ],
      ...((from || to) && {
        session: {
          serviceDate: {
            ...(from && { gte: new Date(from) }),
            ...(to && { lte: new Date(to) }),
          },
        },
      }),
    };
    const [tokens, total] = await this.prisma.$transaction(
      [
        this.prisma.token.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
          select: {
            ...tokenSelect,
            session: {
              include: {
                queue: {
                  select: {
                    name: true,
                    branchService: {
                      select: { branch: { select: { name: true } } },
                    },
                  },
                },
              },
            },
          },
        }),
        this.prisma.token.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      items: tokens.map(({ session, ...token }) => ({
        ...tokenView(token),
        queueName: session.queue.name,
        branchName: session.queue.branchService.branch.name,
        session: sessionView(session),
      })),
      total,
      page,
      limit,
    };
  }

  async detail(
    tenant: TenantContext,
    sessionId: string,
    id: string,
  ): Promise<QueueTokenDetail> {
    return this.prisma.$transaction(
      async (tx) => {
        const { organizationId } = tenant;
        const token = await tx.token.findUnique({
          where: { organizationId, sessionId, id, ...branchWhere(tenant) },
          select: tokenSelect,
        });
        if (!token)
          throw new NotFoundException('Token not found in this session');
        const events = await tx.tokenEvent.findMany({
          where: { organizationId, tokenId: id },
          orderBy: { revision: 'asc' },
          select: {
            id: true,
            actorUserId: true,
            actorType: true,
            action: true,
            previousStatus: true,
            nextStatus: true,
            reason: true,
            revision: true,
            createdAt: true,
          },
        });
        return {
          ...tokenView(token),
          events: events.map(({ createdAt, ...event }) => ({
            ...event,
            createdAt: createdAt.toISOString(),
          })),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  async issue(
    actorUserId: string,
    tenant: TenantContext,
    sessionId: string,
    issuanceKey: string,
    input: IssueWalkInDto,
  ) {
    return tokenView(
      await this.issueToken(actorUserId, tenant, sessionId, issuanceKey, input),
    );
  }

  issueToken(
    actorUserId: string | null,
    scope: BranchScope,
    sessionId: string,
    issuanceKey: string,
    input: IssueWalkInDto,
    booking?: { queueId: string; entryChannel?: 'QR' },
  ) {
    const { organizationId } = scope;
    const source = booking ? 'ONLINE_BOOKING' : 'WALK_IN';
    const entryChannel = booking?.entryChannel ?? null;
    const { customerName, customerPhone = null, checkIn = false } = input;
    const providerId = input.providerId?.toLowerCase() ?? null;
    const whatsappPhone = input.whatsapp
      ? whatsappNumber(customerPhone ?? '')
      : null;
    if (input.whatsapp && !whatsappPhone)
      throw new BadRequestException(whatsappPhoneHint);
    const issuanceFingerprint = createHash('sha256')
      .update(
        JSON.stringify([
          ...(booking
            ? [
                source,
                booking.queueId,
                customerName,
                customerPhone,
                providerId,
                entryChannel,
              ]
            : [customerName, customerPhone, checkIn, providerId]),
          ...(whatsappPhone ? ['WHATSAPP'] : []),
        ]),
      )
      .digest('hex');
    return this.prisma.$transaction(async (tx) => {
      if (booking) await this.lockActiveOrganization(tx, organizationId);
      const {
        session,
        queueStatus,
        allowPublicBooking,
        bookingCutoffMinutes,
        onlineBookingQuota,
      } = await this.lockIntakeSession(tx, scope, sessionId);
      const prior = await tx.token.findUnique({
        where: {
          organizationId_sessionId_source_issuanceKey: {
            organizationId,
            sessionId,
            source,
            issuanceKey,
          },
        },
        select: {
          ...tokenSelect,
          issuanceFingerprint: true,
          trackingKeyVersion: true,
          trackingExpiresAt: true,
        },
      });
      if (booking && session.queueId !== booking.queueId)
        throw new ConflictException(
          'Refresh queue availability and review your booking',
        );
      if (prior) {
        if (
          prior.source !== source ||
          prior.issuanceFingerprint !== issuanceFingerprint
        )
          throw new ConflictException(
            'Issuance key was already used with different inputs',
          );
        return prior;
      }
      const plan = await requireFeature(
        tx,
        organizationId,
        ['TOKENS'],
        booking && 'Public booking is unavailable',
      );
      if (booking && !allowPublicBooking)
        throw new ConflictException('Public booking is unavailable');
      // Staff can stop online booking while walk-ins continue, and it is off
      // by default on a day marked closed.
      if (booking && !session.onlineBooking)
        throw new ConflictException(
          'Online booking is paused right now. Please check back later.',
        );
      // The session row is locked, so concurrent bookings count in turn.
      if (
        booking &&
        onlineBookingQuota !== null &&
        (await tx.token.count({
          where: { organizationId, sessionId, ...onlineQuotaTokens },
        })) >= onlineBookingQuota
      )
        throw new ConflictException(
          'Online slots are full for this session. You can still visit the reception.',
        );
      if (booking)
        await requireBookableSession(
          tx,
          session,
          customerPhone,
          bookingCutoffMinutes,
        );
      const number = session.nextTokenNumber;
      if (number > (session.maxTokens ?? queueMaxTokenCapacity))
        throw new ConflictException('Session token capacity has been reached');
      await this.requireIntake(tx, session, queueStatus);
      if (providerId) await requireEligibleProvider(tx, session, providerId);

      const waitingSince = await nextWaitingTime(tx, organizationId, sessionId);
      const now = new Date();
      const id = randomUUID();
      // The clinic may have lost WhatsApp since the form was opened. The token
      // matters more, so it is given without messages.
      const agreed =
        whatsappPhone !== null && whatsappSender(this.config, plan) !== null;
      const token = await tx.token.create({
        data: {
          id,
          organizationId,
          sessionId,
          branchId: session.branchId,
          serviceId: session.serviceId,
          customerName,
          source,
          entryChannel,
          ...((booking || agreed) &&
            newTracking(
              this.config.get('PUBLIC_TRACKING_KEYS', { infer: true }),
              id,
              now,
            )),
          customerPhone,
          ...(agreed && { whatsappPhone, whatsappAgreedAt: now }),
          providerId,
          checkedInAt: checkIn ? now : null,
          number,
          waitingSince,
          displayLabel: `${session.tokenPrefix}${session.ordinal}-${String(number).padStart(3, '0')}`,
          issuanceKey,
          issuanceFingerprint,
          createdAt: now,
        },
        select: {
          ...tokenSelect,
          trackingKeyVersion: true,
          trackingExpiresAt: true,
        },
      });
      const { revision } = await tx.queueSession.update({
        where: { organizationId, id: sessionId },
        data: {
          nextTokenNumber: { increment: 1 },
          revision: { increment: checkIn ? 2 : 1 },
        },
        select: { revision: true },
      });
      const event = {
        organizationId,
        actorUserId,
        actorType: booking ? 'CUSTOMER' : 'STAFF',
        tokenId: token.id,
        createdAt: now,
        nextStatus: 'WAITING',
      } as const;
      await tx.tokenEvent.create({
        data: {
          ...event,
          action: 'ISSUED',
          revision: checkIn ? revision - 1 : revision,
        },
      });
      if (checkIn)
        await tx.tokenEvent.create({
          data: {
            ...event,
            action: 'CHECKED_IN',
            previousStatus: 'WAITING',
            revision,
          },
        });
      return token;
    });
  }

  async callNext(
    actorUserId: string,
    tenant: TenantContext,
    sessionId: string,
    input: CallNextDto,
  ): Promise<QueueCallNextResult> {
    const { organizationId } = tenant;
    const providerId = input.providerId.toLowerCase();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const { session, queueStatus } = await this.lockIntakeSession(
          tx,
          tenant,
          sessionId,
        );
        if (input.revision !== session.revision)
          throw new ConflictException(
            'Session changed. Refresh the queue before calling next',
          );
        await this.requireIntake(tx, session, queueStatus);
        await requireEligibleProvider(tx, session, providerId);
        const serving = await tx.token.findFirst({
          where: {
            organizationId,
            providerId,
            status: { in: [...activeTokenStatuses] },
          },
          select: {
            displayLabel: true,
            sessionId: true,
            session: {
              select: {
                queue: {
                  select: {
                    name: true,
                    branchService: { select: { branchId: true } },
                  },
                },
              },
            },
          },
        });
        // Name who is busy and where, so the desk knows what to close.
        if (serving) {
          const { displayName } = await tx.serviceProvider.findUniqueOrThrow({
            where: { id: providerId },
            select: { displayName: true },
          });
          throw new ConflictException(
            serving.sessionId === sessionId
              ? `${displayName} is still serving ${serving.displayLabel}. Complete it first.`
              : canSeeBranch(
                    tenant,
                    serving.session.queue.branchService.branchId,
                  )
                ? `${displayName} is serving ${serving.displayLabel} in ${serving.session.queue.name}. Complete it there first.`
                : `${displayName} is serving a token at another branch. That visit must end first.`,
          );
        }
        const next = await tx.token.findFirst({
          where: {
            organizationId,
            sessionId,
            status: 'WAITING',
            OR: [{ providerId }, { providerId: null }],
            ...(session.requiresCheckIn ? { checkedInAt: { not: null } } : {}),
          },
          orderBy: [{ waitingSince: 'asc' }, { number: 'asc' }],
          select: { id: true },
        });
        if (!next) return { token: null, revision: session.revision };
        const now = new Date();
        const token = await tx.token.update({
          where: { organizationId, sessionId, id: next.id },
          data: { status: 'CALLED', providerId, calledAt: now },
          select: tokenSelect,
        });
        const { revision } = await tx.queueSession.update({
          where: { organizationId, id: sessionId },
          data: { revision: { increment: 1 } },
          select: { revision: true },
        });
        await tx.tokenEvent.create({
          data: {
            organizationId,
            actorUserId,
            tokenId: token.id,
            action: 'CALLED',
            previousStatus: 'WAITING',
            nextStatus: 'CALLED',
            revision,
            createdAt: now,
          },
        });
        return { token: tokenView(token), revision };
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2002'))
        throw new ConflictException('Provider already has an active token');
      throw error;
    }
  }

  change(
    actorUserId: string | null,
    scope: BranchScope,
    sessionId: string,
    id: string,
    input: QueueTokenActionDto,
    requiredProviderId?: string,
  ) {
    const { organizationId } = scope;
    const { action, reason } = input;
    if ((action === 'ASSIGN') !== (input.providerId !== undefined)) {
      throw new BadRequestException(
        'Provide providerId only for ASSIGN, or null to clear it',
      );
    }
    if (
      (action === 'CANCEL' || action === 'NO_SHOW') !==
      (reason !== undefined)
    ) {
      throw new BadRequestException('Provide a reason for CANCEL or NO_SHOW');
    }
    const providerId = input.providerId?.toLowerCase() ?? null;
    return this.prisma.$transaction(async (tx) => {
      if (actorUserId === null)
        await this.lockActiveOrganization(tx, organizationId);
      const session = await lockSession(tx, scope, sessionId);
      const key = { organizationId, sessionId, id };
      const prior = await tx.token.findUnique({
        where: key,
        select: { ...tokenSelect, trackingExpiresAt: true },
      });
      if (!prior)
        throw new NotFoundException('Token not found in this session');
      if (
        requiredProviderId !== undefined &&
        prior.providerId !== requiredProviderId
      )
        throw new ConflictException('This token is not assigned to you');
      if (actorUserId === null) {
        if (!prior.trackingExpiresAt || prior.trackingExpiresAt <= new Date())
          throw new GoneException('Tracking link has expired');
        if (action !== 'CANCEL' || prior.status !== 'WAITING')
          throw new ConflictException('Only waiting tokens can be cancelled');
      }
      const transition = tokenTransitions[action];
      if (
        session.status === 'CLOSED' ||
        !transition.from.includes(prior.status)
      ) {
        throw new ConflictException(
          'Action is unavailable in the current token or session state',
        );
      }
      if (action === 'CHECK_IN' && prior.checkedInAt) return tokenView(prior);

      const now = new Date();
      const data: Prisma.TokenUncheckedUpdateInput = { status: transition.to };
      switch (action) {
        case 'CHECK_IN':
          data.checkedInAt = now;
          break;
        case 'ASSIGN':
          if (providerId) {
            await requireActiveOffering(tx, session);
            await requireEligibleProvider(tx, session, providerId);
          }
          if (prior.providerId === providerId) return tokenView(prior);
          data.providerId = providerId;
          break;
        case 'START':
          data.startedAt = now;
          break;
        case 'REQUEUE':
          data.waitingSince = await nextWaitingTime(
            tx,
            organizationId,
            sessionId,
          );
          data.calledAt = null;
          break;
        case 'COMPLETE':
        case 'CANCEL':
        case 'NO_SHOW':
          data.resolvedAt = now;
          break;
      }
      const token = await tx.token.update({
        where: key,
        data,
        select: tokenSelect,
      });
      const { revision } = await tx.queueSession.update({
        where: { organizationId, id: sessionId },
        data: { revision: { increment: 1 } },
        select: { revision: true },
      });
      await tx.tokenEvent.create({
        data: {
          organizationId,
          actorUserId,
          actorType: actorUserId === null ? 'CUSTOMER' : 'STAFF',
          tokenId: id,
          action: transition.event,
          previousStatus: prior.status,
          nextStatus: token.status,
          reason,
          revision,
          createdAt: now,
        },
      });
      return tokenView(token);
    });
  }

  private async lockActiveOrganization(
    tx: Prisma.TransactionClient,
    organizationId: string,
  ) {
    const active = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM organizations WHERE id = ${organizationId}::uuid AND status = 'ACTIVE'
      FOR SHARE
    `;
    if (!active.length)
      throw new NotFoundException('Organization is unavailable');
  }

  private async lockIntakeSession(
    tx: Prisma.TransactionClient,
    scope: BranchScope,
    sessionId: string,
  ) {
    const { organizationId } = scope;
    const [queue] = await tx.$queryRaw<
      {
        status: RecordStatus;
        allowPublicBooking: boolean;
        onlineBookingCutoffMinutes: number;
        onlineBookingQuota: number | null;
      }[]
    >`
      SELECT q.status, q.allow_public_booking AS "allowPublicBooking",
        q.online_booking_cutoff_minutes AS "onlineBookingCutoffMinutes",
        q.online_booking_quota AS "onlineBookingQuota"
      FROM queue_sessions s
      JOIN queues q ON q.organization_id = s.organization_id AND q.id = s.queue_id
      WHERE s.organization_id = ${organizationId}::uuid AND s.id = ${sessionId}::uuid
      FOR SHARE OF q
    `;
    if (!queue) throw new NotFoundException('Queue session not found');
    const session = await lockSession(tx, scope, sessionId);
    return {
      session,
      queueStatus: queue.status,
      allowPublicBooking: queue.allowPublicBooking,
      bookingCutoffMinutes: queue.onlineBookingCutoffMinutes,
      onlineBookingQuota: queue.onlineBookingQuota,
    };
  }

  private async requireIntake(
    tx: Prisma.TransactionClient,
    session: Awaited<ReturnType<typeof lockSession>>,
    queueStatus: RecordStatus,
  ) {
    if (session.status !== 'OPEN')
      throw new ConflictException('Queue session is not open');
    if (queueStatus !== 'ACTIVE')
      throw new ConflictException('Queue is inactive');
    await requireActiveOffering(tx, session);
  }
}
