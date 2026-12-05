import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { RecordStatus } from '@qms/database';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import { StaffCredentialSetupService } from '../auth/staff-credential-setup.service.js';
import type {
  CreateOrganizationDto,
  ListOrganizationsDto,
} from './onboarding.dto.js';

@Injectable()
export class OrganizationsService {
  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    private readonly setup: StaffCredentialSetupService,
  ) {}

  async create(actorUserId: string, input: CreateOrganizationDto) {
    const {
      owner: ownerInput,
      branch: branchInput,
      ...organizationInput
    } = input;
    const ownerSelect = { id: true, status: true, passwordHash: true } as const;

    try {
      return await this.prisma.$transaction(async (tx) => {
        let owner = await tx.user.findUnique({
          where: { email: ownerInput.email },
          select: ownerSelect,
        });
        const isNewOwner = !owner;
        if (!owner) {
          if (!ownerInput.firstName || !ownerInput.lastName) {
            throw new BadRequestException(
              'First and last name are required for a new owner',
            );
          }
          owner = await tx.user.create({
            data: {
              email: ownerInput.email,
              firstName: ownerInput.firstName,
              lastName: ownerInput.lastName,
              status: 'INACTIVE',
            },
            select: ownerSelect,
          });
        } else if (owner.status === 'INACTIVE' && owner.passwordHash !== null) {
          throw new ConflictException('The existing owner account is inactive');
        }

        const organization = await tx.organization.create({
          data: {
            ...organizationInput,
            timezone: organizationInput.timezone ?? undefined,
          },
        });
        const organizationId = organization.id;
        const membership = await tx.membership.create({
          data: { organizationId, userId: owner.id, role: 'OWNER' },
          select: { id: true },
        });
        const branch = await tx.branch.create({
          data: {
            ...branchInput,
            organizationId,
            country: branchInput.country ?? undefined,
            timezone: branchInput.timezone ?? organization.timezone,
          },
        });
        const settings = await tx.businessSettings.create({
          data: { organizationId },
        });
        const ownerSetup = isNewOwner
          ? await this.setup.issue(tx, owner.id)
          : null;
        await tx.auditLog.create({
          data: {
            actorUserId,
            organizationId,
            action: 'organization.created',
            entityType: 'Organization',
            entityId: organizationId,
          },
        });

        return {
          organization,
          branch,
          settings,
          owner: {
            userId: owner.id,
            email: ownerInput.email,
            membershipId: membership.id,
            setupRequired: owner.passwordHash === null,
          },
          ownerSetup,
        };
      });
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An organization slug or owner account conflicts with an existing record',
        );
      }
      throw error;
    }
  }

  async list({ page, limit, status }: ListOrganizationsDto) {
    const where = { status };
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.organization.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.organization.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items, total, page, limit };
  }

  async get(id: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        branches: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 1 },
        settings: true,
        memberships: {
          where: { role: 'OWNER', status: 'ACTIVE' },
          select: {
            id: true,
            user: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                status: true,
              },
            },
          },
        },
      },
    });
    if (!organization) throw new NotFoundException('Organization not found');
    return organization;
  }

  setStatus(actorUserId: string, id: string, status: RecordStatus) {
    return this.prisma.$transaction(async (tx) => {
      const [updated] = await tx.organization.updateManyAndReturn({
        where: { id, status: { not: status } },
        data: { status },
      });
      if (!updated) {
        const current = await tx.organization.findUnique({ where: { id } });
        if (!current) throw new NotFoundException('Organization not found');
        return current;
      }
      await tx.auditLog.create({
        data: {
          organizationId: id,
          actorUserId,
          action: 'organization.status_changed',
          entityType: 'Organization',
          entityId: id,
          metadata: { status },
        },
      });
      return updated;
    });
  }

  reissueOwnerSetup(
    actorUserId: string,
    organizationId: string,
    membershipId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM organizations WHERE id = ${organizationId}::uuid FOR UPDATE`;
      const owner = await tx.membership.findFirst({
        where: {
          id: membershipId,
          organizationId,
          role: 'OWNER',
          status: 'ACTIVE',
        },
        select: { userId: true },
      });
      if (!owner) throw new NotFoundException('Organization owner not found');
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${owner.userId}::uuid FOR UPDATE`;
      const pending = await tx.user.findUnique({
        where: { id: owner.userId, passwordHash: null, status: 'INACTIVE' },
        select: { id: true },
      });
      if (!pending)
        throw new ConflictException(
          'This owner is not awaiting credential setup',
        );

      const setup = await this.setup.issue(tx, owner.userId);
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: 'staff.owner_setup_reissued',
          entityType: 'Membership',
          entityId: membershipId,
        },
      });
      return setup;
    });
  }
}
