import {
  Controller,
  Get,
  Header,
  HttpCode,
  Module,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { WhatsAppTestStatus } from '@qms/types';
import { RequirePlatformPermission } from '../../common/access.js';
import { WhatsAppTestService } from './whatsapp-test.service.js';

@ApiTags('platform notifications')
@Controller('admin/notifications/whatsapp-test')
@RequirePlatformPermission('platform:notifications:test')
export class WhatsAppTestController {
  constructor(private readonly whatsapp: WhatsAppTestService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  status(): WhatsAppTestStatus {
    return { enabled: this.whatsapp.enabled };
  }

  @Post()
  @HttpCode(204)
  @ApiOperation({
    summary: 'Send hello_world to the configured test recipient',
  })
  async send(): Promise<void> {
    await this.whatsapp.send();
  }
}

@Module({
  controllers: [WhatsAppTestController],
  providers: [WhatsAppTestService],
})
export class WhatsAppTestModule {}
