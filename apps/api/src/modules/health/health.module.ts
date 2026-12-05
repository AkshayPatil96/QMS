import {
  Controller,
  Get,
  Inject,
  Injectable,
  Module,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { HealthStatus } from '@qms/types';
import type { Redis } from 'ioredis';
import { Public } from '../../common/access.js';
import {
  type DatabaseClient,
  InfrastructureModule,
  PRISMA,
  REDIS,
} from '../../infrastructure/infrastructure.module.js';

@Injectable()
class HealthService {
  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async checkReadiness() {
    const [postgres, redis] = await Promise.allSettled([
      this.prisma.$queryRaw`SELECT 1`,
      this.redis.ping(),
    ]);
    return (
      postgres.status === 'fulfilled' &&
      redis.status === 'fulfilled' &&
      redis.value === 'PONG'
    );
  }
}

const ok: HealthStatus = { status: 'ok' };

@ApiTags('health')
@Public()
@Controller('health')
class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get('live')
  @ApiOkResponse({ schema: { example: ok } })
  live(): HealthStatus {
    return ok;
  }

  @Get('ready')
  @ApiOkResponse({ schema: { example: ok } })
  @ApiServiceUnavailableResponse({
    description: 'PostgreSQL or Redis is unavailable.',
  })
  async ready(): Promise<HealthStatus> {
    if (!(await this.health.checkReadiness()))
      throw new ServiceUnavailableException();
    return ok;
  }
}

@Module({
  imports: [InfrastructureModule],
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
