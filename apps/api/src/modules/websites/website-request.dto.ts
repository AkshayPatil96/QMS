import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { feeLimitPaise, referenceLink, requestLimits } from '@qms/validation';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  Equals,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ifProvided,
  OptionalText,
  PhoneNumber,
  trim,
} from '../../common/dto.js';

export class AskForCustomWebsiteDto {
  @ApiProperty({
    type: [String],
    maxItems: requestLimits.links,
    description: 'Websites the clinic likes, http or https',
  })
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value)
      ? value.map((link) =>
          typeof link === 'string' ? referenceLink(link) : null,
        )
      : value,
  )
  @IsArray()
  @ArrayMaxSize(requestLimits.links)
  @IsString({ each: true, message: 'Each link must be a website address' })
  links!: string[];

  @ApiProperty({ maxLength: requestLimits.wishes })
  @trim()
  @IsString()
  @MaxLength(requestLimits.wishes)
  wishes!: string;

  @ApiProperty({ example: '9876543210' })
  @PhoneNumber()
  phone!: string;
}

export class UpdateWebsiteRequestDto {
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 1,
    maximum: feeLimitPaise,
    description: 'The agreed one-time price in paise. Null when not agreed',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(feeLimitPaise)
  pricePaise?: number | null;

  /** Never shown to the clinic. */
  @OptionalText(2000)
  note?: string | null;

  @ApiPropertyOptional({
    enum: [true],
    description: 'Drops the request. The clinic can ask again',
  })
  @ifProvided()
  @Equals(true)
  closed?: true;
}
