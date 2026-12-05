import { Injectable } from '@nestjs/common';
import type { TenantContext } from '../../common/access.js';

@Injectable()
export class MembershipsService {
  findActiveTenant(
    userId: string,
    organizationId: string,
  ): Promise<TenantContext | null>;
  findActiveTenant(): Promise<TenantContext | null> {
    // Keep tenant routes closed until active memberships can be verified in PostgreSQL.
    return Promise.resolve(null);
  }
}
