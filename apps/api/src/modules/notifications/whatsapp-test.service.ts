import {
  BadGatewayException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../../config/environment.js';

@Injectable()
export class WhatsAppTestService {
  constructor(private readonly config: ConfigService<Environment, true>) {}

  private get settings() {
    const phoneNumberId = this.config.get('WHATSAPP_TEST_PHONE_NUMBER_ID', {
      infer: true,
    });
    const accessToken = this.config.get('WHATSAPP_TEST_ACCESS_TOKEN', {
      infer: true,
    });
    const recipient = this.config.get('WHATSAPP_TEST_RECIPIENT', {
      infer: true,
    });
    return phoneNumberId && accessToken && recipient
      ? { phoneNumberId, accessToken, recipient }
      : undefined;
  }

  get enabled(): boolean {
    return this.settings !== undefined;
  }

  async send(): Promise<void> {
    const settings = this.settings;
    if (!settings) {
      throw new ConflictException('WhatsApp test sending is not configured.');
    }

    try {
      const response = await fetch(
        `https://graph.facebook.com/v27.0/${settings.phoneNumberId}/messages`,
        {
          method: 'POST',
          redirect: 'error',
          headers: {
            Authorization: `Bearer ${settings.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: settings.recipient.replace(/^\+/, ''),
            type: 'template',
            template: { name: 'hello_world', language: { code: 'en_US' } },
          }),
          signal: AbortSignal.timeout(7000),
        },
      );
      await response.body?.cancel();
      if (response.ok) return;
    } catch {
      // Provider responses and errors can contain private configuration.
    }
    throw new BadGatewayException();
  }
}
