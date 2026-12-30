import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { WhatsAppAlertsService } from './whatsapp-alerts.service.js';

@Module({
  imports: [InfrastructureModule],
  providers: [WhatsAppAlertsService],
})
export class WhatsAppAlertsModule {}
