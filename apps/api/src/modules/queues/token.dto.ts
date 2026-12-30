import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { TokenStatus } from '@qms/database';
import { Transform } from 'class-transformer';
import type { QueueTokenAction, QueueTokenResolutionReason } from '@qms/types';
import {
  queueCustomerNameMaxLength,
  normalizePhone,
  phoneHint,
  queueCustomerPhonePattern,
} from '@qms/validation';
import {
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
import { ifProvided, ListRecordsDto, trim } from '../../common/dto.js';

export class IssueWalkInDto {
  @ApiProperty({ minLength: 1, maxLength: queueCustomerNameMaxLength })
  @trim()
  @IsString()
  @Length(1, queueCustomerNameMaxLength)
  customerName!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    pattern: queueCustomerPhonePattern.source,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizePhone(value) || null : value,
  )
  @Matches(queueCustomerPhonePattern, { message: phoneHint })
  customerPhone?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  providerId?: string | null;

  @ApiPropertyOptional({ default: false })
  @ifProvided()
  @IsBoolean()
  checkIn?: boolean;

  @ApiPropertyOptional({
    default: false,
    description:
      'The patient agreed to WhatsApp messages about this token. Needs a mobile number.',
  })
  @ifProvided()
  @IsBoolean()
  whatsapp?: boolean;
}

export class CallNextDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  providerId!: string;

  @ApiProperty({
    minimum: 0,
    maximum: 2_147_483_647,
    description: 'Revision from the current session snapshot',
  })
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  revision!: number;
}

const tokenActions = [
  'CHECK_IN',
  'ASSIGN',
  'RECALL',
  'START',
  'COMPLETE',
  'SKIP',
  'REQUEUE',
  'CANCEL',
  'NO_SHOW',
] satisfies QueueTokenAction[];
const resolutionReasons = [
  'CUSTOMER_REQUEST',
  'DUPLICATE',
  'LEFT',
  'NO_RESPONSE',
  'OTHER',
] satisfies QueueTokenResolutionReason[];

export class QueueTokenActionDto {
  @ApiProperty({ enum: tokenActions })
  @IsIn(tokenActions)
  action!: QueueTokenAction;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Required for ASSIGN. Use null to clear the provider.',
  })
  @IsOptional()
  @IsUUID()
  providerId?: string | null;

  @ApiPropertyOptional({
    enum: resolutionReasons,
    description: 'Required for CANCEL and NO_SHOW',
  })
  @ifProvided()
  @IsIn(resolutionReasons)
  reason?: QueueTokenResolutionReason;
}

export class ListQueueTokensDto extends OmitType(ListRecordsDto, [
  'status',
  'sortOrder',
] as const) {
  @ApiPropertyOptional({ enum: TokenStatus })
  @ifProvided()
  @IsEnum(TokenStatus)
  status?: TokenStatus;

  @ApiPropertyOptional({ format: 'uuid' })
  @ifProvided()
  @IsUUID()
  providerId?: string;

  @ApiPropertyOptional({
    enum: ['asc', 'desc'],
    description:
      'Waiting tokens default to FIFO order. Other lists default to newest token number first.',
  })
  @ifProvided()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}

export class MyCallNextDto extends OmitType(CallNextDto, ['providerId']) {}

const myTokenActions = [
  'RECALL',
  'START',
  'COMPLETE',
  'SKIP',
  'NO_SHOW',
] satisfies QueueTokenAction[];

export class MyTokenActionDto {
  @ApiProperty({ enum: myTokenActions })
  @IsIn(myTokenActions)
  action!: (typeof myTokenActions)[number];

  @ApiPropertyOptional({
    enum: resolutionReasons,
    description: 'Required for NO_SHOW',
  })
  @ifProvided()
  @IsIn(resolutionReasons)
  reason?: QueueTokenResolutionReason;
}

export class SearchTokensDto extends OmitType(ListRecordsDto, [
  'status',
  'sortOrder',
] as const) {
  @ApiProperty({
    description: 'Customer name, phone digits or token label',
    minLength: 2,
    maxLength: 60,
  })
  @trim()
  @IsString()
  @Length(2, 60)
  q!: string;

  @ApiPropertyOptional({ format: 'date', description: 'First service day' })
  @ifProvided()
  @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({ format: 'date', description: 'Last service day' })
  @ifProvided()
  @IsDateString({ strict: true })
  to?: string;
}
