import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { OrganizationRole, RecordStatus } from '@qms/database';
import type { TenantContext } from '../../common/access.js';
import { hasOrganizationPermission } from '../../common/permissions.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';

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

  listActive(userId: string) {
    return this.prisma.membership.findMany({
      where: {
        userId,
        status: 'ACTIVE',
        user: { status: 'ACTIVE' },
        organization: { status: 'ACTIVE' },
      },
      select: {
        role: true,
        organization: {
          select: { id: true, name: true, slug: true, businessCategory: true },
        },
      },
      orderBy: [{ organization: { name: 'asc' } }, { organizationId: 'asc' }],
    });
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
        // Take the tenant's row lock before reading owners so concurrent changes see prior commits.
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
        if (
          !actor ||
          !hasOrganizationPermission(actor.role, 'memberships:manage')
        )
          throw new ForbiddenException();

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
        if (
          !hasOrganizationPermission(actor.role, 'owners:manage') &&
          [member.role, role].some(
            (value) => value === 'OWNER' || value === 'ADMIN',
          )
        )
          throw new ForbiddenException();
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
}
