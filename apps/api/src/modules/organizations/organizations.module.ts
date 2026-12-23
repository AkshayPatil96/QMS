import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { OrganizationsController } from './organizations.controller.js';
import { OrganizationsService } from './organizations.service.js';
import { PublicRateCardController } from './public-rate-card.controller.js';
import { RateCardService } from './rate-card.service.js';
import { TenantOrganizationsController } from './tenant-organizations.controller.js';

@Module({
  imports: [InfrastructureModule, AuthModule],
  controllers: [
    OrganizationsController,
    TenantOrganizationsController,
    PublicRateCardController,
  ],
  providers: [OrganizationsService, RateCardService],
})
export class OrganizationsModule {}
