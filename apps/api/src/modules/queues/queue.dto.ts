import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { QueueSessionStatus, RecordStatus } from '@qms/database';
import type { OpeningSlot, QueueSessionAction } from '@qms/types';
import {
  onlineBookingCutoffOptions,
  onlineBookingMessageMax,
  onlineBookingQuotaMax,
  queueMaxTokenCapacity,
  queueServiceDatePattern,
  queueTokenPrefixPattern,
} from '@qms/validation';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import {
  ifProvided,
  ListNamedRecordsDto,
  ListRecordsDto,
  trim,
} from '../../common/dto.js';

export class CreateQueueDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  branchId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  serviceId!: string;

  @ApiProperty({ minLength: 1, maxLength: 120 })
  @trim()
  @IsString()
  @Length(1, 120)
  name!: string;

  @ApiProperty({ example: 'A', pattern: queueTokenPrefixPattern.source })
  @trim()
  @Matches(queueTokenPrefixPattern)
  tokenPrefix!: string;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 1,
    maximum: queueMaxTokenCapacity,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(queueMaxTokenCapacity)
  maxTokens?: number | null;

  @ApiPropertyOptional({ default: false })
  @ifProvided()
  @IsBoolean()
  requiresCheckIn?: boolean;

  @ApiPropertyOptional({ default: false })
  @ifProvided()
  @IsBoolean()
  allowPublicBooking?: boolean;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 1,
    maximum: onlineBookingQuotaMax,
    description: 'Most online bookings one session takes; null for no limit',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(onlineBookingQuotaMax)
  onlineBookingQuota?: number | null;

  @ApiPropertyOptional({
    default: false,
    description: 'Open and close sessions from the weekly hours',
  })
  @ifProvided()
  @IsBoolean()
  autoSchedule?: boolean;

  @ApiPropertyOptional({
    description:
      'Seven days, Sunday first; each day lists { open, close } times as HH:MM in the branch time zone',
    example: [
      [],
      [
        { open: '09:00', close: '13:00' },
        { open: '17:00', close: '20:00' },
      ],
      [],
      [],
      [],
      [],
      [{ open: '09:00', close: '13:00' }],
    ],
  })
  @ifProvided()
  @IsArray()
  weeklyHours?: OpeningSlot[][];

  @ApiPropertyOptional({ enum: onlineBookingCutoffOptions, default: 0 })
  @ifProvided()
  @IsIn(onlineBookingCutoffOptions)
  onlineBookingCutoffMinutes?: number;
}

export class UpdateQueueDto extends PartialType(
  OmitType(CreateQueueDto, ['branchId', 'serviceId'] as const),
  { skipNullProperties: false },
) {
  @ApiPropertyOptional({ enum: RecordStatus })
  @ifProvided()
  @IsEnum(RecordStatus)
  status?: RecordStatus;
}

export class ListQueuesDto extends ListNamedRecordsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @ifProvided()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ifProvided()
  @IsUUID()
  serviceId?: string;
}

export const analyticsRanges = [1, 7, 14, 30, 90] as const;

export class AnalyticsQueryDto {
  @ApiPropertyOptional({ enum: analyticsRanges, default: 14 })
  @Type(() => Number)
  @IsIn(analyticsRanges)
  days: (typeof analyticsRanges)[number] = 14;

  @ApiPropertyOptional({ format: 'uuid' })
  @ifProvided()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ifProvided()
  @IsUUID()
  serviceId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ifProvided()
  @IsUUID()
  providerId?: string;
}

export class ListQueueSessionsDto extends OmitType(ListRecordsDto, [
  'status',
] as const) {
  @ApiPropertyOptional({ enum: QueueSessionStatus })
  @ifProvided()
  @IsEnum(QueueSessionStatus)
  status?: QueueSessionStatus;

  @ApiPropertyOptional({ format: 'date', example: '2026-12-07' })
  @ifProvided()
  @Matches(queueServiceDatePattern)
  @IsDateString({ strict: true })
  serviceDate?: string;
}

const sessionActions = [
  'PAUSE',
  'RESUME',
  'CLOSE',
  'END_DAY',
] satisfies QueueSessionAction[];

export class QueueSessionActionDto {
  @ApiProperty({ enum: sessionActions })
  @IsIn(sessionActions)
  action!: QueueSessionAction;
}

export class OpenQueueSessionDto {
  @ApiPropertyOptional({
    description:
      'Take online bookings in this session. Defaults to on, or off when today is marked closed.',
  })
  @ifProvided()
  @IsBoolean()
  onlineBooking?: boolean;
}

export class SessionOnlineBookingDto {
  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;

  @ApiPropertyOptional({
    maxLength: onlineBookingMessageMax,
    description: 'Shown on the booking page while online booking is off',
  })
  @IsOptional()
  @trim()
  @IsString()
  @Length(0, onlineBookingMessageMax)
  message?: string;
}

export class QueueSpecialDaysDto {
  @ApiProperty({ format: 'date', example: '2026-12-25' })
  @Matches(queueServiceDatePattern)
  @IsDateString({ strict: true })
  from!: string;

  @ApiProperty({ format: 'date', example: '2026-12-25' })
  @Matches(queueServiceDatePattern)
  @IsDateString({ strict: true })
  to!: string;

  @ApiProperty({
    description: 'Hours for these dates; an empty list means closed',
    example: [{ open: '10:00', close: '12:00' }],
  })
  @IsArray()
  slots!: OpeningSlot[];

  @ApiPropertyOptional({ maxLength: 120, example: 'Doctor on leave' })
  @IsOptional()
  @trim()
  @IsString()
  @Length(0, 120)
  note?: string;

  @ApiPropertyOptional({
    default: false,
    description: 'Also set these dates on every queue in the same branch',
  })
  @ifProvided()
  @IsBoolean()
  applyToBranch?: boolean;
}

export class CopyQueueScheduleDto {
  @ApiProperty({ type: [String], format: 'uuid' })
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  queueIds!: string[];
}
