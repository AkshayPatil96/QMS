import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { QueuesModule } from '../queues/queues.module.js';
import { WhatsAppAlertsService } from './whatsapp-alerts.service.js';
import { WhatsAppWebhookController } from './whatsapp-webhook.controller.js';
import { WhatsAppWebhookService } from './whatsapp-webhook.service.js';

@Module({
  imports: [InfrastructureModule, QueuesModule],
  controllers: [WhatsAppWebhookController],
  providers: [WhatsAppAlertsService, WhatsAppWebhookService],
})
export class WhatsAppAlertsModule {}
