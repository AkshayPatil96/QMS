import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FeatureKey } from '@qms/database';
import { feeLimitPaise } from '@qms/validation';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { CalendarDate, ifProvided, OptionalText } from '../../common/dto.js';

const PricePaise = () => applyDecorators(IsInt(), Min(0), Max(feeLimitPaise));

class SubscriptionFeatureDto {
  @ApiProperty({ enum: FeatureKey })
  @IsEnum(FeatureKey)
  feature!: FeatureKey;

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
