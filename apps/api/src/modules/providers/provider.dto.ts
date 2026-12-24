import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Prisma, RecordStatus } from '@qms/database';
import {
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';
import {
  FeePaise,
  ifProvided,
  ListRecordsDto,
  OptionalText,
  PublishedHours,
  SetRecordStatusDto,
  trim,
  Translations,
} from '../../common/dto.js';

export class CreateProviderDto {
  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 100)
  firstName!: string;

  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 100)
  lastName!: string;

  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 200)
  displayName!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @trim()
  @IsString()
  @Length(1, 160)
  specialization?: string | null;

  @OptionalText(200)
  qualifications?: string | null;

  @OptionalText(160)
  registrationCouncil?: string | null;

  @OptionalText(60)
  registrationNumber?: string | null;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  photoId?: string | null;

  @Translations('provider')
  translations?: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  userId?: string | null;
}

export class UpdateProviderDto extends PartialType(CreateProviderDto, {
  skipNullProperties: false,
}) {
  @ApiPropertyOptional({ enum: RecordStatus })
  @ifProvided()
  @IsEnum(RecordStatus)
  status?: RecordStatus;
}

export class ListProvidersDto extends ListRecordsDto {
  @ApiPropertyOptional({
    enum: ['displayName', 'createdAt'],
    default: 'createdAt',
  })
  @IsIn(['displayName', 'createdAt'])
  sortBy: 'displayName' | 'createdAt' = 'createdAt';
}

export class SetProviderAssignmentDto extends SetRecordStatusDto {
  @FeePaise()
  feePaise?: number | null;
}

export class SetProviderHoursDto {
  @PublishedHours({ required: true })
  weeklyHours!: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;
}
