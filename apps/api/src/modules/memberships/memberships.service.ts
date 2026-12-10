import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { OrganizationRole, Prisma, RecordStatus } from '@qms/database';
import type { SessionMembership } from '@qms/types';
import type { TenantContext } from '../../common/access.js';
import { hasOrganizationPermission } from '../../common/permissions.js';
import { hasPrismaCode } from '../../common/prisma-error.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import type { AddMembershipDto, ListMembershipsDto } from './membership.dto.js';

const memberSelect = {
  id: true,
  organizationId: true,
  role: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      status: true,
    },
  },
} as const;

export function requireRoleManagement(
  actor: OrganizationRole,
  ...roles: OrganizationRole[]
) {
  if (
    !hasOrganizationPermission(actor, 'owners:manage') &&
    roles.some((role) => role === 'OWNER' || role === 'ADMIN')
  ) {
    throw new ForbiddenException();
  }
}

@Injectable()
export class MembershipsService {
  constructor(@Inject(PRISMA) private readonly prisma: DatabaseClient) {}

  findActiveTenant(
    userId: string,
    organizationId: string,
  ): Promise<TenantContext | null> {
    return this.prisma.membership.findFirst({
      where: {
        userId,
        organizationId,
        status: 'ACTIVE',
        user: { status: 'ACTIVE' },
        organization: { status: 'ACTIVE' },
      },
      select: { organizationId: true, role: true },
    });
  }

  // Suspended organizations are listed too, so staff can see why access stopped.
  // Tenant authorization still goes through findActiveTenant.
  listActive(userId: string): Promise<SessionMembership[]> {
    return this.prisma.membership.findMany({
      where: { userId, status: 'ACTIVE', user: { status: 'ACTIVE' } },
      select: {
        role: true,
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            businessCategory: true,
            status: true,
          },
        },
      },
      orderBy: [{ organization: { name: 'asc' } }, { organizationId: 'asc' }],
    });
  }

  async list(
    { organizationId }: TenantContext,
    { page, limit, status, role, sortBy, sortOrder }: ListMembershipsDto,
  ) {
    const where = { organizationId, status, role };
    const orderBy: Prisma.MembershipOrderByWithRelationInput[] =
      sortBy === 'name'
        ? [
            { user: { lastName: sortOrder } },
            { user: { firstName: sortOrder } },
          ]
        : [{ createdAt: sortOrder }];
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.membership.findMany({
          where,
          select: memberSelect,
          orderBy: [...orderBy, { id: sortOrder }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.membership.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items, total, page, limit };
  }

  async add(
    actorId: string,
    { organizationId }: TenantContext,
    { email, role }: AddMembershipDto,
  ) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const actorRole = await this.lockManager(tx, organizationId, actorId);
          requireRoleManagement(actorRole, role);
          const user = await tx.user.findUnique({
            where: { email, status: 'ACTIVE', passwordHash: { not: null } },
            select: { id: true },
          });
          if (!user)
            throw new NotFoundException('Active staff account not found');
          const membership = await tx.membership.create({
            data: { organizationId, userId: user.id, role },
            select: memberSelect,
          });
          await tx.auditLog.create({
            data: {
              organizationId,
              actorUserId: actorId,
              action: 'membership.created',
              entityType: 'Membership',
              entityId: membership.id,
              metadata: { role },
            },
          });
          return membership;
        },
        { isolationLevel: 'ReadCommitted' },
      );
    } catch (error) {
      if (hasPrismaCode(error, 'P2002'))
        throw new ConflictException('This account is already a member');
      throw error;
    }
  }

  async updateAccess(
    actorId: string,
    tenant: TenantContext,
    membershipId: string,
    change: { role?: OrganizationRole; status?: RecordStatus },
  ) {
    const { organizationId } = tenant;
    return this.prisma.$transaction(
      async (tx) => {
        const actorRole = await this.lockManager(tx, organizationId, actorId);

        const member = await tx.membership.findUnique({
          where: { id: membershipId, organizationId },
          select: {
            id: true,
            role: true,
            status: true,
            user: { select: { status: true } },
          },
        });
        if (!member) throw new NotFoundException();
        const role = change.role ?? member.role;
        const status = change.status ?? member.status;
        requireRoleManagement(actorRole, member.role, role);
        if (role === member.role && status === member.status)
          return { id: member.id, organizationId, role, status };

        if (
          member.role === 'OWNER' &&
          member.status === 'ACTIVE' &&
          member.user.status === 'ACTIVE' &&
          (role !== 'OWNER' || status !== 'ACTIVE')
        ) {
          const otherOwners = await tx.membership.count({
            where: {
              organizationId,
              id: { not: membershipId },
              role: 'OWNER',
              status: 'ACTIVE',
              user: { status: 'ACTIVE' },
            },
          });
          if (!otherOwners)
            throw new ConflictException(
              'The organization must have an active owner',
            );
        }

        const updated = await tx.membership.update({
          where: { id: membershipId, organizationId },
          data: { role, status },
          select: {
            id: true,
            organizationId: true,
            role: true,
            status: true,
          },
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId: actorId,
            entityId: membershipId,
            entityType: 'Membership',
            action: 'membership.access_updated',
            metadata: {
              previousRole: member.role,
              previousStatus: member.status,
              role,
              status,
            },
          },
        });
        return updated;
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }

  async lockManager(
    tx: Prisma.TransactionClient,
    organizationId: string,
    actorId: string,
  ) {
    // Serialize membership changes before checking the actor and counting active owners.
    await tx.$queryRaw`SELECT id FROM organizations WHERE id = ${organizationId}::uuid FOR UPDATE`;
    const actor = await tx.membership.findFirst({
      where: {
        organizationId,
        userId: actorId,
        status: 'ACTIVE',
        user: { status: 'ACTIVE' },
        organization: { status: 'ACTIVE' },
      },
      select: { role: true },
    });
    if (!actor || !hasOrganizationPermission(actor.role, 'memberships:manage'))
      throw new ForbiddenException();
    return actor.role;
  }
}
