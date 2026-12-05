import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import type { Environment } from '../../config/environment.js';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) => ({
        secret: config.get('JWT_ACCESS_SECRET', { infer: true }),
        signOptions: {
          algorithm: 'HS256',
          issuer: 'qms-api',
          audience: 'qms-staff',
          expiresIn: '15m',
        },
        verifyOptions: {
          algorithms: ['HS256'],
          issuer: 'qms-api',
          audience: 'qms-staff',
        },
      }),
    }),
  ],
  exports: [JwtModule],
})
export class AuthModule {}
