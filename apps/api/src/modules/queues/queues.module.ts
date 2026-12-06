import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { QueuesController } from './queues.controller.js';
import { QueuesService } from './queues.service.js';
import { TokensController } from './tokens.controller.js';
import { TokensService } from './tokens.service.js';

@Module({
  imports: [InfrastructureModule],
  controllers: [QueuesController, TokensController],
  providers: [QueuesService, TokensService],
})
export class QueuesModule {}
