import { Inject, Injectable } from '@nestjs/common';
import type { TenantContext } from '../../common/access.js';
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
}
