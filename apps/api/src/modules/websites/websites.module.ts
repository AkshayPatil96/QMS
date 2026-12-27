import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { DomainCheckService } from './domain-check.service.js';
import { PublicSitesController } from './public-sites.controller.js';
import { SitesService } from './sites.service.js';
import {
  PlatformWebsiteRequestsController,
  WebsiteRequestController,
} from './website-requests.controller.js';
import { WebsiteRequestsService } from './website-requests.service.js';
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
    WebsiteRequestController,
    PlatformWebsiteRequestsController,
  ],
  providers: [
    DomainCheckService,
    SitesService,
    WebsiteRequestsService,
    WebsiteService,
  ],
})
export class WebsitesModule {}
