import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard, TenantAccessGuard } from './common/access.js';
import { CsrfGuard } from './common/csrf.js';
import { rootEnvFile, validateEnvironment } from './config/environment.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BranchesModule } from './modules/branches/branches.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { MediaModule } from './modules/media/media.module.js';
import { MembershipsModule } from './modules/memberships/memberships.module.js';
import { WhatsAppAlertsModule } from './modules/notifications/whatsapp-alerts.module.js';
import { WhatsAppTestModule } from './modules/notifications/whatsapp-test.module.js';
import { OrganizationsModule } from './modules/organizations/organizations.module.js';
import { ProvidersModule } from './modules/providers/providers.module.js';
import { QueuesModule } from './modules/queues/queues.module.js';
import { ServicesModule } from './modules/services/services.module.js';
import { StaffInvitationsModule } from './modules/staff-invitations/staff-invitations.module.js';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { WebsitesModule } from './modules/websites/websites.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: rootEnvFile,
      validate: validateEnvironment,
    }),
    AuthModule,
    UsersModule,
    OrganizationsModule,
    SubscriptionsModule,
    MembershipsModule,
    StaffInvitationsModule,
    WhatsAppTestModule,
    WhatsAppAlertsModule,
    BranchesModule,
    ServicesModule,
    ProvidersModule,
    MediaModule,
    QueuesModule,
    WebsitesModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: TenantAccessGuard },
  ],
})
export class AppModule {}
