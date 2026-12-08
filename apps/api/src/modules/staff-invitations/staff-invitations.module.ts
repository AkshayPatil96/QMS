import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { MembershipsModule } from '../memberships/memberships.module.js';
import {
  StaffInvitationAcceptanceController,
  StaffInvitationsController,
} from './staff-invitations.controller.js';
import { StaffInvitationsService } from './staff-invitations.service.js';

@Module({
  imports: [InfrastructureModule, AuthModule, MembershipsModule],
  controllers: [
    StaffInvitationsController,
    StaffInvitationAcceptanceController,
  ],
  providers: [StaffInvitationsService],
})
export class StaffInvitationsModule {}
