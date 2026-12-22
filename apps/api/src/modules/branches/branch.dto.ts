import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { EstablishmentType, RecordStatus } from '@qms/database';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsTimeZone,
  Length,
  Matches,
} from 'class-validator';
import {
  ifProvided,
  PhoneNumber,
  slugPattern,
  trim,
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
