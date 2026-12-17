import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { RecordStatus } from '@qms/database';
import type { TenantContext } from '../../common/access.js';
import { requireBranch } from '../../common/branch-scope.js';
import type { ListNamedRecordsDto, ListRecordsDto } from '../../common/dto.js';
import { hasPrismaCode } from '../../common/prisma-error.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import type { CreateServiceDto, UpdateServiceDto } from './service.dto.js';

@Injectable()
export class ServicesService {
  constructor(@Inject(PRISMA) private readonly prisma: DatabaseClient) {}

  async list(
    { organizationId }: TenantContext,
    { page, limit, status, sortBy, sortOrder }: ListNamedRecordsDto,
  ) {
    const where = { organizationId, status };
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.service.findMany({
          where,
          orderBy: [{ [sortBy]: sortOrder }, { id: sortOrder }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.service.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items, total, page, limit };
  }

  async get({ organizationId }: TenantContext, id: string) {
    const service = await this.prisma.service.findUnique({
      where: { organizationId_id: { organizationId, id } },
    });
    if (!service) throw new NotFoundException('Service not found');
    return service;
  }

  create(
    actorUserId: string,
    { organizationId }: TenantContext,
    input: CreateServiceDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const service = await tx.service.create({
        data: { ...input, organizationId },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: 'service.created',
          entityType: 'Service',
          entityId: service.id,
        },
      });
      return service;
    });
  }

  async update(
    actorUserId: string,
    { organizationId }: TenantContext,
    id: string,
    input: UpdateServiceDto,
  ) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const service = await tx.service.update({
          where: { organizationId_id: { organizationId, id } },
          data: input,
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId,
            action: 'service.updated',
            entityType: 'Service',
            entityId: id,
          },
        });
        return service;
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2025'))
        throw new NotFoundException('Service not found');
      throw error;
    }
  }

  async listBranchServices(
    tenant: TenantContext,
    branchId: string,
    { page, limit, status, sortOrder }: ListRecordsDto,
  ) {
    const { organizationId } = tenant;
    requireBranch(tenant, branchId, 'Branch not found');
    const where = { organizationId, branchId, status };
    const [branch, items, total] = await this.prisma.$transaction(
      [
        this.prisma.branch.findUnique({
          where: { organizationId_id: { organizationId, id: branchId } },
          select: { id: true },
        }),
        this.prisma.branchService.findMany({
          where,
          orderBy: [{ createdAt: sortOrder }, { id: sortOrder }],
          skip: (page - 1) * limit,
          take: limit,
          include: { service: true },
        }),
        this.prisma.branchService.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    if (!branch) throw new NotFoundException('Branch not found');
    return { items, total, page, limit };
  }

  setBranchService(
    actorUserId: string,
    tenant: TenantContext,
    branchId: string,
    serviceId: string,
    status: RecordStatus,
  ) {
    const { organizationId } = tenant;
    requireBranch(tenant, branchId, 'Branch not found');
    const key = { organizationId, branchId, serviceId };
    return this.prisma.$transaction(async (tx) => {
      const branch = await tx.branch.findUnique({
        where: { organizationId_id: { organizationId, id: branchId } },
        select: { id: true },
      });
      if (!branch) throw new NotFoundException('Branch not found');
      const service = await tx.service.findUnique({
        where: { organizationId_id: { organizationId, id: serviceId } },
        select: { id: true },
      });
      if (!service) throw new NotFoundException('Service not found');
      const assignment = await tx.branchService.upsert({
        where: { organizationId_branchId_serviceId: key },
        create: { ...key, status },
        update: { status },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: 'branch_service.status_set',
          entityType: 'BranchService',
          entityId: assignment.id,
          metadata: { status },
        },
      });
      return assignment;
    });
  }
}
