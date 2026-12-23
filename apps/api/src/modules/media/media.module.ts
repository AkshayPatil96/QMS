import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { MediaController } from './media.controller.js';
import { MediaService } from './media.service.js';

@Module({
  imports: [InfrastructureModule],
  controllers: [MediaController],
  providers: [MediaService],
})
export class MediaModule {}
