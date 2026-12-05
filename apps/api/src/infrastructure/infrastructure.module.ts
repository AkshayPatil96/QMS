import {
  Inject,
  Injectable,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPrismaClient } from '@qms/database';
import { Redis } from 'ioredis';
import type { Environment } from '../config/environment.js';

export const PRISMA = Symbol('prisma');
export const REDIS = Symbol('redis');
export type DatabaseClient = ReturnType<typeof createPrismaClient>;

@Injectable()
class InfrastructureShutdown implements OnApplicationShutdown {
  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async onApplicationShutdown() {
    this.redis.disconnect();
    await this.prisma.$disconnect();
  }
}

@Module({
  providers: [
    {
      provide: PRISMA,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) =>
        createPrismaClient(config.get('DATABASE_URL', { infer: true })),
    },
    {
      provide: REDIS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) => {
        const redis = new Redis(config.get('REDIS_URL', { infer: true }), {
          lazyConnect: true,
          connectTimeout: 2000,
          commandTimeout: 2000,
          maxRetriesPerRequest: 1,
        });
        const logger = new Logger('Redis');
        redis.on('error', () => logger.warn('Redis connection error'));
        return redis;
      },
    },
    InfrastructureShutdown,
  ],
  exports: [PRISMA, REDIS],
})
export class InfrastructureModule {}
