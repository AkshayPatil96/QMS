import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@qms/database';
import type { OrganizationSubscription, SubscriptionPayment } from '@qms/types';

import type { TenantContext } from '../../common/access.js';
import type { PageDto } from '../../common/dto.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import { addDays, localDate } from '../queues/opening-hours.js';
import {
  calendarDay,
  checkFeatures,
  monthlyTotal,
  nextPeriod,
  planAt,
} from './plan.js';
import type {
  ListSubscriptionsDto,
  RecordPaymentDto,
  UpdateSubscriptionDto,
  VoidPaymentDto,
} from './subscription.dto.js';

const dueWithinDays = 7;

const source = {
  id: true,
  name: true,
  timezone: true,
  subscription: {
    include: { features: { orderBy: { feature: 'asc' } } },
  },
  _count: { select: { branches: { where: { status: 'ACTIVE' } } } },
} satisfies Prisma.OrganizationSelect;
type Source = Prisma.OrganizationGetPayload<{ select: typeof source }>;

const paymentSelect = {
  id: true,
  amountPaise: true,
  paidOn: true,
  method: true,
  reference: true,
  coversFrom: true,
  coversUntil: true,
  createdAt: true,
  recordedBy: { select: { firstName: true, lastName: true } },
  voidedAt: true,
} satisfies Prisma.SubscriptionPaymentSelect;
type Payment = Prisma.SubscriptionPaymentGetPayload<{
  select: typeof paymentSelect;
}>;

const optionalDay = (date: Date | null | undefined) =>
  date ? calendarDay(date) : null;

// Everything a change can alter except the note, which is free text for
// operators and stays out of the audit log.
function termsOf({ subscription }: Source) {
  return {
    features: (subscription?.features ?? []).map(
      ({ feature, websiteTier, messageLimit, pricePaise, endsOn }) => ({
        feature,
        websiteTier,
        messageLimit,
        pricePaise,
        endsOn: optionalDay(endsOn),
      }),
    ),
    basePricePaise: subscription?.basePricePaise ?? 0,
    includedBranches: subscription?.includedBranches ?? 1,
    extraBranchPricePaise: subscription?.extraBranchPricePaise ?? 0,
    activeUntil: optionalDay(subscription?.activeUntil),
    graceDays: subscription?.graceDays ?? 7,
    pausedAt: subscription?.pausedAt?.toISOString() ?? null,
  };
}

function toView(organization: Source): OrganizationSubscription {
  const now = new Date();
  const plan = planAt(organization, now);
  const terms = {
    ...termsOf(organization),
    activeBranches: organization._count.branches,
  };
  return {
    id: organization.id,
    name: organization.name,
    plan,
    ...terms,
    note: organization.subscription?.note ?? null,
    updatedAt: organization.subscription?.updatedAt.toISOString() ?? null,
    monthlyTotalPaise: monthlyTotal(terms, plan),
    nextPeriod: nextPeriod(
      terms.activeUntil,
      localDate(now, organization.timezone),
    ),
  };
}

const toPayment = (payment: Payment): SubscriptionPayment => ({
  ...payment,
  paidOn: calendarDay(payment.paidOn),
  coversFrom: optionalDay(payment.coversFrom),
  coversUntil: optionalDay(payment.coversUntil),
  createdAt: payment.createdAt.toISOString(),
  voidedAt: payment.voidedAt?.toISOString() ?? null,
});

@Injectable()
export class SubscriptionsService {
  constructor(@Inject(PRISMA) private readonly prisma: DatabaseClient) {}

