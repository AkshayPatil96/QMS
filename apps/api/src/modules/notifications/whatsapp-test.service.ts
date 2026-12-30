import {
  BadGatewayException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../../config/environment.js';
import { metaSender, sendToMeta } from './meta.js';

@Injectable()
export class WhatsAppTestService {
  constructor(private readonly config: ConfigService<Environment, true>) {}

  private get settings() {
    const sender = metaSender(this.config);
    const recipient = this.config.get('WHATSAPP_TEST_RECIPIENT', {
      infer: true,
    });
    return sender && recipient ? { sender, recipient } : undefined;
  }

  get enabled(): boolean {
    return this.settings !== undefined;
  }

  async send(): Promise<void> {
    const settings = this.settings;
    if (!settings) {
      throw new ConflictException('WhatsApp test sending is not configured.');
    }
    const answer = await sendToMeta(settings.sender, settings.recipient, {
      type: 'template',
      template: { name: 'hello_world', language: { code: 'en_US' } },
    });
    if (answer.status !== 'ACCEPTED') throw new BadGatewayException();
  }
}
