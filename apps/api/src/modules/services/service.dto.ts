import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Prisma, RecordStatus } from '@qms/database';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import {
  FeePaise,
  ifProvided,
  ListNamedRecordsDto,
  OptionalText,
  QueryFlag,
  SetRecordStatusDto,
  trim,
  Translations,
} from '../../common/dto.js';

export class ListServicesDto extends ListNamedRecordsDto {
  @ApiPropertyOptional({
    description: 'Only services offered at an active branch without a fee',
  })
  @QueryFlag()
  feeMissing?: boolean;
}

export class CreateServiceDto {
  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 120)
  name!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @trim()
  @IsString()
  @Length(1, 1000)
  description?: string | null;

  @ApiProperty({ example: 30, minimum: 1, maximum: 2_147_483_647 })
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  defaultDurationMinutes!: number;

  @Translations('service')
  translations?: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;
}

export class UpdateServiceDto extends PartialType(CreateServiceDto, {
  skipNullProperties: false,
}) {
  @ApiPropertyOptional({ enum: RecordStatus })
  @ifProvided()
  @IsEnum(RecordStatus)
  status?: RecordStatus;
}

export class SetBranchServiceDto extends SetRecordStatusDto {
  @FeePaise()
  feePaise?: number | null;

  @OptionalText(120)
  feeNote?: string | null;

  @Translations('branchService')
  translations?: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;
}