  async list({ page, limit, due }: ListSubscriptionsDto) {
    // ponytail: counts from the UTC day, so a clinic can join the list a few
    // hours late. Its own state always uses its own timezone.
    const dueBy = new Date(addDays(calendarDay(new Date()), dueWithinDays));
    const where: Prisma.OrganizationWhereInput = due
      ? { status: 'ACTIVE', subscription: { activeUntil: { lte: dueBy } } }
      : {};
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.organization.findMany({
          where,
          select: source,
          orderBy: [
            { subscription: { activeUntil: { sort: 'asc', nulls: 'last' } } },
            { name: 'asc' },
            { id: 'asc' },
          ],
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.organization.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items: items.map(toView), total, page, limit };
  }

  async get(id: string) {
    return toView(await this.find(this.prisma, id));
  }

  /** What a clinic sees of its own plan. The note is for operators only. */
  async getOwn({ organizationId }: TenantContext) {
    // JSON leaves out undefined.
    return { ...(await this.get(organizationId)), note: undefined };
  }

  update(
    actorUserId: string,
    id: string,
    { updatedAt, features, ...terms }: UpdateSubscriptionDto,
  ) {
    checkFeatures(features);
    return this.prisma.$transaction(async (tx) => {
      const before = await this.lock(tx, id);
      if (before.subscription?.updatedAt.getTime() !== updatedAt?.getTime())
        throw new ConflictException(
          'This plan was changed since you opened it. Reload the page and try again.',
        );
      const create = features.map((feature) => ({ ...feature }));
      await tx.subscription.upsert({
        where: { organizationId: id },
        create: { ...terms, organizationId: id, features: { create } },
        update: {
          ...terms,
          updatedAt: new Date(),
          features: { deleteMany: {}, create },
        },
      });
      return this.finish(tx, actorUserId, 'subscription.updated', before);
    });
  }

  setPaused(actorUserId: string, id: string, paused: boolean) {
    return this.prisma.$transaction(async (tx) => {
      const before = await this.lock(tx, id);
      if (!!before.subscription?.pausedAt === paused) return toView(before);
      await this.change(tx, before, { pausedAt: paused ? new Date() : null });
      return this.finish(
        tx,
        actorUserId,
        paused ? 'subscription.paused' : 'subscription.resumed',
        before,
      );
    });
  }

  async listPayments(organizationId: string, { page, limit }: PageDto) {
    await this.find(this.prisma, organizationId);
    const where = { organizationId };
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.subscriptionPayment.findMany({
          where,
          select: paymentSelect,
          orderBy: [{ paidOn: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.subscriptionPayment.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items: items.map(toPayment), total, page, limit };
  }

  recordPayment(
    actorUserId: string,
    organizationId: string,
    input: RecordPaymentDto,
  ) {
    const { coversFrom, coversUntil } = input;
    if (!coversFrom !== !coversUntil)
      throw new BadRequestException(
        'Enter both dates of the period covered, or none for a one-time payment',
      );
    if (coversFrom && coversUntil && coversFrom > coversUntil)
      throw new BadRequestException(
        'The period covered must end on or after the day it starts',
      );
    return this.prisma.$transaction(async (tx) => {
      const before = await this.lock(tx, organizationId);
      const paidUntil = before.subscription?.activeUntil;
      // Never backwards. A plan without an end date gets one from its first
      // payment. A one-time payment leaves the date alone.
      if (coversUntil)
        await this.change(tx, before, {
          activeUntil:
            paidUntil && paidUntil > coversUntil ? paidUntil : coversUntil,
        });
      const payment = await tx.subscriptionPayment.create({
        data: { ...input, organizationId, recordedByUserId: actorUserId },
        select: paymentSelect,
      });
      await this.finish(
        tx,
        actorUserId,
        'subscription.payment_recorded',
        before,
        payment,
      );
      return toPayment(payment);
    });
  }

  voidPayment(
    actorUserId: string,
    organizationId: string,
    paymentId: string,
    { activeUntil }: VoidPaymentDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const before = await this.lock(tx, organizationId);
      const found = await tx.subscriptionPayment.findFirst({
        where: { id: paymentId, organizationId },
        select: { voidedAt: true, coversUntil: true },
      });
      if (!found) throw new NotFoundException('Payment not found');
      if (!found.coversUntil !== (activeUntil === undefined))
        throw new BadRequestException(
          found.coversUntil
            ? 'Confirm the paid-until date without this payment'
            : 'A one-time payment does not change the paid-until date',
        );
      if (found.voidedAt)
        throw new ConflictException('This payment is already voided');
      const payment = await tx.subscriptionPayment.update({
        where: { id: paymentId },
        data: { voidedAt: new Date(), voidedByUserId: actorUserId },
        select: paymentSelect,
      });
      if (activeUntil !== undefined)
        await this.change(tx, before, { activeUntil });
      await this.finish(
        tx,
        actorUserId,
        'subscription.payment_voided',
        before,
        payment,
      );
      return toPayment(payment);
    });
  }

  private async find(client: Pick<DatabaseClient, 'organization'>, id: string) {
    const organization = await client.organization.findUnique({
      where: { id },
      select: source,
    });
    if (!organization) throw new NotFoundException('Organization not found');
    return organization;
  }

  // Changes to one plan run one at a time, so dates never move from a stale value.
  private async lock(tx: Prisma.TransactionClient, id: string) {
    await tx.$queryRaw`SELECT id FROM organizations WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
    return this.find(tx, id);
  }

  private async change(
    tx: Prisma.TransactionClient,
    { id, subscription }: Source,
    data: { activeUntil?: Date | null; pausedAt?: Date | null },
  ) {
    if (!subscription)
      throw new ConflictException('Choose a plan for this organization first');
    await tx.subscription.update({ where: { organizationId: id }, data });
  }

  private async finish(
    tx: Prisma.TransactionClient,
    actorUserId: string,
    action: string,
    before: Source,
    payment?: Payment,
  ) {
    const after = await this.find(tx, before.id);
    await tx.auditLog.create({
      data: {
        actorUserId,
        organizationId: before.id,
        action,
        entityType: payment ? 'SubscriptionPayment' : 'Subscription',
        entityId: payment?.id ?? before.id,
        metadata: {
          before: termsOf(before),
          after: termsOf(after),
          ...(payment && {
            payment: {
              amountPaise: payment.amountPaise,
              method: payment.method,
              paidOn: calendarDay(payment.paidOn),
              coversFrom: optionalDay(payment.coversFrom),
              coversUntil: optionalDay(payment.coversUntil),
            },
          }),
        },
      },
    });
    return toView(after);
  }
}
