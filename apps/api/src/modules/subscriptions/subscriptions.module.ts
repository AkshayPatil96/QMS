import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import {
  OwnSubscriptionController,
  SubscriptionsController,
} from './subscriptions.controller.js';
import { SubscriptionsService } from './subscriptions.service.js';

@Module({
  imports: [InfrastructureModule],
  controllers: [SubscriptionsController, OwnSubscriptionController],
  providers: [SubscriptionsService],
})
export class SubscriptionsModule {}
