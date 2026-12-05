import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDefined,
  IsEmail,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsTimeZone,
  IsUrl,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { BusinessCategory, RecordStatus } from '@qms/database';

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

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

class InitialBranchDto {
  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 120)
  name!: string;

  @ApiProperty({ example: 'main' })
  @IsString()
  @Length(1, 80)
  @Matches(slug)
  slug!: string;

  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 200)
  addressLine1!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @trim()
  @IsString()
  @Length(1, 200)
  addressLine2?: string;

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

  @ApiPropertyOptional()
  @IsOptional()
  @trim()
  @IsString()
  @Length(1, 32)
  phone?: string;

  @ApiPropertyOptional({ description: 'Defaults to the organization timezone' })
  @IsOptional()
  @IsTimeZone()
  timezone?: string;
}

export class CreateOrganizationDto {
  @ApiProperty()
  @trim()
  @IsString()
  @Length(1, 120)
  name!: string;

  @ApiProperty({ example: 'demo-clinic' })
  @IsString()
  @Length(1, 80)
  @Matches(slug)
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

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ protocols: ['https', 'http'], require_protocol: true })
  @MaxLength(2048)
  logoUrl?: string;

  @ApiProperty({ type: OwnerDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => OwnerDto)
  owner!: OwnerDto;

  @ApiProperty({ type: InitialBranchDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => InitialBranchDto)
  branch!: InitialBranchDto;
}

export class ListOrganizationsDto {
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
  @IsOptional()
  @IsEnum(RecordStatus)
  status?: RecordStatus;
}

export class SetOrganizationStatusDto {
  @ApiProperty({ enum: RecordStatus })
  @IsEnum(RecordStatus)
  status!: RecordStatus;
}
