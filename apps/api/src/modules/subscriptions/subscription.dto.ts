import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FeatureKey, PaymentMethod, WebsiteTier } from '@qms/database';
import { feeLimitPaise, whatsappMessageLimitMax } from '@qms/validation';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDate,
  IsEnum,
  IsInt,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  CalendarDate,
  ifProvided,
  OptionalText,
  PageDto,
  QueryFlag,
} from '../../common/dto.js';

const PricePaise = () => applyDecorators(IsInt(), Min(0), Max(feeLimitPaise));

class SubscriptionFeatureDto {
  @ApiProperty({ enum: FeatureKey })
  @IsEnum(FeatureKey)
  feature!: FeatureKey;

  @ApiPropertyOptional({
    enum: WebsiteTier,
    description: 'Required for WEBSITE and refused for other features',
  })
  @ifProvided()
  @IsEnum(WebsiteTier)
  websiteTier?: WebsiteTier;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: whatsappMessageLimitMax,
    description:
      'Messages per month. Required for WHATSAPP and refused for other features',
  })
  @ifProvided()
  @IsInt()
  @Min(1)
  @Max(whatsappMessageLimitMax)
  messageLimit?: number;

  @ApiProperty({ description: 'Paise per month. 0 is free.' })
  @PricePaise()
  pricePaise!: number;

  /** Last day of a trial; null means no end date. */
  @CalendarDate()
  endsOn?: Date | null;
}

export class SubscriptionDto {
  @ApiProperty({ type: [SubscriptionFeatureDto] })
  @IsArray()
  @ArrayMaxSize(Object.keys(FeatureKey).length)
  @ValidateNested({ each: true })
  @Type(() => SubscriptionFeatureDto)
  features!: SubscriptionFeatureDto[];

  @ApiPropertyOptional({ default: 0, description: 'Paise per month' })
  @ifProvided()
  @PricePaise()
  basePricePaise?: number;

  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 1000 })
  @ifProvided()
  @IsInt()
  @Min(1)
  @Max(1000)
  includedBranches?: number;

  @ApiPropertyOptional({ default: 0, description: 'Paise per month' })
  @ifProvided()
  @PricePaise()
  extraBranchPricePaise?: number;

  /** Last paid day; null means no end date. */
  @CalendarDate()
  activeUntil?: Date | null;

  @ApiPropertyOptional({ default: 7, minimum: 0, maximum: 90 })
  @ifProvided()
  @IsInt()
  @Min(0)
  @Max(90)
  graceDays?: number;

  @OptionalText(2000)
  note?: string | null;
}

export class UpdateSubscriptionDto extends SubscriptionDto {
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'The updatedAt value the change is based on',
  })
  @ValidateIf((_, value) => value !== null)
  @Type(() => Date)
  @IsDate()
  updatedAt!: Date | null;
}

export class ListSubscriptionsDto extends PageDto {
  @ApiPropertyOptional({
    description: 'Active organizations paid until 7 days from now or earlier',
  })
  @QueryFlag()
  due?: boolean;
}

export class RecordPaymentDto {
  @ApiProperty({ minimum: 1, maximum: feeLimitPaise })
  @IsInt()
  @Min(1)
  @Max(feeLimitPaise)
  amountPaise!: number;

  @CalendarDate({ required: true })
  paidOn!: Date;

  @ApiProperty({ enum: PaymentMethod })
  @IsEnum(PaymentMethod)
  method!: PaymentMethod;

  @OptionalText(120)
  reference?: string | null;

  /** Leave out both dates for a one-time payment, such as a design fee. */
  @CalendarDate()
  coversFrom?: Date | null;

  @CalendarDate()
  coversUntil?: Date | null;
}

export class VoidPaymentDto {
  /**
   * The paid-until date that applies without this payment. A one-time payment
   * never moved it, so leave it out.
   */
  @CalendarDate()
  activeUntil?: Date | null;
}
