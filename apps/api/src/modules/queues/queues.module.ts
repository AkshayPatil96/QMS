import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { QueuesController } from './queues.controller.js';
import { QueuesService } from './queues.service.js';

@Module({
  imports: [InfrastructureModule],
  controllers: [QueuesController],
  providers: [QueuesService],
})
export class QueuesModule {}
