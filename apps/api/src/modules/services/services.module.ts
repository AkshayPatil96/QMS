import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { ServicesController } from './services.controller.js';
import { ServicesService } from './services.service.js';

@Module({
  imports: [InfrastructureModule],
  controllers: [ServicesController],
  providers: [ServicesService],
})
export class ServicesModule {}
