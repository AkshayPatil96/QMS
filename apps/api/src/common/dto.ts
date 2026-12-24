import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { applyDecorators } from '@nestjs/common';
import {
  feeLimitPaise,
  normalizePhone,
  phoneHint,
  phonePattern,
  type TranslatableEntity,
  translatableFields,
  translationsSchema,
} from '@qms/validation';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateBy,
  ValidateIf,
} from 'class-validator';
import { Prisma, RecordStatus } from '@qms/database';

export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
export const ifProvided = () => ValidateIf((_, value) => value !== undefined);
/** An optional true or false in the query string. */
export const QueryFlag = () =>
  applyDecorators(
    ifProvided(),
    Transform(({ value }: { value: unknown }) =>
      value === 'true' ? true : value === 'false' ? false : value,
    ),
    IsBoolean(),
  );

export class PageDto {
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
}

export class ListRecordsDto extends PageDto {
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

class InvalidTranslations {
  constructor(readonly message: string) {}
}

// Parses with the shared schema so the API and the web forms agree. A cleared
// value becomes DbNull because Prisma rejects a plain null for JSON columns.
export const Translations = (entity: TranslatableEntity) => {
  const schema = translationsSchema(entity);
  return applyDecorators(
    ApiPropertyOptional({
      type: 'object',
      nullable: true,
      additionalProperties: true,
      description: `Marathi (mr) and Hindi (hi) values for: ${Object.keys(translatableFields[entity]).join(', ')}`,
    }),
    ifProvided(),
    Transform(({ value }: { value: unknown }) => {
      if (value === undefined) return value;
      const result = schema.safeParse(value);
      if (!result.success)
        return new InvalidTranslations(
          result.error.issues
            .map(
              ({ path, message }) =>
                ['translations', ...path].join('.') + ': ' + message,
            )
            .join('; '),
        );
      return result.data ?? Prisma.DbNull;
    }),
    ValidateBy({
      name: 'translations',
      validator: {
        validate: (value: unknown) => !(value instanceof InvalidTranslations),
        defaultMessage: (args) =>
          args?.value instanceof InvalidTranslations
            ? args.value.message
            : 'Invalid translations',
      },
    }),
  );
};

export const FeePaise = () =>
  applyDecorators(
    ApiPropertyOptional({
      type: Number,
      nullable: true,
      minimum: 0,
      maximum: feeLimitPaise,
      description: 'Paise. 0 is free; null means not published.',
    }),
    IsOptional(),
    IsInt(),
    Min(0),
    Max(feeLimitPaise),
  );

// A calendar date such as 2028-03-31, stored without a time.
export const CalendarDate = ({ required = false } = {}) =>
  applyDecorators(
    ...(required
      ? [ApiProperty({ type: String, format: 'date' })]
      : [
          ApiPropertyOptional({ type: String, format: 'date', nullable: true }),
          IsOptional(),
        ]),
    ValidateBy({
      name: 'calendarDate',
      validator: {
        validate: (value: unknown) =>
          value instanceof Date && !Number.isNaN(value.getTime()),
        defaultMessage: () => 'Enter a date as YYYY-MM-DD',
      },
    }),
    Transform(({ value }: { value: unknown }) => {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
        return value;
      const date = new Date(value + 'T00:00:00Z');
      // Rejects dates that roll over, such as 2028-02-30.
      return !Number.isNaN(date.getTime()) &&
        date.toISOString().startsWith(value)
        ? date
        : value;
    }),
  );

export const OptionalText = (max: number) =>
  applyDecorators(
    ApiPropertyOptional({ type: String, nullable: true, maxLength: max }),
    IsOptional(),
    trim(),
    IsString(),
    Length(1, max),
  );
