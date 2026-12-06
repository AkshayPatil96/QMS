import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { TenantContext } from '../../common/access.js';
import type { ListNamedRecordsDto } from '../../common/dto.js';
import { hasPrismaCode } from '../../common/prisma-error.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import type { CreateBranchDto, UpdateBranchDto } from './branch.dto.js';

@Injectable()
export class BranchesService {
  constructor(@Inject(PRISMA) private readonly prisma: DatabaseClient) {}

  async list(
    { organizationId }: TenantContext,
    { page, limit, status, sortBy, sortOrder }: ListNamedRecordsDto,
  ) {
    const where = { organizationId, status };
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.branch.findMany({
          where,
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

  async get({ organizationId }: TenantContext, id: string) {
    const branch = await this.prisma.branch.findUnique({
      where: { organizationId_id: { organizationId, id } },
    });
    if (!branch) throw new NotFoundException('Branch not found');
    return branch;
  }

  async create(
    actorUserId: string,
    { organizationId }: TenantContext,
    input: CreateBranchDto,
  ) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const organization = await tx.organization.findUnique({
          where: { id: organizationId },
          select: { timezone: true },
        });
        if (!organization)
          throw new NotFoundException('Organization not found');
        const branch = await tx.branch.create({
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
    { organizationId }: TenantContext,
    id: string,
    input: UpdateBranchDto,
  ) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const branch = await tx.branch.update({
          where: { organizationId_id: { organizationId, id } },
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
