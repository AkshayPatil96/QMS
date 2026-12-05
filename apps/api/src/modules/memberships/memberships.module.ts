import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { MembershipsService } from './memberships.service.js';

@Module({
  imports: [InfrastructureModule],
  providers: [MembershipsService],
  exports: [MembershipsService],
})
export class MembershipsModule {}
