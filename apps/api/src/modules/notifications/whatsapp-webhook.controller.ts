import {
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../../common/access.js';
import { WhatsAppWebhookService } from './whatsapp-webhook.service.js';

@ApiTags('whatsapp webhook')
@Controller('whatsapp/webhook')
@Public()
export class WhatsAppWebhookController {
  constructor(private readonly webhook: WhatsAppWebhookService) {}

  @Get()
  @Header('Content-Type', 'text/plain')
  @ApiOperation({ summary: "Meta's check of our address" })
  verify(
    @Query('hub.mode') mode?: string,
    @Query('hub.verify_token') token?: string,
    @Query('hub.challenge') challenge?: string,
  ) {
    return this.webhook.verify(mode, token, challenge);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'Message statuses, STOP and START from Meta' })
  // main.ts keeps the body of this route as bytes, which the signature needs.
  receive(
    @Req() request: Request,
    @Headers('x-hub-signature-256') signature?: string,
  ) {
    return this.webhook.receive(request.body, signature);
  }
}
