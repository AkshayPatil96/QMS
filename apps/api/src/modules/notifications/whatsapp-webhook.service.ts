import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@qms/database';
import { z } from 'zod';
import type { Environment } from '../../config/environment.js';
import {
  type DatabaseClient,
  PRISMA,
} from '../../infrastructure/infrastructure.module.js';
import { canBecome, failureReason, readReference } from './whatsapp.js';

const id = z.string().min(1);
const seconds = z.coerce
  .number()
  .int()
  .positive()
  .transform((value) => new Date(value * 1000));

const statusSchema = z.object({
  id,
  status: z
    .enum(['sent', 'delivered', 'read', 'failed'])
    .transform(
      (value) =>
        value.toUpperCase() as 'SENT' | 'DELIVERED' | 'READ' | 'FAILED',
    ),
  recipient_user_id: id.optional(),
  biz_opaque_callback_data: z.string().optional(),
  errors: z.array(z.object({ code: z.number().int() })).optional(),
});

const messageSchema = z.object({
  // Missing when the patient has a username and did not write to us before.
  from: id.optional(),
  from_user_id: id.optional(),
  timestamp: seconds,
  text: z.object({ body: z.string() }),
});

const list = z.array(z.unknown()).catch([]);
const payloadSchema = z.object({
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          value: z.object({
            metadata: z
              .object({ phone_number_id: id })
              .optional()
              .catch(undefined),
            statuses: list,
            messages: list,
          }),
        }),
      ),
    }),
  ),
});

/** Leaves out the updates we have no use for, such as pictures and reactions. */
const known = <T>(schema: z.ZodType<T>, items: unknown[]) =>
  items.flatMap((item) => {
    const { success, data } = schema.safeParse(item);
    return success ? [data] : [];
  });

const same = (given: unknown, expected: string) => {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return (
    typeof given === 'string' &&
    timingSafeEqual(digest(given), digest(expected))
  );
};

/** Receives what Meta tells us: what happened to our messages, and replies. */
@Injectable()
export class WhatsAppWebhookService {
  private readonly logger = new Logger(WhatsAppWebhookService.name);

  constructor(
    @Inject(PRISMA) private readonly prisma: DatabaseClient,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  // Works in every mode, so that a STOP counts while sending is switched off.
  private setting(
    key:
      | 'WHATSAPP_PHONE_NUMBER_ID'
      | 'WHATSAPP_APP_SECRET'
      | 'WHATSAPP_WEBHOOK_TOKEN',
  ) {
    const value = this.config.get(key, { infer: true });
    if (!value) throw new NotFoundException();
    return value;
  }

  /** Meta asks this once, when our address is entered there. */
  verify(mode: unknown, token: unknown, challenge: unknown) {
    const expected = this.setting('WHATSAPP_WEBHOOK_TOKEN');
    if (
      mode !== 'subscribe' ||
      !same(token, expected) ||
      typeof challenge !== 'string'
    )
      throw new ForbiddenException();
    return challenge;
  }

  // Works before it answers: Meta repeats an update only when we fail to take it.
  async receive(body: unknown, signature: unknown) {
    const secret = this.setting('WHATSAPP_APP_SECRET');
    if (
      !Buffer.isBuffer(body) ||
      !same(
        signature,
        `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`,
      )
    )
      throw new ForbiddenException();
    const payload = payloadSchema.safeParse(JSON.parse(body.toString()));
    // Other kinds of news, which Meta would repeat for a week if we refused.
    if (!payload.success) return;
    const phoneNumberId = this.setting('WHATSAPP_PHONE_NUMBER_ID');
    for (const { changes } of payload.data.entry)
      for (const { value } of changes) {
        if (value.metadata?.phone_number_id !== phoneNumberId) continue;
        for (const status of known(statusSchema, value.statuses))
          await this.updateMessage(status);
        for (const message of known(messageSchema, value.messages))
          await this.readReply(message);
      }
  }

  private async updateMessage(update: z.output<typeof statusSchema>) {
    const { status } = update;
    const reference = readReference(update.biz_opaque_callback_data);
    const failed = status === 'FAILED';
    const code = update.errors?.[0]?.code ?? null;
    const { count } = await this.prisma.whatsappMessage.updateMany({
      where: {
        // Our own reference also finds messages whose first answer got lost.
        ...(reference
          ? { id: reference.id }
          : { providerMessageId: update.id }),
        // An earlier attempt may have failed while the next one is on its way.
        ...(failed && reference ? { attempts: reference.attempt } : {}),
        status: { in: canBecome[status] },
      } satisfies Prisma.WhatsappMessageWhereInput,
      data: {
        status,
        reason: failed ? failureReason(code) : null,
        providerMessageId: update.id,
        waUserId: update.recipient_user_id,
      },
    });
    if (failed && count) this.logger.warn(`WhatsApp message failed: ${code}`);
  }

  private async readReply(message: z.output<typeof messageSchema>) {
    const text = message.text.body.trim();
    const stop = /^\W*(stop|unsubscribe)\b/i.test(text);
    if (!stop && !/^\W*start\W*$/i.test(text)) return;
    const phone = message.from
      ? `+${message.from.replace(/\D/g, '')}`
      : await this.phoneOf(message.from_user_id);
    if (!phone) {
      this.logger.warn('A STOP or START came from an unknown WhatsApp user');
      return;
    }
    const { timestamp } = message;
    // The time decides, because an old reply can arrive again after a new one.
    if (stop)
      await this.prisma.$transaction([
        this.prisma.whatsappStop.createMany({
          data: { phone, stoppedAt: timestamp },
          skipDuplicates: true,
        }),
        this.prisma.whatsappStop.updateMany({
          where: { phone, stoppedAt: { lt: timestamp } },
          data: { stoppedAt: timestamp },
        }),
      ]);
    else
      await this.prisma.whatsappStop.deleteMany({
        where: { phone, stoppedAt: { lt: timestamp } },
      });
  }

  // ponytail: reads the table without an index. It happens only for a STOP from
  // somebody with a username; add an index when that becomes common.
  private async phoneOf(waUserId?: string) {
    if (!waUserId) return null;
    const message = await this.prisma.whatsappMessage.findFirst({
      where: { waUserId },
      orderBy: { createdAt: 'desc' },
      select: { token: { select: { whatsappPhone: true } } },
    });
    return message?.token.whatsappPhone;
  }
}
