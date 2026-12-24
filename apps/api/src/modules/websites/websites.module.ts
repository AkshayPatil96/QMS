import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { PublicSitesController } from './public-sites.controller.js';
import { SitesService } from './sites.service.js';

@Module({
  imports: [InfrastructureModule, AuthModule],
  controllers: [PublicSitesController],
  providers: [SitesService],
})
export class WebsitesModule {}
