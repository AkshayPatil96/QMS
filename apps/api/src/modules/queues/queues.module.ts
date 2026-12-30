import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { AnalyticsService } from './analytics.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { MyQueueController } from './my-queue.controller.js';
import { MyQueueService } from './my-queue.service.js';
import { PublicQueueController } from './public-queue.controller.js';
import { PublicQueueService } from './public-queue.service.js';
import { QueueDisplaysService } from './queue-displays.service.js';
import { QueueSchedulerService } from './queue-scheduler.service.js';
import { QueuesController } from './queues.controller.js';
import { QueuesService } from './queues.service.js';
import { TokensController } from './tokens.controller.js';
import { TokensService } from './tokens.service.js';

@Module({
  imports: [InfrastructureModule, AuthModule],
  controllers: [
    QueuesController,
    TokensController,
    MyQueueController,
    PublicQueueController,
  ],
  providers: [
    AnalyticsService,
    MyQueueService,
    QueuesService,
    TokensService,
    PublicQueueService,
    QueueDisplaysService,
    QueueSchedulerService,
  ],
  exports: [PublicQueueService],
})
export class QueuesModule {}
