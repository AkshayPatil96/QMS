import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma, RecordStatus } from '@qms/database';
import type { TenantContext } from '../../common/access.js';
import { requireBranch } from '../../common/branch-scope.js';
import type { ListRecordsDto } from '../../common/dto.js';
import { feeChange } from '../../common/fees.js';
import { hasPrismaCode } from '../../common/prisma-error.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import type {
  CreateServiceDto,
  ListServicesDto,
  SetBranchServiceDto,
  UpdateServiceDto,
} from './service.dto.js';

// Customers pick a service by name, so two active ones with the same name
// look like one choice offered twice. Checked after the write to roll back.
async function requireUniqueName(
  tx: Prisma.TransactionClient,
  service: {
    id: string;
    organizationId: string;
    name: string;
    status: RecordStatus;
  },
) {
  if (service.status !== 'ACTIVE') return;
  const clash = await tx.service.findFirst({
    where: {
      organizationId: service.organizationId,
      id: { not: service.id },
      status: 'ACTIVE',
      name: { equals: service.name.trim(), mode: 'insensitive' },
    },
    select: { id: true },
  });
  if (clash)
    throw new ConflictException(
      `"${service.name}" already exists. Choose a different name.`,
    );
}

@Injectable()
export class ServicesService {
  constructor(@Inject(PRISMA) private readonly prisma: DatabaseClient) {}

  async list(
    { organizationId }: TenantContext,
    { page, limit, status, sortBy, sortOrder, feeMissing }: ListServicesDto,
  ) {
    const where: Prisma.ServiceWhereInput = {
      organizationId,
      status,
      ...(feeMissing && {
        branchServices: {
          some: {
            status: 'ACTIVE',
            feePaise: null,
            branch: { status: 'ACTIVE' },
          },
        },
      }),
    };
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
      await requireUniqueName(tx, service);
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
        await requireUniqueName(tx, service);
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
    { status, feePaise, feeNote, translations }: SetBranchServiceDto,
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
      const where = { organizationId_branchId_serviceId: key };
      const before = await tx.branchService.findUnique({
        where,
        select: { feePaise: true },
      });
      const changes = { status, feePaise, feeNote, translations };
      const assignment = await tx.branchService.upsert({
        where,
        create: { ...key, ...changes },
        update: changes,
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: 'branch_service.updated',
          entityType: 'BranchService',
          entityId: assignment.id,
          metadata: { status, ...feeChange(before?.feePaise, feePaise) },
        },
      });
      return assignment;
    });
  }
}
