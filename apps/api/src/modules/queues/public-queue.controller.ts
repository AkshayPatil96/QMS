import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiHeader,
  ApiProperty,
  ApiPropertyOptional,
  ApiResponse,
  ApiTags,
  OmitType,
} from '@nestjs/swagger';
import { IsIn, IsUUID, isUUID } from 'class-validator';
import type { Request } from 'express';
import { Public } from '../../common/access.js';
import { ifProvided } from '../../common/dto.js';
import { AuthRateLimitService } from '../auth/auth-rate-limit.service.js';
import { PublicQueueService } from './public-queue.service.js';
import { QueueDisplaysService } from './queue-displays.service.js';
import { IssueWalkInDto } from './token.dto.js';

export class PublicBookingDto extends OmitType(IssueWalkInDto, [
  'checkIn',
] as const) {
  @ApiProperty({
    format: 'uuid',
    example: 'b82b782b-f0d1-4406-81f2-23b379dcb542',
  })
  @IsUUID()
  queueId!: string;

  @ApiProperty({
    format: 'uuid',
    example: 'c26e982c-2a7f-4c83-8bf9-fd1a2cf52084',
  })
  @IsUUID()
  sessionId!: string;

  @ApiPropertyOptional({ enum: ['QR'] })
  @ifProvided()
  @IsIn(['QR'])
  entryChannel?: 'QR';
}

const bookingLimit =
  'Too many bookings from this device or phone number. Try again later.';

@ApiTags('public queues')
@Controller('public')
@Public()
@ApiResponse({
  status: 404,
  description: 'Listing or credential is unavailable',
})
@ApiResponse({
  status: 429,
  description: 'Request limit reached. Try again shortly.',
})
export class PublicQueueController {
  constructor(
    private readonly queues: PublicQueueService,
    private readonly limits: AuthRateLimitService,
    private readonly displays: QueueDisplaysService,
  ) {}

  @Get('display')
  @Header('Cache-Control', 'no-store')
  @ApiHeader({
    name: 'Authorization',
    required: true,
    description: 'Bearer display credential',
  })
  async display(
    @Req() request: Request,
    @Headers('authorization') authorization?: string,
  ) {
    await this.limits.consume('public-display', request.ip ?? 'unknown', 180);
    return this.displays.snapshot(authorization);
  }

  @Get('organizations/:slug/booking')
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 200,
    schema: {
      example: {
        organization: {
          name: 'City Care Clinic',
          slug: 'city-care',
          logoUrl: null,
          brandColor: null,
          settings: {
            customerLabel: 'Patient',
            serviceLabel: 'Consultation',
            providerLabel: 'Doctor',
          },
        },
        offerings: [
          {
            id: 'b82b782b-f0d1-4406-81f2-23b379dcb542',
            name: 'Walk-ins',
            availability: 'CLOSED',
            onlineBookingMessage: null,
            sessionId: null,
            schedule: {
              weeklyHours: [
                [],
                [{ open: '09:00', close: '13:00' }],
                [{ open: '09:00', close: '13:00' }],
                [{ open: '09:00', close: '13:00' }],
                [{ open: '09:00', close: '13:00' }],
                [{ open: '09:00', close: '13:00' }],
                [],
              ],
              opensAt: '2026-12-08T03:30:00.000Z',
              specialDays: [
                {
                  date: '2026-12-25',
                  slots: [],
                  note: 'Closed for Christmas',
                },
              ],
            },
            branch: { name: 'Main Branch' },
            service: { name: 'General Practice' },
            providers: [],
          },
        ],
      },
    },
  })
  async listing(@Param('slug') slug: string, @Req() request: Request) {
    await this.limits.consume('public-listing', request.ip ?? 'unknown', 120);
    return this.queues.listing(slug);
  }

  @Post('organizations/:slug/bookings')
  @Header('Cache-Control', 'no-store')
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'Random UUIDv4 generated once per booking intent',
  })
  @ApiResponse({
    status: 409,
    description: 'Availability or booking inputs changed',
    schema: {
      example: {
        statusCode: 409,
        message: 'Queue session is not open',
        requestId: '9ca09c1a-c588-4ab0-af00-a26929ad8992',
      },
    },
  })
  @ApiResponse({
    status: 201,
    schema: {
      example: {
        displayLabel: 'A1-001',
        trackingCredential: '<credential>',
        trackingExpiresAt: '2026-12-12T10:00:00.000Z',
      },
    },
  })
  async book(
    @Param('slug') slug: string,
    @Req() request: Request,
    @Headers('idempotency-key') key: string | undefined,
    @Body() input: PublicBookingDto,
  ) {
    const ip = request.ip ?? 'unknown';
    if (!key || !isUUID(key, '4'))
      throw new BadRequestException('Idempotency-Key must be a random UUIDv4');
    // ponytail: IP and phone limits only; add a captcha if distributed spam appears.
    await this.limits.consume('public-booking', ip, 30, 60, bookingLimit);
    await this.limits.consume(
      'public-booking-org',
      `${slug}:${ip}`,
      5,
      600,
      bookingLimit,
    );
    if (input.customerPhone)
      await this.limits.consume(
        'public-booking-phone',
        `${slug}:${input.customerPhone}`,
        3,
        3600,
        bookingLimit,
      );
    return this.queues.book(slug, key.toLowerCase(), input);
  }

  @Get('tracking')
  @Header('Cache-Control', 'no-store')
  @ApiHeader({
    name: 'Authorization',
    required: true,
    description: 'Bearer tracking credential',
  })
  @ApiResponse({ status: 410, description: 'Tracking link has expired' })
  @ApiResponse({
    status: 200,
    schema: {
      example: {
        displayLabel: 'A1-001',
        status: 'WAITING',
        checkedIn: false,
        requiresCheckIn: true,
        sessionId: 'c26e982c-2a7f-4c83-8bf9-fd1a2cf52084',
        sessionStatus: 'OPEN',
        revision: 1,
        ahead: null,
        branch: { name: 'Main Branch' },
        service: { name: 'General Practice' },
        providerLabel: null,
      },
    },
  })
  async track(
    @Req() request: Request,
    @Headers('authorization') authorization?: string,
  ) {
    await this.limits.consume('public-tracking', request.ip ?? 'unknown', 180);
    return this.queues.track(authorization);
  }

  @Post('tracking/cancel')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiHeader({
    name: 'Authorization',
    required: true,
    description: 'Bearer tracking credential',
  })
  @ApiResponse({ status: 409, description: 'Token can no longer be cancelled' })
  @ApiResponse({ status: 410, description: 'Tracking link has expired' })
  async cancel(
    @Req() request: Request,
    @Headers('authorization') authorization?: string,
  ) {
    await this.limits.consume(
      'public-cancellation',
      request.ip ?? 'unknown',
      30,
    );
    return this.queues.cancel(authorization);
  }
}
