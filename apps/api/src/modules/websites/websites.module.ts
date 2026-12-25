import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { DomainCheckService } from './domain-check.service.js';
import { PublicSitesController } from './public-sites.controller.js';
import { SitesService } from './sites.service.js';
import {
  PlatformWebsiteController,
  WebsiteController,
} from './website.controller.js';
import { WebsiteService } from './website.service.js';

@Module({
  imports: [InfrastructureModule, AuthModule],
  controllers: [
    PublicSitesController,
    WebsiteController,
    PlatformWebsiteController,
  ],
  providers: [DomainCheckService, SitesService, WebsiteService],
})
export class WebsitesModule {}
