import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@qms/database';
import type { TenantContext } from '../../common/access.js';
import { branchWhere, requireBranch } from '../../common/branch-scope.js';
import type { ListRecordsDto } from '../../common/dto.js';
import { feeChange } from '../../common/fees.js';
import { hasPrismaCode } from '../../common/prisma-error.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import { STORAGE, Storage } from '../../infrastructure/storage.js';
import { requireMedia } from '../media/media.service.js';
import type {
  CreateProviderDto,
  ListProvidersDto,
  SetProviderAssignmentDto,
  SetProviderHoursDto,
  UpdateProviderDto,
} from './provider.dto.js';

const include = { photo: { select: { storageKey: true } } };

@Injectable()
export class ProvidersService {
  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    @Inject(STORAGE) private readonly storage: Storage,
  ) {}

  async list(
    { organizationId }: TenantContext,
    { page, limit, status, sortBy, sortOrder }: ListProvidersDto,
  ) {
    const where = { organizationId, status };
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.serviceProvider.findMany({
          where,
          include,
          orderBy: [{ [sortBy]: sortOrder }, { id: sortOrder }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.serviceProvider.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      items: items.map((item) => this.withPhoto(item)),
      total,
      page,
      limit,
    };
  }

  async get(tenant: TenantContext, id: string) {
    const { organizationId } = tenant;
    const provider = await this.prisma.serviceProvider.findUnique({
      where: { organizationId_id: { organizationId, id } },
      include: {
        ...include,
        branchHours: {
          where: branchWhere(tenant),
          select: { branchId: true, weeklyHours: true },
        },
      },
    });
    if (!provider) throw new NotFoundException('Provider not found');
    return this.withPhoto(provider);
  }

  create(
    actorUserId: string,
    { organizationId }: TenantContext,
    input: CreateProviderDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.checkMember(tx, organizationId, input.userId);
      await requireMedia(
        tx,
        organizationId,
        { userId: actorUserId, branchIds: null },
        input.photoId,
        'PROVIDER_PHOTO',
      );
      const provider = await tx.serviceProvider.create({
        data: { ...input, organizationId },
        include,
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: 'provider.created',
          entityType: 'ServiceProvider',
          entityId: provider.id,
        },
      });
      return this.withPhoto(provider);
    });
  }

  async update(
    actorUserId: string,
    { organizationId }: TenantContext,
    id: string,
    input: UpdateProviderDto,
  ) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.checkMember(tx, organizationId, input.userId);
        await requireMedia(
          tx,
          organizationId,
          { userId: actorUserId, branchIds: null },
          input.photoId,
          'PROVIDER_PHOTO',
        );
        const provider = await tx.serviceProvider.update({
          where: { organizationId_id: { organizationId, id } },
          data: input,
          include,
        });
        await tx.auditLog.create({
          data: {
            organizationId,
            actorUserId,
            action: 'provider.updated',
            entityType: 'ServiceProvider',
            entityId: id,
          },
        });
        return this.withPhoto(provider);
      });
    } catch (error) {
      if (hasPrismaCode(error, 'P2025'))
        throw new NotFoundException('Provider not found');
      throw error;
    }
  }

  async listAssignments(
    actorUserId: string,
    tenant: TenantContext,
    providerId: string,
    { page, limit, status, sortOrder }: ListRecordsDto,
  ) {
    const { organizationId, role } = tenant;
    const where = {
      organizationId,
      providerId,
      status,
      ...branchWhere(tenant),
    };
    const [provider, items, total] = await this.prisma.$transaction(
      [
        this.prisma.serviceProvider.findUnique({
          where: {
            organizationId_id: { organizationId, id: providerId },
            userId: role === 'SERVICE_PROVIDER' ? actorUserId : undefined,
          },
          select: { id: true },
        }),
        this.prisma.providerAssignment.findMany({
          where,
          orderBy: [{ createdAt: sortOrder }, { id: sortOrder }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.providerAssignment.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    if (!provider) throw new NotFoundException('Provider not found');
    return { items, total, page, limit };
  }

  setAssignment(
    actorUserId: string,
    tenant: TenantContext,
    {
      providerId,
      branchId,
      serviceId,
    }: { providerId: string; branchId: string; serviceId: string },
    { status, feePaise }: SetProviderAssignmentDto,
  ) {
    const { organizationId } = tenant;
    requireBranch(tenant, branchId, 'Branch-service combination not found');
    const key = { organizationId, providerId, branchId, serviceId };
    return this.prisma.$transaction(async (tx) => {
      const provider = await tx.serviceProvider.findUnique({
        where: { organizationId_id: { organizationId, id: providerId } },
        select: { id: true },
      });
      if (!provider) throw new NotFoundException('Provider not found');
      const branchService = await tx.branchService.findUnique({
        where: {
          organizationId_branchId_serviceId: {
            organizationId,
            branchId,
            serviceId,
          },
        },
        select: { id: true },
      });
      if (!branchService)
        throw new NotFoundException('Branch-service combination not found');
      const where = { organizationId_providerId_branchId_serviceId: key };
      const before = await tx.providerAssignment.findUnique({
        where,
        select: { feePaise: true },
      });
      const assignment = await tx.providerAssignment.upsert({
        where,
        create: { ...key, status, feePaise },
        update: { status, feePaise },
      });
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: 'provider_assignment.updated',
          entityType: 'ProviderAssignment',
          entityId: assignment.id,
          metadata: { status, ...feeChange(before?.feePaise, feePaise) },
        },
      });
      return assignment;
    });
  }

  setBranchHours(
    actorUserId: string,
    tenant: TenantContext,
    { providerId, branchId }: { providerId: string; branchId: string },
    { weeklyHours }: SetProviderHoursDto,
  ) {
    const { organizationId } = tenant;
    requireBranch(tenant, branchId, 'Branch not found');
    return this.prisma.$transaction(async (tx) => {
      const id = (value: string) => ({
        where: { organizationId_id: { organizationId, id: value } },
        select: { id: true },
      });
      if (!(await tx.serviceProvider.findUnique(id(providerId))))
        throw new NotFoundException('Provider not found');
      if (!(await tx.branch.findUnique(id(branchId))))
        throw new NotFoundException('Branch not found');
      if (weeklyHours === Prisma.DbNull)
        await tx.providerBranchHours.deleteMany({
          where: { organizationId, providerId, branchId },
        });
      else {
        const hours = weeklyHours as Prisma.InputJsonValue;
        await tx.providerBranchHours.upsert({
          where: { providerId_branchId: { providerId, branchId } },
          create: { organizationId, providerId, branchId, weeklyHours: hours },
          update: { weeklyHours: hours },
        });
      }
      await tx.auditLog.create({
        data: {
          organizationId,
          actorUserId,
          action: 'provider_hours.updated',
          entityType: 'ServiceProvider',
          entityId: providerId,
          metadata: { branchId },
        },
      });
      return {
        branchId,
        weeklyHours: weeklyHours === Prisma.DbNull ? null : weeklyHours,
      };
    });
  }

  private withPhoto<T extends { photo: { storageKey: string } | null }>({
    photo,
    ...provider
  }: T) {
    return {
      ...provider,
      photoUrl: photo ? this.storage.publicUrl(photo.storageKey) : null,
    };
  }

  private async checkMember(
    tx: Prisma.TransactionClient,
    organizationId: string,
    userId: string | null | undefined,
  ) {
    if (!userId) return;
    const member = await tx.membership.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      select: { id: true },
    });
    if (!member) throw new NotFoundException('Organization member not found');
  }
}
