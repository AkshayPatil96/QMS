import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { EstablishmentType, Prisma, RecordStatus } from '@qms/database';
import { mapsUrlHint, mapsUrlMax, normalizeMapsUrl } from '@qms/validation';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsTimeZone,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
import {
  CalendarDate,
  ifProvided,
  OptionalText,
  PhoneNumber,
  PublishedHours,
  slugPattern,
  trim,
  Translations,
} from '../../common/dto.js';

export class CreateBranchDto {
  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 120)
  name!: string;

  @ApiProperty({ example: 'main' })
  @IsString()
  @Length(1, 80)
  @Matches(slugPattern)
  slug!: string;

  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 200)
  addressLine1!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @trim()
  @IsString()
  @Length(1, 200)
  addressLine2?: string | null;

  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 100)
  city!: string;

  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 100)
  state!: string;

  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 20)
  postalCode!: string;

  @ApiPropertyOptional({ default: 'India' })
  @IsOptional()
  @trim()
  @IsString()
  @Length(1, 100)
  country?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @PhoneNumber()
  phone?: string | null;

  @ApiPropertyOptional({ enum: EstablishmentType, nullable: true })
  @IsOptional()
  @IsEnum(EstablishmentType)
  establishmentType?: EstablishmentType | null;

  @OptionalText(60)
  registrationNumber?: string | null;

  @OptionalText(160)
  registrationAuthority?: string | null;

  @CalendarDate()
  registrationValidUntil?: Date | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  registrationCertificateId?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: mapsUrlMax,
    description: 'An https Google Maps link',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? (normalizeMapsUrl(value) ?? '') : value,
  )
  @IsString({ message: mapsUrlHint })
  @Length(1, mapsUrlMax, { message: mapsUrlHint })
  mapsUrl?: string | null;

  @PublishedHours()
  weeklyHours?: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;

  @Translations('branch')
  translations?: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;

  @ApiPropertyOptional({ description: 'Defaults to the organization timezone' })
  @IsOptional()
  @IsTimeZone()
  timezone?: string;
}

export class UpdateBranchDto extends PartialType(CreateBranchDto, {
  skipNullProperties: false,
}) {
  @ApiPropertyOptional({ enum: RecordStatus })
  @ifProvided()
  @IsEnum(RecordStatus)
  status?: RecordStatus;
}
