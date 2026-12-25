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
import { STORAGE, Storage } from './storage.js';
import { VERCEL, Vercel } from './vercel.js';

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
    {
      provide: STORAGE,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) =>
        new Storage({
          STORAGE_ENDPOINT: config.get('STORAGE_ENDPOINT', { infer: true }),
          STORAGE_REGION: config.get('STORAGE_REGION', { infer: true }),
          STORAGE_ACCESS_KEY_ID: config.get('STORAGE_ACCESS_KEY_ID', {
            infer: true,
          }),
          STORAGE_SECRET_ACCESS_KEY: config.get('STORAGE_SECRET_ACCESS_KEY', {
            infer: true,
          }),
          STORAGE_PUBLIC_BUCKET: config.get('STORAGE_PUBLIC_BUCKET', {
            infer: true,
          }),
          STORAGE_PRIVATE_BUCKET: config.get('STORAGE_PRIVATE_BUCKET', {
            infer: true,
          }),
          STORAGE_PUBLIC_BASE_URL: config.get('STORAGE_PUBLIC_BASE_URL', {
            infer: true,
          }),
        }),
    },
    {
      provide: VERCEL,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Environment, true>) =>
        new Vercel({
          VERCEL_TOKEN: config.get('VERCEL_TOKEN', { infer: true }),
          VERCEL_PROJECT_ID: config.get('VERCEL_PROJECT_ID', { infer: true }),
        }),
    },
    InfrastructureShutdown,
  ],
  exports: [PRISMA, REDIS, STORAGE, VERCEL],
})
export class InfrastructureModule {}
