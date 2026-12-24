import {
  BadRequestException,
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
import { planAt, planSource } from '../subscriptions/plan.js';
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
  branches: { select: { branchId: true } },
} as const;

function memberView<T extends { branches: { branchId: string }[] }>({
  branches,
  ...member
}: T) {
  return { ...member, branchIds: branches.map(({ branchId }) => branchId) };
}

// Owners always cover every branch, receptionists need at least one when
// branches are given, and a member limited to some branches can only hand
// out those branches.
export async function checkBranchGrant(
  tx: Prisma.TransactionClient,
  actor: TenantContext,
  role: OrganizationRole,
  requested: string[] | undefined,
) {
  if (requested === undefined) {
    if (actor.branchIds && role !== 'OWNER')
      throw new BadRequestException('Choose the branches for this member');
    if (role !== 'RECEPTIONIST') return [];
    // With a single branch there is nothing to choose, so it is assigned.
    const branches = await tx.branch.findMany({
      where: { organizationId: actor.organizationId, status: 'ACTIVE' },
      select: { id: true },
      take: 2,
    });
    if (branches.length > 1)
      throw new BadRequestException('Choose at least one branch');
    return branches.map(({ id }) => id);
  }
  const branchIds = [...new Set(requested.map((id) => id.toLowerCase()))];
  if (role === 'OWNER') {
    if (branchIds.length)
      throw new BadRequestException('Owners always have every branch');
    return [];
  }
  if (role === 'RECEPTIONIST' && !branchIds.length)
    throw new BadRequestException('Choose at least one branch');
  if (
    actor.branchIds &&
    (!branchIds.length ||
      branchIds.some((id) => !actor.branchIds?.includes(id)))
  )
    throw new ForbiddenException();
  const found = await tx.branch.count({
    where: { organizationId: actor.organizationId, id: { in: branchIds } },
  });
  if (found !== branchIds.length)
    throw new BadRequestException('Choose branches from this organization');
  return branchIds;
}

export async function writeBranches(
  tx: Prisma.TransactionClient,
  organizationId: string,
  membershipId: string,
  branchIds: string[],
) {
  await tx.membershipBranch.deleteMany({ where: { membershipId } });
  if (branchIds.length)
    await tx.membershipBranch.createMany({
      data: branchIds.map((branchId) => ({
        organizationId,
        membershipId,
        branchId,
      })),
    });
}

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

  async findActiveTenant(
    userId: string,
    organizationId: string,
  ): Promise<TenantContext | null> {
    const membership = await this.prisma.membership.findFirst({
      where: {
        userId,
        organizationId,
        status: 'ACTIVE',
        user: { status: 'ACTIVE' },
        organization: { status: 'ACTIVE' },
      },
      select: {
        organizationId: true,
        role: true,
        branches: { select: { branchId: true } },
      },
    });
    if (!membership) return null;
    const { branches, ...tenant } = membership;
    return {
      ...tenant,
      branchIds:
        tenant.role === 'OWNER' || !branches.length
          ? null
          : branches.map(({ branchId }) => branchId),
    };
  }

  // Suspended organizations are listed too, so staff can see why access stopped.
  // Tenant authorization still goes through findActiveTenant.
  async listActive(userId: string): Promise<SessionMembership[]> {
    const memberships = await this.prisma.membership.findMany({
      where: { userId, status: 'ACTIVE', user: { status: 'ACTIVE' } },
      select: {
        role: true,
        branches: { select: { branchId: true } },
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            businessCategory: true,
            status: true,
            ...planSource,
          },
        },
      },
      orderBy: [{ organization: { name: 'asc' } }, { organizationId: 'asc' }],
    });
    // Same rule as findActiveTenant: owners and unlimited members see all.
    return memberships.map(
      ({
        role,
        branches,
        organization: { timezone, subscription, ...organization },
      }) => ({
        role,
        organization,
        allBranches: role === 'OWNER' || !branches.length,
        plan: planAt({ timezone, subscription }),
      }),
    );
  }

  async list(
    { organizationId, branchIds }: TenantContext,
    { page, limit, status, role, sortBy, sortOrder }: ListMembershipsDto,
  ) {
    // A member limited to some branches sees only staff inside those branches.
    const where: Prisma.MembershipWhereInput = {
      organizationId,
      status,
      role,
      ...(branchIds && {
        branches: { some: {}, every: { branchId: { in: branchIds } } },
      }),
    };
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
    return { items: items.map(memberView), total, page, limit };
  }

  async add(
    actorId: string,
    tenant: TenantContext,
    { email, role, branchIds }: AddMembershipDto,
  ) {
    const { organizationId } = tenant;
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const actorRole = await this.lockManager(tx, organizationId, actorId);
          requireRoleManagement(actorRole, role);
          const branches = await checkBranchGrant(tx, tenant, role, branchIds);
          const user = await tx.user.findUnique({
            where: { email, status: 'ACTIVE', passwordHash: { not: null } },
            select: { id: true },
          });
          if (!user)
            throw new NotFoundException('Active staff account not found');
          const { id } = await tx.membership.create({
            data: { organizationId, userId: user.id, role },
            select: { id: true },
          });
          await writeBranches(tx, organizationId, id, branches);
          const membership = memberView(
            await tx.membership.findUniqueOrThrow({
              where: { id },
              select: memberSelect,
            }),
          );
          await tx.auditLog.create({
            data: {
              organizationId,
              actorUserId: actorId,
              action: 'membership.created',
              entityType: 'Membership',
              entityId: membership.id,
              metadata: { role, branchIds: branches },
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
    change: {
      role?: OrganizationRole;
      status?: RecordStatus;
      branchIds?: string[];
    },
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
            branches: { select: { branchId: true } },
          },
        });
        if (!member) throw new NotFoundException();
        const role = change.role ?? member.role;
        const status = change.status ?? member.status;
        requireRoleManagement(actorRole, member.role, role);
        const previousBranches = member.branches.map(
          ({ branchId }) => branchId,
        );
        // Becoming an owner clears any branch limit.
        const branchIds =
          change.branchIds !== undefined || role === 'OWNER'
            ? await checkBranchGrant(
                tx,
                tenant,
                role,
                role === 'OWNER' ? (change.branchIds ?? []) : change.branchIds,
              )
            : previousBranches;
        // A limited member may not touch someone outside their branches.
        if (
          tenant.branchIds &&
          (!previousBranches.length ||
            previousBranches.some((id) => !tenant.branchIds?.includes(id)))
        )
          throw new ForbiddenException();
        const sameBranches =
          branchIds.length === previousBranches.length &&
          branchIds.every((id) => previousBranches.includes(id));
        if (role === member.role && status === member.status && sameBranches)
          return { id: member.id, organizationId, role, status, branchIds };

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
        if (!sameBranches)
          await writeBranches(tx, organizationId, membershipId, branchIds);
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
              ...(sameBranches
                ? {}
                : { previousBranchIds: previousBranches, branchIds }),
            },
          },
        });
        return { ...updated, branchIds };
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
