import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../../config/environment.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import { WebsiteService } from './website.service.js';

const tickMs = 10 * 60_000;
const dueMs = 60 * 60_000;

/**
 * Checks every clinic's own domain once an hour. A domain that a clinic did not
 * renew can be bought by a stranger, and the free address must not lead there.
 */
@Injectable()
export class DomainCheckService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(DomainCheckService.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    private readonly websites: WebsiteService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  // Tests call tick() with a chosen time instead of waiting on a timer.
  onApplicationBootstrap() {
    if (
      this.config.get('NODE_ENV', { infer: true }) === 'test' ||
      !this.config.get('VERCEL_TOKEN', { infer: true })
    )
      return;
    this.timer = setInterval(() => void this.tick(), tickMs);
    this.timer.unref();
    void this.tick();
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  async tick(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      const due = await this.prisma.website.findMany({
        where: {
          domainCheckedAt: { lt: new Date(now.getTime() - dueMs) },
          organization: { status: 'ACTIVE' },
        },
        orderBy: { domainCheckedAt: 'asc' },
        select: { organizationId: true },
      });
      // One at a time: every clinic shares our limit at the hosting company.
      for (const { organizationId } of due)
        try {
          await this.websites.checkDomain(organizationId);
        } catch (error) {
          // It stays due, so the next tick tries again.
          this.logger.warn(
            `Domain check failed for organization ${organizationId}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
    } catch (error) {
      this.logger.error('Domain checks failed', error);
    } finally {
      this.running = false;
    }
  }
}
