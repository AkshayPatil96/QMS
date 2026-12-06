import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDefined,
  IsEmail,
  IsEnum,
  IsLocale,
  IsObject,
  IsOptional,
  IsString,
  IsTimeZone,
  IsUrl,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { BusinessCategory, RecordStatus } from '@qms/database';
import { ifProvided, slugPattern, trim } from '../../common/dto.js';
import { CreateBranchDto } from '../branches/branch.dto.js';

class OwnerDto {
  @ApiProperty({ format: 'email' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiPropertyOptional({ description: 'Required for a new owner account' })
  @IsOptional()
  @trim()
  @IsString()
  @Length(1, 100)
  firstName?: string;

  @ApiPropertyOptional({ description: 'Required for a new owner account' })
  @IsOptional()
  @trim()
  @IsString()
  @Length(1, 100)
  lastName?: string;
}

class OrganizationProfileDto {
  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 120)
  name!: string;

  @ApiProperty({ example: 'demo-clinic' })
  @IsString()
  @Length(1, 80)
  @Matches(slugPattern)
  slug!: string;

  @ApiProperty({ enum: BusinessCategory })
  @IsEnum(BusinessCategory)
  businessCategory!: BusinessCategory;

  @ApiProperty({ format: 'email' })
  @trim()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 32)
  phone!: string;

  @ApiPropertyOptional({ default: 'Asia/Kolkata' })
  @IsOptional()
  @IsTimeZone()
  timezone?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsUrl({ protocols: ['https', 'http'], require_protocol: true })
  @MaxLength(2048)
  logoUrl?: string | null;
}

export class CreateOrganizationDto extends OrganizationProfileDto {
  @ApiProperty({ type: OwnerDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => OwnerDto)
  owner!: OwnerDto;

  @ApiProperty({ type: CreateBranchDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => CreateBranchDto)
  branch!: CreateBranchDto;
}

export class UpdateOrganizationDto extends PartialType(OrganizationProfileDto, {
  skipNullProperties: false,
}) {}

export class UpdateBusinessSettingsDto {
  @ApiPropertyOptional()
  @ifProvided()
  @trim()
  @IsString()
  @Length(1, 80)
  customerLabel?: string;

  @ApiPropertyOptional()
  @ifProvided()
  @trim()
  @IsString()
  @Length(1, 80)
  providerLabel?: string;

  @ApiPropertyOptional()
  @ifProvided()
  @trim()
  @IsString()
  @Length(1, 80)
  serviceLabel?: string;

  @ApiPropertyOptional({ example: 'en-IN' })
  @ifProvided()
  @IsLocale()
  @MaxLength(35)
  defaultLocale?: string;
}

export class SetOrganizationStatusDto {
  @ApiProperty({ enum: RecordStatus })
  @IsEnum(RecordStatus)
  status!: RecordStatus;
}
