import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { applyDecorators } from '@nestjs/common';
import { normalizePhone, phoneHint, phonePattern } from '@qms/validation';
import {
  IsEnum,
  IsIn,
  IsInt,
  Matches,
  Max,
  Min,
  ValidateBy,
  ValidateIf,
} from 'class-validator';
import { RecordStatus } from '@qms/database';

export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
export const ifProvided = () => ValidateIf((_, value) => value !== undefined);

export class ListRecordsDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 100000 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  page = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({ enum: RecordStatus })
  @ifProvided()
  @IsEnum(RecordStatus)
  status?: RecordStatus;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsIn(['asc', 'desc'])
  sortOrder: 'asc' | 'desc' = 'desc';
}

export class ListNamedRecordsDto extends ListRecordsDto {
  @ApiPropertyOptional({ enum: ['name', 'createdAt'], default: 'createdAt' })
  @IsIn(['name', 'createdAt'])
  sortBy: 'name' | 'createdAt' = 'createdAt';
}

export class SetRecordStatusDto {
  @ApiProperty({ enum: RecordStatus })
  @IsEnum(RecordStatus)
  status!: RecordStatus;
}

// Accepts formatted numbers such as "98 765-43210" and stores digits only.
export const PhoneNumber = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? normalizePhone(value) || null : value,
    ),
    Matches(phonePattern, { message: phoneHint }),
  );

// Well-formed tags like "xx-YY" pass IsLocale, so also require locale data to exist.
export const SupportedLocale = () =>
  ValidateBy({
    name: 'supportedLocale',
    validator: {
      validate: (value: unknown) => {
        if (typeof value !== 'string') return false;
        try {
          return Intl.DateTimeFormat.supportedLocalesOf(value).length > 0;
        } catch {
          return false;
        }
      },
      defaultMessage: () => 'Choose a supported language and region',
    },
  });
