import { createHash, createHmac } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  GoneException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@qms/database';
import { queueMaxTokenCapacity } from '@qms/validation';
import type { Environment } from '../../config/environment.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import type { OpeningSlot } from '@qms/types';
import { canStart, planAt, planSource } from '../subscriptions/plan.js';
import {
  bookingClosesAt,
  nextOpening,
  upcomingSpecialDays,
} from './opening-hours.js';
import type { PublicBookingDto } from './public-queue.controller.js';
import {
  onlineQuotaTokens,
  publicQueues,
  schedulesFor,
} from './queue-session.js';
import { isPastServiceDate } from './token-lifecycle.js';
import { TokensService } from './tokens.service.js';

const branchSelect = {
  id: true,
  name: true,
  slug: true,
  addressLine1: true,
  addressLine2: true,
  city: true,
  state: true,
  postalCode: true,
  country: true,
  timezone: true,
} satisfies Prisma.BranchSelect;
const serviceSelect = { id: true, name: true } satisfies Prisma.ServiceSelect;
const trackingLifetimeMs = 48 * 60 * 60 * 1000;

function hashCredential(credential: string) {
  return createHash('sha256').update(credential).digest('hex');
}

@Injectable()
export class PublicQueueService {
  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    private readonly config: ConfigService<Environment, true>,
    private readonly tokens: TokensService,
  ) {}

  async listing(slug: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const organization = await tx.organization.findUnique({
          where: { slug, status: 'ACTIVE' },
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
            brandColor: true,
            settings: {
              select: {
                customerLabel: true,
                serviceLabel: true,
                providerLabel: true,
              },
            },
            ...planSource,
          },
        });
        if (!organization)
          throw new NotFoundException('Public booking is unavailable');
        const {
          id: organizationId,
          timezone,
          subscription,
          ...branding
        } = organization;
        if (!canStart(planAt({ timezone, subscription }), 'TOKENS'))
          return { organization: branding, offerings: [] };
        const queues = await tx.queue.findMany({
          where: { organizationId, ...publicQueues },
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            name: true,
            autoSchedule: true,
            weeklyHours: true,
            onlineBookingCutoffMinutes: true,
            onlineBookingQuota: true,
            branchService: {
              select: {
                branch: { select: branchSelect },
                service: { select: serviceSelect },
                assignments: {
                  where: { status: 'ACTIVE', provider: { status: 'ACTIVE' } },
                  orderBy: [
                    { provider: { displayName: 'asc' } },
                    { providerId: 'asc' },
                  ],
                  select: {
                    provider: { select: { id: true, displayName: true } },
                  },
                },
              },
            },
            sessions: {
              where: { status: { in: ['OPEN', 'PAUSED'] } },
              take: 1,
              select: {
                id: true,
                status: true,
                nextTokenNumber: true,
                maxTokens: true,
                serviceDate: true,
                timezone: true,
                scheduledEnd: true,
                onlineBooking: true,
                onlineBookingMessage: true,
                _count: { select: { tokens: { where: onlineQuotaTokens } } },
              },
            },
          },
        });
        // No bookable queues still returns the branding, so the page shows the business.
        if (!queues.length) return { organization: branding, offerings: [] };
        const scheduled = queues.filter(({ autoSchedule }) => autoSchedule);
        const now = new Date();
        const schedules = await schedulesFor(
          tx,
          [organizationId],
          scheduled.map(({ id, weeklyHours, branchService }) => ({
            id,
            weeklyHours,
            timezone: branchService.branch.timezone,
          })),
          now,
        );
        return {
          organization: branding,
          offerings: queues.map(
            ({
              id,
              name,
              weeklyHours,
              onlineBookingCutoffMinutes,
              onlineBookingQuota,
              branchService,
              sessions: [session],
            }) => {
              const { assignments, ...offering } = branchService;
              const schedule = schedules.get(id);
              const closesAt = bookingClosesAt(
                session?.scheduledEnd ?? null,
                onlineBookingCutoffMinutes,
              );
              const availability =
                !session ||
                isPastServiceDate(session.serviceDate, session.timezone) ||
                (closesAt && closesAt <= now)
                  ? 'CLOSED'
                  : !assignments.length
                    ? 'UNAVAILABLE'
                    : session.status === 'PAUSED'
                      ? 'PAUSED'
                      : session.nextTokenNumber >
                          (session.maxTokens ?? queueMaxTokenCapacity)
                        ? 'FULL'
                        : !session.onlineBooking
                          ? 'ONLINE_OFF'
                          : onlineBookingQuota !== null &&
                              session._count.tokens >= onlineBookingQuota
                            ? 'ONLINE_FULL'
                            : 'OPEN';
              return {
                id,
                name,
                ...offering,
                availability,
                onlineBookingMessage:
                  (session?.onlineBooking === false &&
                    session.onlineBookingMessage) ||
                  null,
                sessionId: session?.id ?? null,
                schedule: schedule
                  ? {
                      weeklyHours: weeklyHours as OpeningSlot[][],
                      opensAt:
                        nextOpening(now, schedule)?.toISOString() ?? null,
                      specialDays: upcomingSpecialDays(now, schedule),
                    }
                  : null,
                providers: assignments.map(({ provider }) => provider),
              };
            },
          ),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  async book(slug: string, key: string, input: PublicBookingDto) {
    const organization = await this.prisma.organization.findUnique({
      where: { slug, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!organization)
      throw new NotFoundException('Public booking is unavailable');
    const keys = this.config.get('PUBLIC_TRACKING_KEYS', { infer: true });
    if (!keys)
      throw new ServiceUnavailableException(
        'Online booking is temporarily unavailable',
      );
    const version = Math.max(...Object.keys(keys).map(Number));
    const { queueId, sessionId, entryChannel, ...customer } = input;
    let token;
    try {
      token = await this.tokens.issueToken(
        null,
        { organizationId: organization.id },
        sessionId.toLowerCase(),
        key,
        customer,
        {
          queueId: queueId.toLowerCase(),
          entryChannel,
          trackingFields: (id, now) => ({
            trackingKeyVersion: version,
            trackingKeyHash: hashCredential(this.credential(id, version)),
            trackingExpiresAt: new Date(now.getTime() + trackingLifetimeMs),
          }),
        },
      );
    } catch (error) {
      if (error instanceof NotFoundException)
        throw new ConflictException(
          'Refresh queue availability and review your booking',
        );
      throw error;
    }
    const { trackingKeyVersion, trackingExpiresAt } = token;
    if (
      !trackingKeyVersion ||
      !trackingExpiresAt ||
      trackingExpiresAt <= new Date()
    )
      throw new GoneException('Tracking link has expired');
    return {
      displayLabel: token.displayLabel,
      trackingCredential: this.credential(token.id, trackingKeyVersion),
      trackingExpiresAt: trackingExpiresAt.toISOString(),
    };
  }

  track(authorization?: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const token = await this.resolveTracking(tx, authorization);
        const { session } = token;
        const {
          branch,
          service: { defaultDurationMinutes, ...service },
          providers,
        } = token;
        const eligibleProviders = token.providerId
          ? providers.filter((id) => id === token.providerId)
          : providers;
        const positionAvailable =
          token.status === 'WAITING' &&
          session.status !== 'CLOSED' &&
          eligibleProviders.length > 0;
        // Before check-in, everyone already checked in will be ahead of this token.
        const awaitingCheckIn =
          session.requiresCheckIn && token.checkedInAt === null;
        const ahead = positionAvailable
          ? await tx.token.count({
              where: {
                organizationId: token.organizationId,
                sessionId: session.id,
                status: 'WAITING',
                ...(session.requiresCheckIn
                  ? { checkedInAt: { not: null } }
                  : {}),
                AND: [
                  {
                    OR: [
                      { providerId: { in: eligibleProviders } },
                      { providerId: null },
                    ],
                  },
                  awaitingCheckIn
                    ? {}
                    : {
                        OR: [
                          { waitingSince: { lt: token.waitingSince } },
                          {
                            waitingSince: token.waitingSince,
                            number: { lt: token.number },
                          },
                        ],
                      },
                ],
              },
            })
          : null;
        return {
          displayLabel: token.displayLabel,
          status: token.status,
          checkedIn: token.checkedInAt !== null,
          requiresCheckIn: session.requiresCheckIn,
          sessionId: session.id,
          sessionStatus: session.status,
          revision: session.revision,
          ahead,
          // ponytail: flat service duration; switch to measured service times once history exists.
          estimatedWaitMinutes:
            ahead === null
              ? null
              : Math.ceil(
                  (ahead * defaultDurationMinutes) / eligibleProviders.length,
                ),
          branch,
          service,
          providerLabel: token.providerAssignment?.provider.displayName ?? null,
          organization: token.organization,
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  async cancel(authorization?: string) {
    const token = await this.prisma.$transaction((tx) =>
      this.resolveTracking(tx, authorization),
    );
    await this.tokens.change(null, token, token.session.id, token.id, {
      action: 'CANCEL',
      reason: 'CUSTOMER_REQUEST',
    });
    return this.track(authorization);
  }

  private credential(id: string, version: number) {
    const secret = this.config.get('PUBLIC_TRACKING_KEYS', { infer: true })?.[
      String(version)
    ];
    if (!secret)
      throw new ServiceUnavailableException(
        'Tracking is temporarily unavailable',
      );
    return createHmac('sha256', secret)
      .update(`qms:tracking:${version}:${id}`)
      .digest('base64url');
  }

  private async resolveTracking(
    tx: Prisma.TransactionClient,
    authorization?: string,
  ) {
    const credential = authorization?.match(
      /^Bearer ([A-Za-z0-9_-]{43})$/i,
    )?.[1];
    if (!credential) throw new NotFoundException('Tracking link not found');
    const token = await tx.token.findUnique({
      where: { trackingKeyHash: hashCredential(credential) },
      select: {
        id: true,
        organizationId: true,
        trackingExpiresAt: true,
        displayLabel: true,
        status: true,
        checkedInAt: true,
        waitingSince: true,
        number: true,
        providerId: true,
        providerAssignment: {
          select: { provider: { select: { displayName: true } } },
        },
        session: {
          select: {
            id: true,
            status: true,
            revision: true,
            requiresCheckIn: true,
            queue: {
              select: {
                branchService: {
                  select: {
                    branch: {
                      select: {
                        ...branchSelect,
                        organization: {
                          select: {
                            status: true,
                            name: true,
                            slug: true,
                            logoUrl: true,
                            brandColor: true,
                          },
                        },
                      },
                    },
                    service: {
                      select: {
                        ...serviceSelect,
                        defaultDurationMinutes: true,
                      },
                    },
                    assignments: {
                      where: {
                        status: 'ACTIVE',
                        provider: { status: 'ACTIVE' },
                      },
                      select: { providerId: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!token) throw new NotFoundException('Tracking link not found');
    const {
      branch: { organization, ...branch },
      service,
      assignments,
    } = token.session.queue.branchService;
    const { status: organizationStatus, ...brand } = organization;
    // 403, not 503: the exception filter hides 5xx messages, and customers need this one.
    if (organizationStatus !== 'ACTIVE')
      throw new ForbiddenException(
        'This business is temporarily unavailable. Please contact them directly.',
      );
    if (!token.trackingExpiresAt || token.trackingExpiresAt <= new Date())
      throw new GoneException('Tracking link has expired');
    return {
      ...token,
      organization: brand,
      branch,
      service,
      providers: assignments.map(({ providerId }) => providerId),
    };
  }
}
