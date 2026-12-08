import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import type { Environment } from '../../config/environment.js';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { MembershipsModule } from '../memberships/memberships.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AuthRateLimitService } from './auth-rate-limit.service.js';
import { StaffCredentialSetupService } from './staff-credential-setup.service.js';

@Module({
  imports: [
    InfrastructureModule,
    MembershipsModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) => ({
        secret: config.get('JWT_ACCESS_SECRET', { infer: true }),
        signOptions: {
          algorithm: 'HS256',
          issuer: 'qms-api',
          audience: 'qms-staff',
          expiresIn: config.get('JWT_ACCESS_TTL_SECONDS', { infer: true }),
        },
        verifyOptions: {
          algorithms: ['HS256'],
          issuer: 'qms-api',
          audience: 'qms-staff',
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthRateLimitService, StaffCredentialSetupService],
  exports: [
    AuthService,
    JwtModule,
    StaffCredentialSetupService,
    AuthRateLimitService,
  ],
})
export class AuthModule {}
