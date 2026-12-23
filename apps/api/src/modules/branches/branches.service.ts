import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { TenantContext } from '../../common/access.js';
import { requireBranch } from '../../common/branch-scope.js';
import type { ListNamedRecordsDto } from '../../common/dto.js';
import { hasPrismaCode } from '../../common/prisma-error.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import { requireMedia } from '../media/media.service.js';
import type { CreateBranchDto, UpdateBranchDto } from './branch.dto.js';

// Lets the dashboard show the attached certificate by name.
const include = {
  registrationCertificate: { select: { id: true, fileName: true } },
};

@Injectable()
export class BranchesService {
  constructor(@Inject(PRISMA) private readonly prisma: DatabaseClient) {}

  async list(
    { organizationId, branchIds }: TenantContext,
    { page, limit, status, sortBy, sortOrder }: ListNamedRecordsDto,
  ) {
    const where = {
      organizationId,
      status,
      id: branchIds ? { in: branchIds } : undefined,
    };
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.branch.findMany({
          where,
          include,
          orderBy: [{ [sortBy]: sortOrder }, { id: sortOrder }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.branch.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items, total, page, limit };
  }

  async get(tenant: TenantContext, id: string) {
    const { organizationId } = tenant;
    requireBranch(tenant, id, 'Branch not found');
    const branch = await this.prisma.branch.findUnique({
      where: { organizationId_id: { organizationId, id } },
      include,
    });
    if (!branch) throw new NotFoundException('Branch not found');
    return branch;
  }

  async create(
    actorUserId: string,
    { organizationId, branchIds }: TenantContext,
    input: CreateBranchDto,
  ) {
    // A new branch would sit outside a limited member's own access.
    if (branchIds)
      throw new ForbiddenException(
        'Only staff with access to all branches can add a branch',
      );
    try {
      return await this.prisma.$transaction(async (tx) => {
        const organization = await tx.organization.findUnique({
          where: { id: organizationId },
          select: { timezone: true },
        });
        if (!organization)
          throw new NotFoundException('Organization not found');
        await requireMedia(
          tx,
          organizationId,
          { userId: actorUserId, branchIds },
          input.registrationCertificateId,
          'REGISTRATION_CERTIFICATE',
        );
        const branch = await tx.branch.create({
          include,
          data: {
            ...input,
            organizationId,
            country: input.country ?? undefined,
            timezone: input.timezone ?? organization.timezone,
          },
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId,
            action: 'branch.created',
            entityType: 'Branch',
            entityId: branch.id,
          },
        });
        return branch;
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2002'))
        throw new ConflictException('Branch slug already exists');
      throw error;
    }
  }

  async update(
    actorUserId: string,
    tenant: TenantContext,
    id: string,
    input: UpdateBranchDto,
  ) {
    const { organizationId } = tenant;
    requireBranch(tenant, id, 'Branch not found');
    try {
      return await this.prisma.$transaction(async (tx) => {
        await requireMedia(
          tx,
          organizationId,
          { userId: actorUserId, branchIds: tenant.branchIds },
          input.registrationCertificateId,
          'REGISTRATION_CERTIFICATE',
        );
        const branch = await tx.branch.update({
          where: { organizationId_id: { organizationId, id } },
          include,
          data: {
            ...input,
            country: input.country ?? undefined,
            timezone: input.timezone ?? undefined,
          },
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId,
            action: 'branch.updated',
            entityType: 'Branch',
            entityId: id,
          },
        });
        return branch;
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2002'))
        throw new ConflictException('Branch slug already exists');
      if (hasPrismaCode(error, 'P2025'))
        throw new NotFoundException('Branch not found');
      throw error;
    }
  }
}
